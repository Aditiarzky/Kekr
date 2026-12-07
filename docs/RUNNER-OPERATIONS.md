# Operasional Runner

Dokumen ini menjelaskan registrasi identitas runner, autentikasi ke Worker, menjalankan runner lokal, dan batas implementasinya. Detail request/response endpoint tersedia di [runner-api.md](./runner-api.md).

> **Status saat ini:** `pnpm runner` sudah menjalankan heartbeat dan polling, memproses satu job scrape pada satu waktu, memperpanjang lease, mengirim hasil dalam batch maksimal 20, lalu melaporkan complete/fail. Adapter Docker untuk `gosom/google-maps-scraper` tersedia di `apps/runner/src/adapters/gosom-docker.ts`; default image dipin ke tag [v1.30.1](https://github.com/gosom/google-maps-scraper/releases/tag/v1.30.1). Jika tersedia, URL thumbnail HTTP(S) disimpan di `places.thumbnail_url`; `raw_json` tetap null dengan sengaja. Database perlu migrasi `0003_panoramic_ezekiel.sql` sebelum Worker memakai perubahan ini. Job `enrich` belum didukung. Belum ada UI/API produk untuk membuat permintaan/job; untuk uji Sprint 4, siapkan job development secara manual.

Sebelum memakai Worker dengan kolom thumbnail baru, terapkan migrasi ke database development yang sama dengan Worker:

- Jika database sudah memakai migration history Drizzle, jalankan `pnpm db:migrate` dari root repository.
- Jika database lama dibuat dari SQL manual dan belum di-baseline ke Drizzle, jangan menjalankan migrasi awal. Jalankan SQL ini **satu kali** melalui SQL editor Turso untuk development:

  ```sql
  ALTER TABLE places ADD COLUMN thumbnail_url TEXT;
  ```

Baris usaha lama tidak memiliki URL thumbnail untuk dipulihkan karena sebelumnya hanya flag `has_thumbnail` yang disimpan dan `raw_json` sengaja tidak disimpan. URL akan mulai tersimpan dari job scrape berikutnya setelah migrasi diterapkan.

## Alur autentikasi

Runner **tidak login dengan Google** dan tidak boleh terhubung langsung ke Turso. Pemilik mendaftarkan runner satu kali di tabel `runners`, lalu runner mengirim request ke Worker dengan dua header:

```http
Authorization: Bearer <RUNNER_TOKEN>
X-Runner-Id: laptop-utama
```

Pada setiap request runner, middleware Worker:

1. Membaca ID dari `X-Runner-Id` dan token mentah dari header `Authorization`.
2. Mencari `runners.id` di Turso.
3. Menghitung SHA-256 token yang dikirim dan membandingkannya dengan `runners.token_hash` dalam waktu konstan.
4. Mengembalikan `401` bila identitas tidak terdaftar atau token tidak cocok.
5. Melanjutkan ke endpoint jika valid.

Heartbeat yang berhasil memperbarui `version` dan `last_seen_at`. Ini bukti autentikasi dan koneksi runner; record baru tidak otomatis terdaftar hanya karena mengirim heartbeat.

## Daftarkan runner pertama

Lakukan pada database **development** dahulu. Saat ini belum ada endpoint atau panel admin untuk pembuatan/rotasi token; registrasi dilakukan manual.

### 1. Buat ID dan token

Jalankan di PowerShell. Gunakan ID yang stabil dan unik, misalnya `laptop-utama`. Simpan nilai `RUNNER_TOKEN` yang tampil hanya di mesin runner; simpan hash-nya untuk database.

```powershell
$runnerId = "laptop-utama"
$tokenBytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($tokenBytes)
$runnerToken = [Convert]::ToBase64String($tokenBytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
$sha256 = [System.Security.Cryptography.SHA256]::Create()
$tokenHash = -join ($sha256.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($runnerToken)) | ForEach-Object { $_.ToString('x2') })
$rng.Dispose()
$sha256.Dispose()

Write-Output "RUNNER_ID=$runnerId"
Write-Output "RUNNER_TOKEN=$runnerToken"
Write-Output "TOKEN_HASH_SHA256=$tokenHash"
```

Token mentah dibuat acak 256-bit. Salin token dengan hati-hati ke `.env` lokal runner; jangan simpan token mentah di database, file `.http` yang di-commit, chat, atau log.

### 2. Simpan hash di database Turso

Di SQL editor Turso Web untuk **database development**, jalankan SQL berikut setelah mengganti ID dan hash dengan hasil langkah sebelumnya:

```sql
INSERT INTO runners (id, token_hash, version, last_seen_at)
VALUES ('laptop-utama', '<TOKEN_HASH_SHA256>', NULL, NULL)
ON CONFLICT(id) DO UPDATE SET
  token_hash = excluded.token_hash,
  version = NULL,
  last_seen_at = NULL;
```

`token_hash` harus berisi SHA-256 dari **token mentah UTF-8**, dalam hex huruf kecil. Jangan masukkan awalan `Bearer ` ke token yang di-hash. Jika mengganti hash pada ID yang sama, token lama langsung tidak berlaku.

### 3. Siapkan konfigurasi lokal runner

Salin template dari PowerShell di root repository:

```powershell
Copy-Item .\apps\runner\.env.example .\apps\runner\.env
```

Edit `apps/runner/.env`:

```dotenv
API_BASE_URL=http://localhost:5173
RUNNER_ID=laptop-utama
RUNNER_TOKEN=token-mentah-yang-dihasilkan-di-langkah-1
SCRAPER_MODE=cli
SCRAPER_DOCKER_IMAGE=gosom/google-maps-scraper:v1.30.1
SCRAPER_TIMEOUT_SECONDS=900
JOB_POLL_SECONDS=12
```

`API_BASE_URL` adalah origin Worker saja—tanpa `/api` atau `/api/runner`, karena klien API menambahkan path tersebut. Untuk Worker ter-deploy, gunakan misalnya `https://nama-worker.<akun>.workers.dev`. File `apps/runner/.env` diabaikan Git.

Runner tidak memerlukan `TURSO_DATABASE_URL` atau `TURSO_AUTH_TOKEN`; seluruh akses data dilakukan melalui Worker.
`SCRAPER_DOCKER_IMAGE` harus cocok dengan tag image yang tersedia di Docker Engine pada mesin yang sama dengan runner. Jika Docker dapat dijalankan dari terminal runner, image tidak perlu berada di folder repository. Adapter menjalankan satu query dengan `-input stdin -results stdout -json`, lalu membaca JSON Lines dari stdout. Kueri dikirim melalui stdin; token runner dan kredensial database tidak diteruskan ke container scraper. Batas default waktu proses adalah 900 detik dan output JSONL 16 MiB; container dihentikan jika timeout, output melampaui batas, atau runner membatalkan job.

## Uji autentikasi sekarang

1. Jalankan Worker lokal dengan database development yang sudah memiliki tabel `runners`:

   ```powershell
   pnpm dev
   ```

2. Buka `api-test/runner.http`. Isi `@runnerId` dan `@runnerToken` dengan ID dan token mentah yang baru dibuat. Jangan commit file setelah memasukkan token.
3. Jalankan **Runner heartbeat** saja. Jangan jalankan claim/complete/fail untuk uji autentikasi, karena endpoint tersebut dapat mengubah status job.
4. Hasil yang diharapkan:
   - `200` dan `server_time`: runner terdaftar dan token diterima.
   - `401`: ID tidak ada, token salah, atau header autentikasi tidak terkirim.
   - `503`: Worker tidak punya konfigurasi database atau URL database tidak valid.
5. Di Turso Web, periksa baris `runners` untuk ID itu. `last_seen_at` harus terisi dan `version` harus menjadi `0.1.0`.
6. Setelah tes, kembalikan placeholder di `api-test/runner.http` dan jangan tinggalkan token mentah di file.

Uji terpisah juga dapat dilakukan dengan curl, tetapi hindari mengetik token langsung di command line karena dapat tersimpan di command history:

```powershell
Invoke-RestMethod `
  -Method Post `
  -Uri "http://localhost:5173/api/runner/heartbeat" `
  -Headers @{
    Authorization = "Bearer $runnerToken"
    "X-Runner-Id" = $runnerId
  } `
  -ContentType "application/json" `
  -Body '{"version":"0.1.0"}'
```

Perintah ini memakai variabel sesi dari langkah pembuatan token. Jika terminal sudah ditutup, token tidak dapat dipulihkan dari database; buat token baru dan perbarui `token_hash`.

## Menjalankan runner lokal

Runner berjalan foreground di terminal. Jalankan Worker dan runner pada dua terminal PowerShell terpisah:

1. Pastikan `apps/app/.dev.vars` mengarah ke database **development**, Worker dapat dijalankan, dan runner terdaftar dengan token yang sesuai.
2. Pastikan Docker Desktop berjalan dan dapat dipanggil dari PowerShell. Verifikasi image yang dikonfigurasi sudah tersedia:

   ```powershell
   docker image inspect "gosom/google-maps-scraper:v1.30.1"
   ```

   Default `apps/runner/.env.example` adalah `gosom/google-maps-scraper:v1.30.1`. Nilai eksplisit di `apps/runner/.env` mengesampingkan default, jadi pastikan file tersebut memakai tag yang sama jika ingin hasil uji berulang. Hindari tag yang berubah diam-diam seperti `latest`; jika memilih versi lain, pastikan flag CLI dan format output JSONL kompatibel.
3. Terminal pertama, dari root repo:

   ```powershell
   pnpm dev
   ```

4. Terminal kedua, dari root repo:

   ```powershell
   pnpm runner
   ```

   Runner segera mengirim heartbeat, lalu melakukan claim setiap `JOB_POLL_SECONDS`. Saat job scrape panjang berjalan, heartbeat tetap aktif dan lease diperpanjang. Jika antrean kosong, proses tetap hidup dan menunggu; ini normal, bukan hang. Hentikan dengan `Ctrl+C`; runner membatalkan scraper dan request heartbeat/claim/lease/results/complete yang sedang berlangsung, lalu mencoba melaporkan kegagalan job. Jika Worker dapat dihubungi, job dapat dicoba lagi; jika tidak, lease akan kedaluwarsa dan dipulihkan oleh Worker.
5. Untuk memastikan runner online, lihat `last_seen_at` pada baris runner di Turso development atau periksa endpoint status runner. Untuk menguji job scrape, gunakan fixture khusus Sprint 4 yang menargetkan toko kelontong di Mayong, Jepara. Jalankan isi [`seed/runner-s4-01-fixture.sql`](../seed/runner-s4-01-fixture.sql) pada SQL editor database **development** yang sama dengan Worker. Fixture membuat kategori internal nonaktif, coverage Mayong, dan satu job dengan payload berversi:

   ```json
   {
     "version": 1,
     "query": "toko kelontong di Mayong, Jepara",
     "lang": "id",
     "depth": 1,
     "fixture_id": "s4-01-mayong-kelontong"
   }
   ```

   Script aman dijalankan ulang dan tidak membuat job fixture duplikat. `max_attempts` disetel ke `1`, prioritas job dinaikkan agar mudah diuji, dan kategori fixture nonaktif agar tidak muncul sebagai kategori permintaan biasa. Jika script menghasilkan nol baris pada SELECT terakhir, cek apakah tabel wilayah sudah di-seed dan berisi Mayong di Kabupaten Jepara.

   Runner hanya mengambil job dengan status `queued`; setelah job `done` atau `failed`, jalankan isi [`seed/runner-s4-01-cleanup.sql`](../seed/runner-s4-01-cleanup.sql) lalu jalankan fixture lagi bila ingin menguji ulang. Cleanup membatalkan job fixture queued dan menghapus kategori/coverage khusus setelah tidak ada job yang merujuknya. Jika fixture masih `running`, cleanup sengaja membiarkannya utuh; tunggu hingga job terminal, lalu jalankan cleanup lagi. Baris usaha hasil scrape tidak dihapus karena `places` dideduplikasi dan dapat dipakai coverage lain.

   Jangan jalankan fixture ini pada database production. Query tersebut akan memanggil scraper terhadap Google Maps saat runner mengambil job.
6. Log menunjukkan job yang diambil, selesai, atau gagal. Token dan header autentikasi tidak dicetak; token juga disamarkan jika tercermin dalam body error dari Worker. Hasil scrape tidak dikirim bila adapter gagal; kegagalan API/network menggunakan exponential backoff terbatas, sedangkan job `enrich` ditandai unsupported/non-retryable.

`SCRAPER_MODE` saat ini harus bernilai `cli`. Mode server belum didukung. Container scraper dijalankan secara lokal oleh Docker CLI, tanpa port publik; timeout default 900 detik dan output dibatasi 16 MiB. Untuk host Windows yang harus selalu hidup, gunakan Task Scheduler setelah alur development berhasil diuji; jangan memasang token pada argumen command line atau log terjadwal.

### Verifikasi tanpa menjalankan scraper atau mengakses sumber eksternal

Untuk memverifikasi pemetaan adapter dan kontrak Worker tanpa Docker maupun query Google Maps, jalankan dari root repository:

```powershell
pnpm --filter @umkm-radar/runner test
pnpm --filter @umkm-radar/app test -- src/worker/routes/runner-results.integration.test.ts src/worker/routes/runner.routes.test.ts
```

Tes adapter menggunakan executor dan JSONL fixture lokal; tes Worker memakai database in-memory. Ini adalah verifikasi kontrak tanpa jaringan sumber eksternal, bukan UAT terhadap Docker/Worker development. Fixture SQL Sprint 4 akan memicu query scraper nyata ketika `pnpm runner` mengambil job, jadi jangan jalankan fixture itu sebelum mendapat persetujuan untuk sumber dan operasional.

## Status online/offline

Status runner tidak ditampilkan di halaman ringkasan. Panel status dapat dipasang pada alur permintaan data yang membutuhkan runner, tetapi alur UI tersebut belum tersedia. Untuk saat ini, status dapat diperiksa melalui API `GET /api/runner-status` oleh akun yang sudah disetujui dengan cookie sesi aplikasi. Runner token tidak digunakan untuk endpoint ini.

Respons hanya memuat ID, versi, status, dan waktu heartbeat terakhir—tidak pernah `token_hash`. Ambang dibaca dari `runner.offline_after_seconds`, dengan default 90 detik jika setting belum disimpan. Heartbeat yang tepat berada pada batas timeout masih dihitung `online`; heartbeat yang lebih lama, atau runner tanpa heartbeat, dihitung `offline`. Jika belum ada runner terdaftar, respons berisi daftar kosong.

Endpoint dapat diuji dengan [api-test/runner-status.http](../api-test/runner-status.http). Gunakan sesi akun approved dan database development. Jangan menaruh token sesi di file yang di-commit.

## Rotasi dan pencabutan token

- **Rotasi:** buat token baru, perbarui `runners.token_hash`, lalu ganti `RUNNER_TOKEN` pada `.env` mesin runner. Token lama langsung gagal setelah hash berubah.
- **Cabut akses:** hapus record runner dari tabel `runners` melalui prosedur administrasi database yang aman. Foreign key dapat menghalangi penghapusan jika masih ada job yang menunjuk runner; tinjau job terlebih dahulu dan jangan menghapus data produksi tanpa backup.
- Jika token mentah hilang, token tidak bisa dibaca kembali dari database karena hanya hash yang disimpan; lakukan rotasi.
