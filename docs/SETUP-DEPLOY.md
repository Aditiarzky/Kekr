# Panduan Setup, Menjalankan, dan Deploy

Panduan ini untuk kerangka UMKM Digital Radar di Windows. Aplikasi dan Wrangler bisa dijalankan dari PowerShell; **Turso CLI dijalankan dari WSL**. Perintah PowerShell dijalankan dari root repository `D:\projects\Kekr`, kecuali disebutkan lain.

> **Status implementasi:** panduan ini menyiapkan SPA, API health check, Worker, database, callback OAuth Google, sesi, pembuatan admin awal, profil dasar, logout, dan layar status akun. Panel admin persetujuan dan API permintaan data bisnis masih belum tersedia. Adapter Docker scraper dan lifecycle runner lokal sudah tersedia; pembuatan job produk melalui UI/API belum tersedia.

## 1. Prasyarat

Instal dan siapkan:

- Node.js 22 atau lebih baru
- pnpm (workspace ini memakai pnpm 10)
- Akun Cloudflare untuk deploy Workers
- Akun Turso dan Turso CLI untuk database hosted
- WSL 2 (misalnya Ubuntu) untuk menjalankan Turso CLI
- Git, jika mengambil source dari repository

Docker diperlukan nanti ketika adapter `gosom/google-maps-scraper` sudah tersedia; Docker belum dipakai oleh runner saat ini.

Periksa instalasi:

```powershell
node --version
pnpm --version
```

## 2. Instal dependensi dan cek proyek

Dari root repository:

```powershell
pnpm install
pnpm typecheck
pnpm test
pnpm build
```

Jika jaringan registry lambat, ulangi `pnpm install`. Jangan menghapus `pnpm-lock.yaml`; file itu mengunci versi dependensi workspace.

## 3. Buat dan siapkan database Turso

### 3.1 Buat database dan token lewat Turso Web

WSL/Turso CLI **tidak diperlukan** untuk membuat database atau mengambil kredensial bila akun Anda dapat mengelolanya dari Turso Web:

1. Masuk ke dashboard Turso melalui browser.
2. Buat database baru (misalnya `kekr-db`) pada organisasi/group yang diinginkan.
3. Buka halaman database tersebut dan salin **Database URL** dari bagian koneksi/connection details. URL biasanya berbentuk `libsql://<nama-database>-<organisasi>.turso.io`. Ini nilai `TURSO_DATABASE_URL`, bukan URL halaman dashboard dan bukan sekadar nama database.
4. Dari bagian token/credentials database, buat token dengan akses tulis untuk aplikasi ini lalu salin nilainya sebagai `TURSO_AUTH_TOKEN`. Token umumnya hanya ditampilkan saat dibuat; simpan dengan aman. Jangan gunakan token read-only karena aplikasi perlu menulis data.

Nama menu dashboard dapat berubah. Pastikan token dibatasi ke database yang benar dan jangan menaruh URL/token di kode frontend atau repository.

### 3.2 Pilih cara menerapkan skema

**Pembaruan Sprint 1:** skema Drizzle kini mencakup semua 14 tabel. Alur untuk database kosong adalah `pnpm db:migrate` dari migrasi yang ditinjau di `migrations/generated/`; perubahan berikutnya memakai `pnpm db:generate` → review SQL → `pnpm db:migrate`. Migrasi awal juga mengisi settings dan categories bawaan. Seed wilayah tetap terpisah dan dapat diulang.

Database yang sebelumnya dibentuk memakai `0001_init.sql` belum memiliki ledger Drizzle. Jangan jalankan migrasi awal pada database itu karena tabel akan duplikat. Baseline ledger perlu dilakukan sesudah membandingkan tabel, indeks, dan seed; sampai itu dikerjakan, migrasikan database kosong terpisah. SQL awal mempertahankan `COLLATE NOCASE` pada email dan urutan menurun pada indeks review/peluang, detail yang perlu dipertahankan secara manual saat meninjau migrasi berikutnya.

Ada dua opsi, tetapi kondisi proyek saat ini membuat opsi awal lebih tepat:

**Opsi A — gunakan berkas SQL awal (tersedia sekarang).** `0001_init.sql` berisi skema lengkap saat ini. Terapkan dari Turso Web jika dashboard menyediakan SQL editor yang menerima script tersebut. Jika tidak ada SQL editor atau script ditolak, gunakan `turso db shell` sebagai cara alternatif untuk eksekusi SQL.

**Opsi B — migrasi dengan Drizzle (jalur yang disarankan setelah schema lengkap).** Drizzle Kit bisa menghasilkan dan menerapkan migrasi, tetapi schema TypeScript di repo saat ini **belum lengkap**: `apps/app/src/worker/db/schema.ts` baru memetakan tabel `runners` dan `jobs`, sedangkan `0001_init.sql` membuat tabel lain, indeks, constraint, dan data awal. Karena itu, jangan jalankan `drizzle-kit push`/`migrate` sekarang dengan schema parsial pada database yang ingin berisi skema lengkap—itu bukan migrasi pengganti `0001_init.sql`.

Sebelum beralih sepenuhnya ke Drizzle, lengkapi schema untuk semua tabel, relasi, indeks unik parsial, constraint, dan data awal; lalu generate migrasi, tinjau SQL yang dihasilkan, dan uji pada database development. Setelah siap, gunakan pola `drizzle-kit generate` → review file SQL → `drizzle-kit migrate` untuk migrasi yang terlacak. `drizzle-kit push` lebih cocok untuk iterasi development yang terkontrol, bukan sebagai pengganti migrasi produksi yang ditinjau.

### 3.3 Jika memakai Turso CLI untuk menjalankan SQL

Turso CLI pada setup Windows ini dijalankan melalui WSL. Ini **opsional**, hanya bila Anda perlu menjalankan script SQL lokal dan tidak memakai SQL editor UI:

1. Pastikan WSL 2 dan distribusi Linux (misalnya Ubuntu) tersedia. Jika belum, jalankan `wsl --install` dari PowerShell Administrator dan selesaikan setup Ubuntu.
2. Instal CLI di terminal WSL mengikuti [dokumentasi instalasi Turso CLI](https://docs.turso.tech/cli/installation), lalu verifikasi:

   ```bash
   turso --version
   ```

3. Login ke akun Turso dan masuk ke repository Windows dari WSL:

   ```bash
   turso auth login
   cd /mnt/d/projects/Kekr
   pwd
   ```

   Sesuaikan `/mnt/d/projects/Kekr` dengan lokasi repository Anda. `pwd` harus menunjukkan direktori repo.

4. Jalankan SQL awal ke database yang sudah dibuat dari UI:

   ```bash
   turso db shell "kekr-db" < 0001_init.sql
   ```

   Ganti `kekr-db` dengan nama database Anda. Input redirection membaca file repo Windows melalui mount WSL.

### 3.4 Opsional: seed wilayah

Jalankan generator dari PowerShell di root repo:

```powershell
pnpm seed:regions
```

Jika Turso Web menyediakan SQL editor yang dapat menjalankan isi `seed/regions.sql`, Anda bisa mengimpor dari sana. Jika tidak, jalankan import dari WSL di `/mnt/d/projects/Kekr`:

```bash
turso db shell "kekr-db" < seed/regions.sql
```

Generator mengunduh data dari `wilayah.id`; file output tersimpan di folder repo Windows dan dapat dibaca WSL lewat `/mnt/d/...`. Seed aman dijalankan ulang karena memakai upsert.

## 4. Lokasi dan isi file environment

Setelah mendapatkan URL dan token di Turso Web, simpan nilai itu sesuai proses pemakainya. `.env.example` di root hanya template; aplikasi tidak otomatis membacanya:

| Lokasi | Pemakai | Nilai |
|---|---|---|
| `apps/app/.dev.vars` | Worker saat development lokal | Database, OAuth, dan moderasi kategori: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `SESSION_SECRET`, `ADMIN_EMAIL`, `OPENAI_API_KEY` |
| `apps/app/.env` | Drizzle Kit (generate/migrate) | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` |
| Cloudflare Worker bindings/secrets | Worker setelah deploy | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `SESSION_SECRET`, `ADMIN_EMAIL`, `OPENAI_API_KEY` |
| `apps/app/wrangler.jsonc` | Binding rate limit lokal dan deploy | `OAUTH_RATE_LIMITER` (binding non-secret; tidak ditaruh di `.dev.vars`) |
| `apps/runner/.env` | Runner lokal (belum berfungsi karena adapter scraper belum ada) | `API_BASE_URL`, `RUNNER_ID`, `RUNNER_TOKEN`, `SCRAPER_MODE`, `JOB_POLL_SECONDS` |
| `.env.example` | Tidak dipakai otomatis | Template nama variabel tanpa secret nyata |

`apps/app/.dev.vars` dan `apps/runner/.env` diabaikan Git. Jangan gunakan `VITE_*` untuk rahasia Turso karena variabel frontend dapat terekspos ke browser.

**Khusus migrasi Drizzle:** `apps/app/.dev.vars` dipakai Wrangler untuk Worker lokal. Drizzle Kit tidak membacanya. Sebaliknya, `apps/app/drizzle.config.ts` sekarang memuat `apps/app/.env` menggunakan dotenv. Siapkan file konfigurasi itu dari PowerShell di root repository:

```powershell
Copy-Item .\apps\app\.env.example .\apps\app\.env
code .\apps\app\.env
```

Isi `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN` di `apps/app/.env` dengan kredensial database yang sesuai. File `.env` diabaikan Git. Dari root repository, `pnpm db:generate` dan `pnpm db:migrate` akan menjalankan Drizzle Kit dalam folder `apps/app`, sehingga konfigurasi tersebut memuat `.env` itu. Jangan jalankan migrasi ke production sampai schema lengkap dan SQL hasil generate sudah diperiksa.

## 5. Menjalankan secara lokal

1. Dari PowerShell, root repo, salin template sebagai file Worker lokal:

   ```powershell
   Copy-Item .\.env.example .\apps\app\.dev.vars
   ```

2. Buka `apps/app/.dev.vars` di editor dan isi kredensial Turso serta Google. `GOOGLE_REDIRECT_URI` lokal harus sama dengan URI yang didaftarkan di Google Cloud; `SESSION_SECRET` harus acak dan minimal 32 byte:

   ```dotenv
   TURSO_DATABASE_URL=libsql://nama-database-organisasi.turso.io
   TURSO_AUTH_TOKEN=token-yang-dihasilkan-turso
   GOOGLE_CLIENT_ID=client-id-dari-google
   GOOGLE_CLIENT_SECRET=client-secret-dari-google
   GOOGLE_REDIRECT_URI=http://localhost:5173/api/auth/google/callback
   SESSION_SECRET=nilai-acak-minimal-32-byte
   ADMIN_EMAIL=alamat-email-admin
   OPENAI_API_KEY=api-key-openai-untuk-moderasi-kategori
   ```

   Ini file untuk aplikasi/Worker lokal, **bukan** file runner. Tidak perlu tanda kutip. Hapus baris runner dari salinan template bila tidak dipakai.

   Rate limit OAuth tidak memerlukan variabel environment tambahan. Wrangler membaca binding `OAUTH_RATE_LIMITER` dari `apps/app/wrangler.jsonc`.

3. Di PowerShell, tetap dari root repo, mulai aplikasi:

   ```powershell
   pnpm dev
   ```

4. Buka `http://localhost:5173`. Health check API umum ada di `http://localhost:5173/api/health` dan seharusnya merespons:

   ```json
   { "status": "ok", "service": "umkm-digital-radar-api" }
   ```

Health check belum menguji koneksi database. Untuk menghentikan Vite, tekan `Ctrl+C`.

Untuk menguji koneksi database secara langsung, buka `http://localhost:5173/api/health/database`:

- `200 {"status":"ok","database":"connected"}` berarti Worker berhasil menjalankan query ke Turso.
- `503 {"status":"error","database":"not_configured"}` berarti `TURSO_DATABASE_URL` atau `TURSO_AUTH_TOKEN` belum diisi pada `apps/app/.dev.vars`.
- `503 {"status":"error","database":"invalid_url_scheme","expected":"libsql://"}` berarti URL memakai skema yang tidak didukung. Untuk Turso, gunakan URL yang dimulai `libsql://`; `turso://` bukan skema koneksi yang diterima driver libSQL.
- `503 {"status":"error","database":"unavailable"}` berarti konfigurasi tersedia, tetapi koneksi/query gagal. Periksa URL, token, akses jaringan, dan log terminal Worker.

## 6. Setup manual Cloudflare dan deploy

### 6.1 Buat akun dan hubungkan Wrangler

1. Buat akun Cloudflare dan aktifkan Workers.
2. Dari PowerShell, root repo, login Wrangler dan pastikan akun yang benar aktif:

   ```powershell
   pnpm --filter @umkm-radar/app exec wrangler login
   pnpm --filter @umkm-radar/app exec wrangler whoami
   ```

### 6.2 Tambahkan rahasia produksi

File `apps/app/.dev.vars` hanya untuk lokal dan **tidak ikut ter-upload saat deploy**. Daftarkan secret database, client ID/secret Google, dan `SESSION_SECRET` pada Worker. `GOOGLE_REDIRECT_URI` adalah binding konfigurasi eksplisit yang harus cocok persis dengan URI callback terdaftar.

```powershell
pnpm --filter @umkm-radar/app exec wrangler secret put TURSO_DATABASE_URL
pnpm --filter @umkm-radar/app exec wrangler secret put TURSO_AUTH_TOKEN
pnpm --filter @umkm-radar/app exec wrangler secret put GOOGLE_CLIENT_ID
pnpm --filter @umkm-radar/app exec wrangler secret put GOOGLE_CLIENT_SECRET
pnpm --filter @umkm-radar/app exec wrangler secret put SESSION_SECRET
pnpm --filter @umkm-radar/app exec wrangler secret put ADMIN_EMAIL
pnpm --filter @umkm-radar/app exec wrangler secret put OPENAI_API_KEY
```

`OPENAI_API_KEY` digunakan Worker untuk memanggil `omni-moderation-latest` saat kategori baru dibuat. Jika secret ini tidak tersedia atau API moderasi gagal, endpoint kategori menolak pembuatan kategori (*fail closed*). Jangan menaruh key ini di frontend, `.env` yang dibundel client, atau repository.

Atur `GOOGLE_REDIRECT_URI` sebagai Worker variable melalui Cloudflare/Wrangler. Verifikasi nama Worker `umkm-digital-radar` dan URI pada konfigurasi/akun yang dipilih.

Binding `OAUTH_RATE_LIMITER` juga didefinisikan di `wrangler.jsonc`, bukan sebagai secret. `namespace_id` harus berupa integer yang unik di akun Cloudflare tersebut; ganti nilainya bila sudah dipakai binding lain di akun itu. Batas saat ini adalah 10 request per 60 detik per IP untuk masing-masing endpoint OAuth start dan callback. Counter Cloudflare bersifat approximate per lokasi, bukan batas global yang ketat; pengguna di balik IP bersama berbagi budget.

### 6.3 Build dan deploy

Pastikan database remote yang URL/token-nya didaftarkan sudah dibuat dan migrasi SQL sudah diterapkan. Lalu dari PowerShell, root repository:

```powershell
pnpm build
Push-Location .\apps\app
pnpm exec wrangler deploy --config .\dist\umkm_digital_radar\wrangler.json
Pop-Location
```

Build Vite menghasilkan Worker dan konfigurasi deploy di `apps/app/dist/umkm_digital_radar/`, serta aset SPA di `apps/app/dist/client/`. Perintah deploy menggunakan konfigurasi hasil build tersebut.

Setelah deploy selesai, gunakan URL `*.workers.dev` yang ditampilkan Wrangler dan buka `/api/health`. Halaman SPA juga tersedia di URL yang sama. Route Worker terjadwal dikonfigurasi setiap 5 menit untuk mengembalikan job dengan lease kedaluwarsa.

Untuk deploy perubahan berikutnya, ulangi `pnpm build` dan langkah deploy di atas. Jangan deploy hanya folder sumber tanpa menjalankan build.

## 7. OAuth Google

Login menggunakan `GET /api/auth/google` dan callback `GET /api/auth/google/callback`. Alur memakai Authorization Code + PKCE S256, state bertanda tangan yang diikat ke cookie browser, dan UserInfo Google untuk membaca `sub`, email terverifikasi, nama, serta foto.

1. Buat project di Google Cloud Console.
2. Konfigurasikan OAuth consent screen dengan scope dasar `openid`, `email`, dan `profile`.
3. Buat OAuth Client ID bertipe **Web application**.
4. Daftarkan redirect URI tepat `http://localhost:5173/api/auth/google/callback` untuk lokal dan `https://<worker-domain>/api/auth/google/callback` untuk produksi.
5. Atur `GOOGLE_REDIRECT_URI` eksplisit pada setiap environment agar sama persis dengan URI terdaftar. Simpan client ID, client secret, dan `SESSION_SECRET` di Worker secrets, bukan di frontend.
6. Untuk membuka login bagi pengguna umum, selesaikan status consent screen sesuai ketentuan Google.

Callback yang gagal mengarahkan ke `/login?error=login_failed`; halaman menampilkan pesan gagal dan tombol untuk mencoba lagi. Callback berhasil membuat atau menemukan akun dasar, membuat sesi acak yang hanya disimpan hash-nya di database, lalu mengarahkan ke `/`.

Akun baru biasa berstatus `pending`; email yang cocok dengan `ADMIN_EMAIL` (tanpa membedakan kapitalisasi) mendapat role `admin` dan status `approved`. Atur `ADMIN_EMAIL` sebelum login pertama. `GET /api/auth/me` mengembalikan profil/status akun, `PATCH /api/auth/profile` menyimpan tujuan penggunaan yang wajib dan maksimal 1.000 karakter, dan `POST /api/auth/logout` mencabut sesi. Perubahan profil dan logout dilindungi pemeriksaan CSRF berbasis origin; endpoint yang membutuhkan persetujuan harus memakai middleware `requireApprovedAccount`.

## 8. Runner dan Docker

Panduan registrasi ID/token, autentikasi Worker, konfigurasi Docker, menjalankan runner, dan batas implementasi ada di [RUNNER-OPERATIONS.md](./RUNNER-OPERATIONS.md). `pnpm runner` menjalankan heartbeat dan polling antrean; agar scraper benar-benar berjalan, siapkan job scrape uji di database development. Jangan arahkan pengujian ke database production.

## 9. Migrasi skema dan seed

**Status Sprint 1:** semua 14 tabel sekarang dipetakan di schema Drizzle. `migrations/generated/0000_smiling_zodiak.sql` adalah migrasi awal tersimpan. Database lama dari `0001_init.sql` perlu baseline sebelum `db:migrate`; jangan jalankan migrasi awal langsung di sana.

- `0001_init.sql` adalah skema awal lengkap yang harus diterapkan ke database baru.
- `apps/app/src/worker/db/schema.ts` belum mencakup semua tabel di SQL awal.
- `pnpm db:generate` dan `pnpm db:migrate` tersedia, tetapi belum menjadi jalur migrasi penuh untuk seluruh skema aplikasi. Saat ini Drizzle Kit hanya melihat tabel yang didefinisikan di `schema.ts`, bukan semua objek pada `0001_init.sql`.
- Setelah schema Drizzle lengkap, Drizzle Kit membaca `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN` dari `apps/app/.env`; file tersebut terpisah dari `apps/app/.dev.vars`.
- Tinjau hasil `generate` dan uji migrasi pada database development sebelum production. Jangan gunakan `push` dengan schema parsial pada database berisi skema awal.
- Seed wilayah menghasilkan `seed/regions.sql`; file tersebut dapat dibuat ulang dan diterapkan berulang kali (upsert).

Sebelum migrasi produksi, buat cadangan database dan tinjau SQL yang akan dijalankan.

## Struktur kode

Kode mengikuti pemisahan MVC yang disesuaikan untuk API + SPA:

- Backend: `src/worker/routes/` menghubungkan URL ke controller; `controllers/` membentuk respons HTTP; `services/` menangani autentikasi dan aturan bisnis; `models/` menjadi repository query Drizzle; `db/schema.ts` mendefinisikan model tabel.
- Frontend React memakai struktur feature-first: `src/react-app/features/<fitur>/` mengelompokkan services/API, context, hooks, komponen, dan tipe; `pages/` berisi halaman route; `routes/` memetakan URL; `app/App.tsx` memasang provider global; `styles/` memuat gaya global dan import Tailwind CSS v4 melalui plugin Vite.
- `src/worker/app.ts` dan `src/react-app/main.tsx` tetap menjadi composition/bootstrap entry point.

## 11. Pemeriksaan dan pemecahan masalah

| Gejala                                            | Pemeriksaan                                                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `pnpm` tidak ditemukan                            | Instal pnpm/corepack, tutup dan buka terminal baru, lalu periksa `pnpm --version`.                                           |
| `turso` tidak ditemukan di WSL                    | Pastikan CLI diinstal di distribusi WSL, buka terminal WSL baru, lalu periksa `turso --version`.                              |
| File SQL tidak ditemukan di WSL                   | Jalankan `pwd`; pindah ke `/mnt/d/projects/Kekr` atau mount path repo Anda yang benar.                                        |
| Aplikasi lokal tidak membaca Turso                | Pastikan nilainya berada di `apps/app/.dev.vars`, bukan root `.env.example` atau `apps/runner/.env`; restart `pnpm dev`.     |
| API produksi tidak membaca Turso                  | Pastikan secrets didaftarkan ke akun/Worker Cloudflare yang sama dengan target deploy.                                       |
| Endpoint runner memberi `503`                     | Periksa `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN` di `.dev.vars`/Worker secrets.                                           |
| Endpoint runner memberi `401`                     | Pastikan ID runner terdaftar dan token mentah cocok dengan SHA-256 hash di database.                                         |
| Wrangler tidak menemukan akun                     | Jalankan `pnpm --filter @umkm-radar/app exec wrangler login`, lalu `pnpm --filter @umkm-radar/app exec wrangler whoami`.     |
| Runner keluar dengan pesan adapter belum tersedia | Ini kondisi yang diharapkan pada kerangka sekarang; integrasi scraper belum dibuat.                                          |
| Login Google tidak dapat dimulai                  | OAuth dan endpoint autentikasi belum diimplementasikan.                                                                      |

## 12. Checklist sebelum produksi

- [ ] Ganti dan simpan semua rahasia hanya melalui Wrangler secrets / pengelola rahasia.
- [ ] Terapkan dan verifikasi skema database pada database produksi.
- [ ] Uji pemulihan/cadangan Turso dan prosedur migrasi.
- [ ] Implementasikan OAuth, otorisasi pengguna/admin, serta perlindungan CSRF dan rate limit.
- [ ] Implementasikan API pengguna, penyimpanan hasil scraper, dan adapter runner; uji alur end-to-end.
- [ ] Tinjau kebijakan privasi, sumber data, dan syarat layanan sumber data.
- [ ] Verifikasi log, batas Workers, subrequest database, serta biaya sebelum membuka akses umum.
