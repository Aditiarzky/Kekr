# Operasional Runner

Dokumen ini menjelaskan registrasi identitas runner, autentikasi ke Worker, dan apa yang bisa dijalankan pada kondisi kode sekarang.

> **Status saat ini:** runner belum bisa dijalankan sebagai worker background. `pnpm runner` memvalidasi konfigurasi lalu berhenti dengan pesan adapter Docker scraper belum dipasang. Belum ada loop heartbeat/polling yang aktif. Namun, endpoint Worker untuk runner sudah tersedia dan autentikasi dapat diuji dengan mengirim heartbeat secara manual dari `api-test/runner.http`.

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
JOB_POLL_SECONDS=12
```

`API_BASE_URL` adalah origin Worker saja—tanpa `/api` atau `/api/runner`, karena klien API menambahkan path tersebut. Untuk Worker ter-deploy, gunakan misalnya `https://nama-worker.<akun>.workers.dev`. File `apps/runner/.env` diabaikan Git.

Runner tidak memerlukan `TURSO_DATABASE_URL` atau `TURSO_AUTH_TOKEN`; seluruh akses data dilakukan melalui Worker.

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

## Menjalankan runner background

**Belum bisa dilakukan dengan kode saat ini.** `pnpm runner` akan keluar dengan error adapter scraper belum tersedia; ia tidak mengirim heartbeat, tidak mengambil job, dan tidak menjalankan Docker. Konfigurasi `.env` dan class `RunnerApi` baru fondasi klien.

Sebelum runner dapat dijalankan sungguhan, implementasi masih harus menambahkan:

- loop heartbeat dan polling antrean dengan `JOB_POLL_SECONDS`;
- adapter Docker/CLI untuk `gosom/google-maps-scraper`;
- perpanjangan lease untuk job panjang;
- pengiriman hasil/enrichment dan pelaporan gagal;
- penghentian bersih, backoff, timeout, dan logging operasional.

Setelah implementasi tersebut tersedia, alur operasionalnya adalah:

1. Pastikan Docker tersedia secara lokal/WSL dan scraper hanya bind ke localhost bila dijalankan sebagai server.
2. Pastikan worker terdaftar dan token di `.env` cocok dengan hash database.
3. Jalankan `pnpm runner` dari root repository dan verifikasi heartbeat/job lewat log serta `last_seen_at`.
4. Untuk host Windows yang menetap, gunakan Task Scheduler/PM2 sesuai prosedur operasi yang nanti ditetapkan.

## Status online/offline

Status runner tidak ditampilkan di halaman ringkasan. Panel status dapat dipasang pada alur permintaan data yang membutuhkan runner, tetapi alur UI tersebut belum tersedia. Untuk saat ini, status dapat diperiksa melalui API `GET /api/runner-status` oleh akun yang sudah disetujui dengan cookie sesi aplikasi. Runner token tidak digunakan untuk endpoint ini.

Respons hanya memuat ID, versi, status, dan waktu heartbeat terakhir—tidak pernah `token_hash`. Ambang dibaca dari `runner.offline_after_seconds`, dengan default 90 detik jika setting belum disimpan. Heartbeat yang tepat berada pada batas timeout masih dihitung `online`; heartbeat yang lebih lama, atau runner tanpa heartbeat, dihitung `offline`. Jika belum ada runner terdaftar, respons berisi daftar kosong.

Endpoint dapat diuji dengan [api-test/runner-status.http](../api-test/runner-status.http). Gunakan sesi akun approved dan database development. Jangan menaruh token sesi di file yang di-commit.

## Rotasi dan pencabutan token

- **Rotasi:** buat token baru, perbarui `runners.token_hash`, lalu ganti `RUNNER_TOKEN` pada `.env` mesin runner. Token lama langsung gagal setelah hash berubah.
- **Cabut akses:** hapus record runner dari tabel `runners` melalui prosedur administrasi database yang aman. Foreign key dapat menghalangi penghapusan jika masih ada job yang menunjuk runner; tinjau job terlebih dahulu dan jangan menghapus data produksi tanpa backup.
- Jika token mentah hilang, token tidak bisa dibaca kembali dari database karena hanya hash yang disimpan; lakukan rotasi.
