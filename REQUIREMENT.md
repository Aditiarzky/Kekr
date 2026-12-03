# Requirement – UMKM Digital Radar

Versi 0.2 · 10 November 2026 · Selaras dengan PRD v0.2

Dokumen ini menetapkan tech stack, batas platform yang memengaruhi desain, dan kebutuhan akun serta perangkat. Perubahan dari v0.1: SvelteKit + D1 diganti React (SPA) + Hono + Turso, login memakai Google, dan program di laptop dinamai **runner**.

Angka batas platform diambil dari dokumentasi resmi dan halaman harga pada 10 November 2026. Harga dan batas bisa berubah, jadi cek ulang sebelum bergantung padanya. Hal yang belum saya verifikasi ditandai sebagai "perlu diuji".

## 1. Ringkasan keputusan

| Lapisan              | Pilihan                                                                 | Status                                      |
| -------------------- | ----------------------------------------------------------------------- | ------------------------------------------- |
| Bahasa               | TypeScript di seluruh kode                                              | Disarankan                                  |
| Frontend             | React + Vite, **SPA tanpa SSR**                                         | Diputuskan                                  |
| API                  | **Hono** di Cloudflare Workers, satu proyek dengan SPA (Workers Assets) | Diputuskan                                  |
| Database             | **Turso** (libSQL, kompatibel SQLite)                                   | Diputuskan                                  |
| ORM                  | Drizzle ORM + drizzle-kit (driver libsql)                               | Disarankan                                  |
| Autentikasi          | **Login Google (OAuth)**, sesi cookie, persetujuan admin                | Diputuskan                                  |
| Paket Cloudflare     | **Mulai dari Workers Free**                                             | Diputuskan; lihat bagian 5 untuk kapan naik |
| Validasi             | Zod + `@hono/zod-validator`                                             | Disarankan                                  |
| Data fetching UI     | TanStack Query, React Router                                            | Disarankan                                  |
| UI                   | Tailwind CSS + shadcn/ui                                                | Disarankan                                  |
| Peta / Grafik        | react-leaflet + OpenStreetMap / Chart.js                                | Disarankan                                  |
| Runner di laptop     | Node.js 22 LTS + TypeScript                                             | Disarankan                                  |
| Scraper              | `gosom/google-maps-scraper` lewat Docker                                | Diputuskan                                  |
| Crawl website/sosmed | `fetch` + `cheerio`; Playwright sebagai cadangan                        | Disarankan                                  |
| Pengujian            | Vitest                                                                  | Disarankan                                  |
| Repo                 | Monorepo pnpm workspaces                                                | Disarankan                                  |

**Istilah:** _Worker_ = Cloudflare Worker (API Hono). _Runner_ = program Node.js di laptop yang menarik job dan menjalankan scraper. Di PRD, runner masih disebut "worker".

## 2. Arsitektur

```
Browser (React SPA)
   │  halaman & aset statis: dilayani Workers Assets, tidak menjalankan Worker
   │  /api/*                : menjalankan Worker (Hono)
   ▼
Cloudflare Worker (Hono) ───────► Turso (libSQL, lewat HTTP)
   ▲        ▲
   │        └── Cron Trigger: kembalikan job yang lease-nya kedaluwarsa
   │
Runner (laptop, Node.js) ── menarik job lewat /api/runner/* ──► Docker: google-maps-scraper
```

Dasar teknisnya: Cloudflare menyediakan template resmi `vite-react-template` yang menggabungkan Hono API dan React SPA dalam satu proyek dengan plugin Vite Cloudflare. Di template itu `assets.not_found_handling` diset ke `single-page-application`, sehingga rute yang ditangani SPA tidak masuk ke Worker dan tidak memakan jatah CPU maupun request. Hanya `/api/*` yang menjalankan Worker, dan hanya mengembalikan JSON.

Catatan implementasi:

- Pastikan `/api/*` tidak jatuh ke `index.html` (atur `run_worker_first` untuk `/api/*` di `wrangler.jsonc`). Permintaan yang memicu Worker dihitung ke batas paket.
- `src/worker/index.ts` mengekspor `fetch` (Hono) dan `scheduled` (Cron).
- Hindari library yang bergantung pada modul native Node.js di sisi Worker. Aktifkan `nodejs_compat` bila ada library yang membutuhkannya.
- Tanpa SSR, halaman publik tidak SEO-friendly. Untuk aplikasi yang wajib login ini tidak masalah; landing page bisa dibuat statis.

## 3. Hono, Drizzle, dan Turso

**Hono** dipakai karena sekarang punya alasan jelas: klien RPC bertipe (`hono/client`) antara SPA dan API, handler `scheduled` untuk Cron, dan middleware bawaan seperti CSRF (`hono/csrf`) dan cookie (`hono/cookie`). Logika bisnis (kuota, claim job, skor, persetujuan akun) ditulis sebagai fungsi biasa di `src/worker/services/`, terpisah dari rute, agar mudah diuji.

**Drizzle + Turso:**

- Koneksi memakai klien libsql versi web (berbasis HTTP, cocok untuk Workers) dengan `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN` sebagai secret. Tidak ada binding seperti D1.
- Gunakan batch untuk beberapa statement yang harus berjalan bersama. Turso kemungkinan juga mendukung transaksi sungguhan lewat klien libsql; perlu diuji.
- **Migrasi:** dua jalur yang valid. (a) `schema.ts` Drizzle sebagai sumber kebenaran, migrasi di-generate dengan `drizzle-kit generate`. (b) SQL tulisan tangan (`migrations/0001_init.sql`) diterapkan dengan `turso db shell <NAMA_DB> < migrations/0001_init.sql`. Saran: jalur (a), dengan `0001_init.sql` sebagai referensi dan sumber data awal (`settings`, `categories`). Setelah generate, periksa apakah indeks unik parsial `uq_jobs_scrape_active` dan constraint `CHECK` ikut terbentuk; bila tidak, tambahkan lewat migrasi SQL kustom. Belum diuji.
- **Foreign key:** pastikan aktif di koneksi (`PRAGMA foreign_keys = ON` bila perlu); perilaku bawaan Turso perlu diperiksa.
- **Claim job atomik** (`UPDATE ... WHERE id = (SELECT ...) RETURNING`) ditulis dengan `sql` template Drizzle.

## 4. Database: Turso

### Batas paket gratis (dicek 10 Nov 2026)

| Batas                 | Turso Gratis       |
| --------------------- | ------------------ |
| Storage total         | 5 GB               |
| Jumlah database       | 100                |
| Baca baris            | 500 juta per bulan |
| Tulis baris           | 10 juta per bulan  |
| Pemulihan titik waktu | 1 hari             |

Paket Developer ($4,99/bulan menurut halaman harga Turso) menaikkan menjadi 9 GB, 2,5 miliar baca, dan 25 juta tulis per bulan. Cek halaman resmi sebelum memutuskan.

### Estimasi untuk 1 sampai 5 kabupaten (asumsi, belum diukur)

- Satu usaha sekitar 2 KB termasuk indeks (tanpa `raw_json`). Sekitar 10 sampai 15 ribu usaha berarti 30 sampai 60 MB, jauh di bawah 5 GB.
- Penulisan: satu usaha menghasilkan kira-kira 10 sampai 15 baris tertulis (usaha, indeks, relasi cakupan, pengayaan, skor). Dengan batas awal 50 job per hari (sekitar 800 usaha), itu sekitar 10 ribu baris per hari atau sekitar 300 ribu per bulan, kira-kira 3% dari jatah 10 juta.
- Pembacaan: Turso menagih **per baris yang dibaca**, jadi query tanpa indeks (full scan) langsung terasa. Semua query daftar memakai indeks dan paginasi; hindari `COUNT(*)` berulang pada tabel besar.
- Kolom `raw_json` tetap dikosongkan secara bawaan. Storage bukan lagi kendala, tetapi ulasan dan foto membuat baris besar dan memperbesar baris yang terbaca.

### Konsekuensi memilih Turso

- Setiap query adalah panggilan HTTP dan dihitung sebagai **subrequest** (batas 50 per request di Workers Free). Endpoint harus hemat query dan memakai batch.
- Ada satu hop jaringan tambahan dari Worker ke Turso. Pilih region Turso yang terdekat dengan lokasi pengguna dan Worker.
- **Cadangan:** pemulihan titik waktu hanya 1 hari. Jadwalkan ekspor berkala (dump database lewat Turso CLI; cek perintah terbaru) dari laptop.

## 5. Batas Workers yang memengaruhi desain

| Batas                                         | Workers Free | Workers Paid ($5/bulan)                  |
| --------------------------------------------- | ------------ | ---------------------------------------- |
| Waktu CPU per request HTTP                    | **10 ms**    | 30 detik (bisa dinaikkan sampai 5 menit) |
| Waktu CPU per Cron Trigger                    | 10 ms        | 30 detik                                 |
| Subrequest per request (termasuk query Turso) | **50**       | 10.000                                   |
| Request ke Worker per hari                    | 100.000      | Tanpa batas                              |

Waktu CPU hanya menghitung waktu eksekusi kode. Waktu menunggu jaringan atau database tidak dihitung.

Konsekuensi setelah keputusan "tanpa SSR + login Google":

1. **Beban CPU utama hilang.** SSR tidak ada, dan tidak ada hash kata sandi (yang pada pengukuran pihak ketiga memakan sekitar 66 ms CPU, jauh di atas 10 ms). API hanya melayani JSON.
2. **Login Google tetap punya biaya CPU kecil:** verifikasi ID token (tanda tangan RSA) atau pemanggilan endpoint userinfo, plus serialisasi JSON. Perlu diukur. Bila memakai token ID, uji dulu apakah masih di bawah 10 ms; alternatif yang lebih ringan di CPU adalah memanggil endpoint userinfo Google dengan access token (menunggu jaringan tidak dihitung).
3. **Batas 50 subrequest per request:** setiap permintaan API harus memakai sedikit query. Pengiriman hasil dari runner dibatasi 10 sampai 20 usaha per request dengan batch.
4. **Cron di paket gratis dibatasi 10 ms CPU.** Tugas pengembalian lease harus berupa satu query ringan.

**Kapan naik ke Workers Paid ($5/bulan):** bila Workers Logs menunjukkan error "exceeded CPU time limit" (kode 1102), bila batas 100.000 request per hari mulai tercapai, atau bila 50 subrequest tidak cukup untuk endpoint tertentu. Pantau CPU per endpoint sejak awal.

## 6. Autentikasi: login Google

Alur:

1. Pengguna menekan "Masuk dengan Google" → `GET /api/auth/google` mengarahkan ke Google (Authorization Code + PKCE, dengan parameter `state`).
2. Google mengembalikan ke `GET /api/auth/google/callback`. Server menukar kode, mengambil identitas (`sub`, email, nama, foto).
3. Server mencari pengguna berdasarkan `google_sub`; jika belum ada, dibuat dengan `status = 'pending'`. Email yang sama dengan `ADMIN_EMAIL` otomatis menjadi `admin` dan `approved`.
4. Server membuat sesi: token acak disimpan sebagai **hash** di tabel `sessions`; cookie `HttpOnly`, `Secure`, `SameSite=Lax`.
5. Akun `pending` diarahkan ke halaman "lengkapi profil" (isi tujuan penggunaan) lalu halaman status. Admin menyetujui atau menolak dari panel admin. Akun yang menunggu hanya melihat halaman info dan status.

Catatan:

- Skema sudah disesuaikan: `users.google_sub` (unik), `avatar_url`, dan `purpose` boleh kosong sampai profil diisi. Kolom `password_hash` dihapus.
- Setiap request API membaca sesi dari database (satu query). Cukup untuk skala awal; bila terasa berat, sesi bisa di-cache.
- Library: boleh memakai `@hono/oauth-providers` atau menulis sendiri dengan `fetch`. Periksa dukungan PKCE dan `state` sebelum memutuskan.
- Di Google Cloud Console: buat OAuth client (Web application), daftarkan redirect URI untuk lokal (`http://localhost:...`) dan domain produksi (`*.workers.dev` cukup). Atur layar persetujuan; dengan scope dasar (`openid`, `email`, `profile`), status Produksi biasanya tidak memerlukan verifikasi tambahan, tetapi cek ketentuan Google terkini. Selama status Testing, hanya pengguna uji yang bisa masuk.

## 7. Runner di laptop

- **Runtime:** Node.js 22 LTS dengan TypeScript; `fetch` bawaan dipakai untuk memanggil API (`docs/runner-api.md`).
- **Scraper:** image Docker `gosom/google-maps-scraper`. Bila dijalankan sebagai server, ikat ke localhost saja (`-p 127.0.0.1:8080:8080`). Di Windows, README scraper menyebut penggunaan lewat WSL.
- **Proses latar belakang:** pm2, atau Task Scheduler (Windows) / systemd (Linux), agar runner hidup kembali setelah restart.
- **Daya:** matikan mode tidur selama runner berjalan; satu job pada satu waktu dulu, dengan jeda antar job.
- **Konfigurasi runner (`.env`):** `API_BASE_URL`, `RUNNER_ID`, `RUNNER_TOKEN`, `SCRAPER_MODE` (`cli` atau `server`), `JOB_POLL_SECONDS`.
- **Crawl:** `cheerio` untuk HTML statis. Halaman link-in-bio atau situs yang dirender JavaScript mungkin tidak terbaca dengan `fetch` biasa; uji dengan contoh nyata (misalnya Linktree) sebelum memutuskan memakai Playwright.
- **Pencarian sosmed untuk usaha tanpa website** (`detection_source = search`) memerlukan sumber pencarian. Pencarian web tanpa API itu rapuh; opsi API berbayar ada tetapi belum dipilih. Fase 2 dimulai dari klasifikasi kolom website dan crawl.

## 8. Struktur repo

```
umkm-radar/
├─ apps/
│  ├─ app/                    satu proyek Vite: Worker (Hono) + SPA (React)
│  │  ├─ src/worker/          Hono: rute, services (kuota, claim job, skor, auth), db/schema.ts
│  │  ├─ src/react-app/       UI (React Router, TanStack Query, shadcn/ui)
│  │  └─ wrangler.jsonc       assets (SPA), run_worker_first, Cron Trigger
│  └─ runner/                 Node.js di laptop: loop job, scraper, crawler
├─ packages/
│  └─ shared/                 normalizeName, klasifikasi website, tipe, konstanta skor
├─ migrations/                SQL migrasi
├─ scripts/                   seed-regions.mjs
├─ docs/                      runner-api.md
├─ requirement.md
└─ pnpm-workspace.yaml
```

`packages/shared` penting: `normalizeName` (pencocokan kecamatan) dan klasifikasi `website_type` dipakai di Worker dan runner, jadi harus satu sumber.

## 9. Kebutuhan akun dan perangkat

Akun dan layanan:

- [ ] Akun Cloudflare (Workers Free)
- [ ] Akun Turso dan Turso CLI, dengan satu database
- [ ] Project Google Cloud dengan OAuth client (layar persetujuan dan redirect URI)
- [ ] Repo GitHub (opsional, untuk CI dan cadangan kode)
- [ ] Domain sendiri (opsional; `*.workers.dev` cukup untuk tahap awal)

Perangkat dan perangkat lunak di laptop:

- [ ] Node.js 22 LTS atau lebih baru, pnpm
- [ ] Docker (Docker Desktop, atau Docker Engine di Linux/WSL)
- [ ] Wrangler (`npm i -D wrangler`)
- [ ] Laptop yang bisa dibiarkan menyala dan tersambung internet selama runner berjalan

## 10. Variabel lingkungan dan rahasia

Worker (Wrangler secrets / `.dev.vars`):

| Nama                                       | Fungsi                                              |
| ------------------------------------------ | --------------------------------------------------- |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`   | Koneksi database                                    |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Login Google                                        |
| `SESSION_SECRET`                           | Penandatanganan `state` dan cookie pendukung        |
| `ADMIN_EMAIL`                              | Akun yang otomatis menjadi admin saat login pertama |

Runner (`.env`, jangan di-commit): `API_BASE_URL`, `RUNNER_ID`, `RUNNER_TOKEN`.

## 11. Kebutuhan non-fungsional

**Keamanan**

- Kuota dan persetujuan akun ditegakkan di server, bukan di antarmuka.
- Token runner hanya disimpan sebagai hash; scraper tidak terbuka ke internet.
- Cookie sesi `HttpOnly`, `Secure`, `SameSite=Lax`; middleware CSRF aktif untuk metode yang mengubah data; semua input divalidasi dengan Zod.
- Batasi percobaan login dan permintaan data (penghitung sederhana di database atau fitur rate limiting Cloudflare).
- Runner mengakses database **hanya lewat API**, bukan langsung ke Turso, agar aturan kuota dan validasi tidak terlewati.

**Performa** (target awal dari PRD, belum diukur)

- Wilayah yang sudah di-cache tampil dalam kurang dari 3 detik; query selalu memakai indeks dan paginasi.
- Wilayah baru: data muncul dalam kurang dari 15 menit sejak job diambil runner.

**Privasi dan kepatuhan**

- Simpan hanya data usaha yang tampil publik; jelaskan sumber data di antarmuka.
- Data pengguna dibatasi pada yang dibutuhkan dari Google (id, email, nama, foto) dan tujuan penggunaan.
- Scraping Google Maps melanggar ketentuan layanan Google. Risiko ini diterima secara sadar untuk skala kecil, dan sumber data dibuat mudah diganti (modul pengambil data terpisah dari sisa sistem).
- Peta memakai tile OpenStreetMap: ikuti kebijakan penggunaan tile mereka (atribusi, tanpa lonjakan permintaan massal).

**Bahasa antarmuka:** Indonesia.

## 12. Risiko teknis yang diketahui

| Risiko                                                                    | Penanganan                                                          |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| CPU 10 ms terlampaui pada endpoint tertentu (termasuk callback login)     | Ukur lewat Workers Logs; naik ke Workers Paid bila perlu            |
| Batas 50 subrequest per request                                           | Batch, potongan kecil untuk hasil dari runner, endpoint hemat query |
| Full scan di Turso menghabiskan kuota baca                                | Indeks dan paginasi; jangan `COUNT(*)` berulang                     |
| Pemulihan titik waktu hanya 1 hari                                        | Ekspor berkala dari laptop                                          |
| Indeks unik parsial atau `CHECK` tidak ikut ter-generate oleh drizzle-kit | Periksa hasil generate; tambah migrasi SQL kustom                   |
| Foreign key tidak aktif secara bawaan                                     | `PRAGMA foreign_keys = ON` di koneksi; uji                          |
| Link-in-bio tidak terbaca tanpa JavaScript                                | Uji dengan contoh nyata; cadangan Playwright                        |
| Nama kecamatan Google Maps tidak cocok dengan wilayah.id                  | Normalisasi nama, tandai `unmatched` untuk tinjauan admin           |
| Layar persetujuan Google berstatus Testing membatasi pengguna             | Publikasikan ke Produksi sebelum membuka pendaftaran                |
| Laptop mati atau tidur                                                    | Job menunggu di antrean; layar menampilkan "runner offline"         |

## 13. Keputusan

**Sudah diputuskan:** React SPA + Hono tanpa SSR; Turso; login Google; mulai dari Workers Free; scraper gosom lewat Docker; runner di laptop menarik job lewat API.

**Masih terbuka:**

1. **Sumber pencarian sosmed** untuk usaha tanpa website (Fase 2 lanjutan).
2. **Strategi cadangan Turso:** frekuensi ekspor dan tempat penyimpanan.
3. **Kapan membuka pendaftaran umum:** setelah layar persetujuan Google berstatus Produksi dan kuota teruji.
4. **Skor `peluang` dan batas tingkatan:** ditentukan setelah ada beberapa ratus data nyata.

## 14. Urutan pengerjaan yang disarankan

1. Inisialisasi proyek dari template Vite + React + Hono (Cloudflare), pnpm monorepo, dan skema Drizzle (migrasi awal dari `0001_init.sql`); koneksi ke Turso.
2. Seed wilayah (`seed-regions.mjs`), lalu uji pencocokan nama kecamatan terhadap `results.csv` contoh.
3. Login Google, sesi, dan alur persetujuan admin. Ukur CPU callback login.
4. API runner (`claim`, `results`, `complete`, `fail`) dan runner di laptop yang menjalankan satu job scrape.
5. Uji satu kabupaten end-to-end: ukur kecepatan, tingkat blokir, ukuran database, dan CPU per request. Hasilnya dipakai menetapkan kuota global.
6. Pengayaan (klasifikasi website, crawl), skor, lalu antarmuka tabel dan filter.
7. Kuota, peta, export, laporan per usaha.

## 15. Personalisasi wilayah dan pantau usaha

Tujuan fitur ini adalah menampilkan data yang relevan untuk setiap pengguna dan menghindari pemuatan seluruh data usaha tanpa kebutuhan.

### Wilayah pantauan

- Pengguna menetapkan kabupaten/kota yang ingin dipantau; maksimal 15 wilayah aktif per pengguna, termasuk wilayah default.
- Saat onboarding, lokasi browser hanya digunakan sebagai saran setelah izin diberikan. Pengguna harus mengonfirmasi wilayah yang disarankan; jika izin tidak diberikan, pengguna dapat memilih kabupaten/kota secara manual.
- Cara mengubah koordinat browser menjadi kode kabupaten/kota (dataset batas wilayah atau layanan geocoding) belum dipilih; jangan menyimpan koordinat mentah.
- Simpan hanya kode wilayah yang dipilih, bukan koordinat atau alamat presisi dari perangkat.
- Satu wilayah dapat ditandai sebagai default untuk menentukan cakupan awal dashboard. Relasi disimpan di `user_monitored_regions`; satu pengguna paling banyak memiliki satu wilayah default.
- Batas maksimum 15 dan validasi bahwa pilihan adalah tingkat kabupaten/kota harus ditegakkan server-side saat fitur API dibuat.
- Daftar, ringkasan, dan pencarian data usaha pengguna dibatasi ke wilayah pantau. Untuk menjelajahi wilayah lain, pengguna menambahkannya ke daftar pantauan selama belum melewati batas.

### Usaha yang dipantau

- Pengguna dapat menyimpan usaha untuk memantau perubahan datanya; hubungan pengguna-usaha disimpan di `user_place_watches`.
- Menambah atau menghapus pantauan tidak mengubah data usaha bersama yang tersimpan di `places`.
- Relasi wilayah dan usaha menjadi dasar untuk personalisasi; keduanya belum mengirim notifikasi.

### Notifikasi — belum ditentukan

Detail perubahan yang memicu notifikasi, kanal pengiriman, preferensi pengguna, dan retensi notifikasi belum diputuskan. Tabel/event notifikasi tidak ditambahkan pada migrasi ini; tentukan kebutuhan tersebut sebelum mengimplementasikan sistem notifikasi.
