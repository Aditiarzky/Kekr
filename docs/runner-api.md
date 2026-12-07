# Runner API

Dokumen ini mencatat kontrak Worker yang sudah berjalan untuk runner. Endpoint di sini bukan API produk untuk membuat job; job tetap dibuat melalui proses development/operasional yang dijelaskan di [RUNNER-OPERATIONS.md](./RUNNER-OPERATIONS.md).

## Dasar request

- Base path: `{API_BASE_URL}/api/runner`
- Semua endpoint runner memakai `POST` dan `Content-Type: application/json`.
- Semua request wajib mengirim:

  ```http
  Authorization: Bearer <RUNNER_TOKEN>
  X-Runner-Id: <RUNNER_ID>
  ```

- Worker memvalidasi ID dan token terhadap tabel `runners`; database menyimpan hash token, bukan token mentah.
- Jangan menaruh token di payload, query job, log, atau file yang dikomit. Runner tidak terhubung langsung ke database.
- ID job harus integer positif yang aman direpresentasikan JavaScript.

## Endpoint aktif

| Endpoint | Request | Sukses | Fungsi |
|---|---|---|---|
| `POST /heartbeat` | `{ "version"?: string }` (maks. 40 karakter) | `200 { "server_time": <epoch-seconds> }` | Memperbarui versi dan waktu heartbeat runner. |
| `POST /jobs/claim` | `{}` | `200 { "job": ... }` atau `204` tanpa body jika antrean kosong | Mengambil satu job queued dan menetapkan lease. |
| `POST /jobs/:id/extend` | `{ "seconds"?: integer }` (60–3600; default 900) | `200 { "lease_expires_at": <epoch-seconds> }` | Memperpanjang lease job milik runner yang masih running. |
| `POST /jobs/:id/results` | `{ "places": [...] }` (1–20 item) | `200 { "received": integer, "upserted": integer }` | Menyimpan batch hasil job scrape. Batas body 256 KiB. |
| `POST /jobs/:id/complete` | `{ "result_count": integer >= 0 }` | `200 { "status": "done", "result_count": integer }` | Menyelesaikan job dan coverage. |
| `POST /jobs/:id/fail` | `{ "error": string, "retryable": boolean }` | `200 { "status": "queued" \| "failed" }` | Mencatat kegagalan dan mengantrekan ulang bila retryable serta masih ada attempt. |

`claim` mengembalikan objek job dengan bentuk:

```json
{
  "job": {
    "id": 123,
    "type": "scrape",
    "lease_expires_at": 1800000900,
    "lease_seconds": 900,
    "attempts": 1,
    "payload": {
      "version": 1,
      "query": "warung di Mayong",
      "lang": "id",
      "depth": 1
    }
  }
}
```

Waktu lease memakai epoch seconds. Payload dibaca sebagai JSON oleh Worker; adapter runner kemudian memvalidasi payload scrape. Payload JSON rusak membuat job failed dan coverage failed, lalu claim mengembalikan `500`. Payload yang tidak didukung adapter dilaporkan sebagai failure non-retryable.

### Kontrak setiap hasil place

Setiap elemen `places` adalah object ketat; field tambahan ditolak. Field wajib:

| Field | Bentuk |
|---|---|
| `place_id` | String trim, 1–256 karakter |
| `title` | String trim, 1–300 karakter |
| `review_count` | Integer aman, >= 0 |
| `review_rating` | `null` atau angka 0–5 |
| `last_review_at` | `null` atau integer aman, >= 0 (epoch seconds) |
| `has_thumbnail`, `has_hours`, `has_about` | Boolean |

Field opsional, bila dikirim tidak boleh melebihi batas berikut:

| Field | Bentuk / batas |
|---|---|
| `cid` | string atau `null`, maks. 128 karakter |
| `category` | string atau `null`, maks. 300 |
| `address` | string atau `null`, maks. 1000 |
| `borough` | string atau `null`, maks. 200 |
| `latitude` | angka finite atau `null`, -90 sampai 90 |
| `longitude` | angka finite atau `null`, -180 sampai 180 |
| `phone` | string atau `null`, maks. 80 |
| `website` | string atau `null`, maks. 2048 |
| `thumbnail_url` | URL HTTP(S) atau `null`, maks. 2048 |

Worker menentukan `website_type` dan pencocokan wilayah; runner tidak mengirim nilai turunannya. Usaha di-upsert berdasarkan `place_id`; relasi `coverage_places` tidak digandakan saat replay. `received` menghitung item yang diterima termasuk ID duplikat di dalam batch, sedangkan `upserted` menghitung ID unik yang diproses—bukan jumlah insert baru. Kolom enrichment, scores, dan watch pengguna bukan milik proses scrape dan tidak ditimpa. `raw_json` sengaja tidak disimpan.

## Status error dan konflik

| Status | Makna |
|---|---|
| `400` | JSON/schema/ID job tidak valid, termasuk batch kosong, lebih dari 20 item, atau nilai di luar batas. |
| `401` | Kredensial runner tidak valid. |
| `409` | Job bukan milik runner, bukan job scrape yang sesuai, atau sudah tidak running. Tidak ada perubahan pada job yang ditolak. |
| `413` | Body results melebihi 256 KiB. |
| `500` | Kesalahan internal; termasuk payload job yang bukan JSON valid (job ditandai failed). |
| `501` | Endpoint data enrichment belum diimplementasikan. |

Complete hanya menerima job scrape milik runner yang masih running. Untuk job yang memiliki coverage, `result_count` kanonis adalah jumlah relasi usaha unik pada `coverage_places`; nilai `result_count` dari runner tidak menggantikan hitungan server tersebut. Complete memperbarui job dan coverage menjadi `done`, mengisi waktu selesai/terakhir diambil, dan melepaskan lease.

Pada fail retryable, job kembali `queued` dan coverage juga kembali `queued` selama `attempts < max_attempts`. Jika retry tidak diminta atau attempt habis, keduanya menjadi `failed`. Lease kedaluwarsa dipulihkan oleh Worker dengan aturan max attempts yang sama.

## Endpoint yang belum didukung

`POST /jobs/:id/enrichment` mengembalikan `501`. Job `enrich` belum memiliki pipeline sukses; runner menandainya unsupported dan failure non-retryable. Jangan mengandalkan endpoint ini atau menganggap job enrichment diproses.

## Batas transport dan keamanan

- Runner menggunakan request timeout 30 detik dan membatalkan request heartbeat/claim/lease/results/complete saat shutdown.
- Runner mengirim hasil dalam batch maksimal 20 item. Request results Worker dibatasi 256 KiB.
- Error API dapat dicatat, tetapi token runner dan header Authorization harus selalu disamarkan.
- Worker tidak mengembalikan token atau `token_hash` dalam response.
- Implementasi Docker adapter menjalankan container lokal tanpa publish port; tidak ada endpoint scraper publik.
