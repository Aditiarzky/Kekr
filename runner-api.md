# Kontrak API Runner – UMKM Digital Radar

Versi 0.2, selaras dengan PRD v0.2, `requirement.md` v0.2, dan `migrations/0001_init.sql`.

**Istilah:** *runner* adalah program Node.js di laptop yang menjalankan scraper. Di PRD program ini disebut "worker"; di sini dipakai nama *runner* agar tidak tertukar dengan Cloudflare Worker (API Hono).

## 1. Prinsip

- **Runner menarik job, bukan sistem memanggil scraper.** Runner (di laptop untuk saat ini) bertanya ke API, menjalankan scraper secara lokal, lalu mengirim hasilnya kembali.
- Scraper (`gosom/google-maps-scraper`) hanya boleh diakses secara lokal. Bila dijalankan sebagai server, ikat ke localhost: `-p 127.0.0.1:8080:8080`. Tidak perlu Cloudflare Tunnel.
- Semua endpoint runner bersifat **idempotent**: dikirim dua kali tidak membuat data ganda (upsert berdasarkan `place_id`).
- Server yang memutuskan: turunan data (`website_type`, pencocokan wilayah, skor) dihitung di server, bukan di runner. Dengan begitu bobot skor dan aturan pencocokan bisa diubah tanpa menyentuh runner.

## 2. Autentikasi runner

Setiap request membawa:

```
Authorization: Bearer <token_runner>
X-Runner-Id: laptop-rizuta
```

- Token dibuat sekali oleh admin. Di database hanya disimpan **hash**-nya (`runners.token_hash`); token mentah hanya ada di file `.env` runner.
- Token salah atau runner tidak terdaftar → `401`.

## 3. Endpoint runner

Base path: `/api/runner`. Semua body dan respons berformat JSON.

### 3.1 `POST /heartbeat`

Dikirim tiap ±30 detik, juga saat tidak ada job. Memperbarui `runners.last_seen_at`. Runner dianggap **offline** bila tidak ada heartbeat selama `runner.offline_after_seconds` (bawaan 90 detik); layar pengguna menampilkan status ini ("runner offline").

Body: `{ "version": "0.1.0" }`
Respons `200`: `{ "server_time": 1762700000 }`

### 3.2 `POST /jobs/claim`

Mengambil satu job dari antrean. Server sebelumnya mengembalikan job `running` yang lease-nya sudah lewat ke antrean (atau menandainya `failed` bila `attempts >= max_attempts`).

Pengambilan harus atomik, misalnya:

```sql
UPDATE jobs
SET status = 'running',
    attempts = attempts + 1,
    runner_id = :runner_id,
    started_at = CAST(strftime('%s','now') AS INTEGER),
    lease_expires_at = CAST(strftime('%s','now') AS INTEGER) + :lease_seconds
WHERE id = (
  SELECT id FROM jobs
  WHERE status = 'queued'
  ORDER BY priority DESC, created_at
  LIMIT 1
)
RETURNING id, type, coverage_id, payload_json, lease_expires_at, attempts;
```

Respons:

- `204` tanpa body: tidak ada job.
- `200` dengan job:

```json
{
  "job": {
    "id": 42,
    "type": "scrape",
    "lease_expires_at": 1762700900,
    "payload": {
      "query": "toko kelontong di Mayong, Jepara",
      "lang": "id",
      "depth": 1
    }
  }
}
```

Untuk `type: "enrich"`, `payload` berisi daftar usaha yang perlu dicek:

```json
{
  "job": {
    "id": 43,
    "type": "enrich",
    "lease_expires_at": 1762700900,
    "payload": {
      "places": [
        { "place_id": "ChIJ...", "title": "Toko Contoh", "website_raw": "https://linktr.ee/tokocontoh", "website_type": "linkinbio" }
      ]
    }
  }
}
```

Teks `query` disusun server dari `categories.query_template` dengan nama kecamatan dan kabupaten dari tabel `regions`.

### 3.3 `POST /jobs/:id/extend`

Memperpanjang lease bila job lebih lama dari perkiraan. Respons `200`: `{ "lease_expires_at": ... }`. Bila job bukan milik runner ini atau sudah tidak `running` → `409`.

### 3.4 `POST /jobs/:id/results` (job `scrape`)

Mengirim hasil **bertahap** (disarankan 10 sampai 20 usaha per request; paket gratis Workers membatasi 50 subrequest per request dan tiap query Turso dihitung satu subrequest, jadi server memakai batch libsql dan ukuran kiriman perlu disesuaikan saat implementasi). Server melakukan upsert berdasarkan `place_id`, menautkan ke `coverage_places`, menghitung `website_type`, dan mencocokkan kecamatan.

```json
{
  "places": [
    {
      "place_id": "ChIJ...",
      "cid": "1234567890",
      "title": "Toko Contoh",
      "category": "Toko kelontong",
      "address": "Jl. Contoh No. 1, Mayong, Jepara",
      "borough": "Kecamatan Mayong",
      "latitude": -6.6,
      "longitude": 110.7,
      "phone": "0812xxxxxxx",
      "website": "https://linktr.ee/tokocontoh",
      "review_count": 12,
      "review_rating": 4.5,
      "last_review_at": 1762000000,
      "has_thumbnail": true,
      "has_hours": true,
      "has_about": false
    }
  ]
}
```

Pemetaan dari CSV/JSON scraper: `place_id`, `cid`, `title`, `category`, `address`, `phone`, `website`, `review_count`, `review_rating`, `latitude`, `longitude`. `borough` diambil dari `complete_address`. `last_review_at` adalah tanggal ulasan terbaru dari `user_reviews`, dikonversi runner ke unix epoch (kosongkan bila tidak ada). `has_*` bernilai true bila `thumbnail`, `open_hours`, atau `about` terisi.

Respons `200`: `{ "received": 20, "inserted": 12, "updated": 8 }`

Aturan server saat menerima:

1. **`website_type`** dari domain `website`: `wa.me`/`whatsapp.com` → `whatsapp`; `linktr.ee`/`bio.link` → `linkinbio`; `instagram.com` → `instagram`; `facebook.com` → `facebook`; `tiktok.com` → `tiktok`; `tokopedia`/`shopee`/`bukalapak` → `marketplace`; kosong → `none`; selain itu → `website`.
2. **Pencocokan wilayah:** `normalizeName(borough)` dicocokkan dengan `regions.name_norm` (level 3) di dalam kabupaten yang sama dengan `coverage.regency_code`. Cocok → `region_match = 'matched'` dan `region_code` terisi. Tidak cocok → `unmatched`, dan usaha itu ditinjau admin. Ada lebih dari satu kandidat → `review`.
3. Usaha yang sudah ada hanya diperbarui kolom hasil scraper; data `enrichment` dan `scores` tidak dihapus.

### 3.5 `POST /jobs/:id/complete`

Menandai job selesai. Body: `{ "result_count": 16 }`.

Server lalu: mengisi `coverage.status = 'done'`, `last_fetched_at`, dan `result_count`; membuat job `enrich` untuk usaha yang belum punya hasil deteksi; menghitung skor awal dari data yang sudah ada.

### 3.6 `POST /jobs/:id/enrichment` (job `enrich`)

```json
{
  "items": [
    {
      "place_id": "ChIJ...",
      "website_status": "alive",
      "instagram_url": "https://instagram.com/tokocontoh",
      "facebook_url": null,
      "tiktok_url": null,
      "whatsapp": "6281234567890",
      "marketplace": { "shopee": "https://shopee.co.id/tokocontoh" },
      "detection_source": "crawl",
      "confidence": 0.9
    }
  ]
}
```

- `detection_source`: `website_field` (dari kolom website), `crawl` (dari halaman website/link-in-bio), `search` (pencarian nama + kota).
- `confidence` 0 sampai 1. Hasil `search` jangan diberi nilai tinggi; tandai `needs_review` bila ragu.
- Setelah menerima, server menghitung ulang skor usaha tersebut. Selesai dengan `POST /jobs/:id/complete`.

### 3.7 `POST /jobs/:id/fail`

Body: `{ "error": "CAPTCHA terdeteksi", "retryable": true }`

- `retryable: true` dan `attempts < max_attempts` → job kembali `queued`.
- Selain itu → `failed`; `coverage.status = 'failed'`.
- Bila job gagal karena terblokir berulang, runner sebaiknya berhenti mengambil job baru beberapa menit (backoff).

## 4. Loop runner (ringkas)

```
setiap 30 dtk  : POST /heartbeat
loop:
  job = POST /jobs/claim
  jika 204     : tidur 10-15 dtk, ulangi
  jika scrape  : jalankan scraper lokal untuk payload.query (lang, depth dari payload)
                 kirim hasil per 10-20 usaha ke /jobs/:id/results
                 POST /jobs/:id/complete
  jika enrich  : cek tiap usaha (website hidup? link sosmed di halaman?)
                 kirim ke /jobs/:id/enrichment, lalu /complete
  jika error   : POST /jobs/:id/fail
  selama job berjalan lama : POST /jobs/:id/extend
```

Catatan operasional untuk laptop: matikan mode tidur selama runner berjalan, jalankan satu job pada satu waktu dulu (`-c` rendah), dan beri jeda antar job.

## 5. Ringkasan API pengguna dan admin (Hono)

Bukan untuk runner; disertakan agar kontraknya utuh. Detail dirancang di tahap berikutnya.

| Endpoint | Siapa | Fungsi |
|---|---|---|
| `GET /api/auth/google` | Umum | Mulai login Google (redirect ke Google) |
| `GET /api/auth/google/callback` | Umum | Selesaikan login; akun baru dibuat dengan status `pending` |
| `POST /api/auth/logout` | Login | Akhiri sesi |
| `PUT /api/me/profile` | Login | Isi tujuan penggunaan (bahan review admin) |
| `GET /api/me` | Login | Profil, status persetujuan, sisa kuota |
| `GET /api/regions?parent=` | Approved | Pilihan wilayah (provinsi, kabupaten, kecamatan) dari tabel `regions` |
| `GET /api/categories` | Approved | Pilihan kategori |
| `GET /api/places` | Approved | Cari dan filter usaha (wilayah, kategori, skor, peluang, jenis kehadiran); bebas kuota |
| `GET /api/places/:id` | Approved | Detail usaha dan data laporan |
| `GET /api/coverage?category=&region=` | Approved | Status data: `none` / `fresh` / `stale` / `queued` / `running` / `failed` |
| `POST /api/requests` | Approved | Minta data baru (kategori + kecamatan atau seluruh kecamatan satu kabupaten); cek kuota dan masa basi |
| `GET /api/export` | Approved | Export CSV; memotong kuota baris |
| `GET /api/runner-status` | Approved | Online atau offline |
| `GET /api/admin/users`, `POST /api/admin/users/:id/review` | Admin | Daftar akun dan keputusan (setujui, tolak, tangguhkan) |
| `GET/PUT /api/admin/settings` | Admin | Kuota dan masa basi |
| `GET /api/admin/places?region_match=unmatched` | Admin | Tinjau usaha yang kecamatannya tidak cocok |

Aturan `POST /api/requests`, berurutan:

1. Akun `approved`? Jika tidak → `403`.
2. Cakupan sudah `fresh` (belum melewati masa basi menurut `freshness_group` kategori)? → kembalikan data, **tanpa memotong kuota**.
3. Sudah ada job aktif untuk cakupan yang sama? → tambahkan pengguna ke `job_watchers`, tanpa memotong kuota.
4. Kuota bulanan, kuota permintaan aktif, dan batas job global harian masih ada? Jika tidak → `429` dengan pesan yang menjelaskan batas mana.
5. Buat `coverage` (bila belum ada) dan job `scrape`, catat `usage_log`, lalu kembalikan `202` dengan status `queued`.

## 6. Hal yang belum diputuskan

- Cara pembuatan token runner pertama (perintah admin atau skrip sekali jalan).
- Rincian sesi: token acak disimpan sebagai hash di tabel `sessions`; masa berlaku dan perpanjangan.
- Strategi penghitungan skor `peluang` dan batas tingkatan. Itu dirancang setelah ada beberapa ratus data nyata.