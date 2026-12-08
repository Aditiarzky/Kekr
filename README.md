# UMKM Digital Radar

Kerangka monorepo pnpm untuk React SPA + Hono di Cloudflare Workers, Turso/libSQL, paket helper bersama, dan runner Node.js 22.

## Mulai lokal

Panduan setup layanan, database (melalui Turso Web; Turso CLI/WSL hanya alternatif), lokasi file environment, menjalankan lokal, dan deploy tersedia di [docs/SETUP-DEPLOY.md](./docs/SETUP-DEPLOY.md).
Roadmap sprint Scrum dan kriteria penerimaan tersedia di [docs/SPRINT-PLAN.md](./docs/SPRINT-PLAN.md). Panduan tujuan tiap folder MVC ada di [docs/MVC-GUIDE.md](./docs/MVC-GUIDE.md). Request pengujian API httpyac per layanan ada di [api-test/README.md](./api-test/README.md).

Ringkas: pasang Node.js 22+ dan pnpm, jalankan `pnpm install`, siapkan Turso dan `apps/app/.dev.vars`, lalu `pnpm dev`.
Uji API di `http://localhost:5173/api/health` dan koneksi database di `http://localhost:5173/api/health/database`.

## Database dan rahasia

- `apps/app/src/worker/db/schema.ts` memetakan semua 14 tabel; migrasi awal tersimpan di `migrations/generated/`.
- Untuk database kosong, jalankan `pnpm db:migrate`. Untuk perubahan berikutnya, gunakan `pnpm db:generate`, tinjau SQL, lalu `pnpm db:migrate`.
- Database yang sudah dibentuk memakai `0001_init.sql` harus di-baseline sebelum menerima migrasi awal Drizzle. Jangan jalankan migrasi awal pada database tersebut.
- Jangan meng-commit `.dev.vars`, `.env`, atau token.
- Drizzle Kit membaca `apps/app/.env` (template: `apps/app/.env.example`); Worker lokal membaca `apps/app/.dev.vars`.
- Jalankan `pnpm seed:regions` untuk membangun helper bersama lalu menghasilkan `seed/regions.sql`.
- Login Google memakai Authorization Code + PKCE dan callback eksplisit dari `GOOGLE_REDIRECT_URI`; sesi acak disimpan sebagai hash. Secret OAuth hanya dikonfigurasi di Worker, bukan di SPA.

## Runner

Runner belum dapat dijalankan sebagai proses background: `pnpm runner` saat ini berhenti karena adapter scraper dan loop polling belum tersedia. Endpoint Worker dapat diuji dengan heartbeat manual setelah ID/hash token didaftarkan. Lihat [panduan operasional runner](./docs/RUNNER-OPERATIONS.md) untuk registrasi, autentikasi, dan pengujian.

## Kuota permintaan data

`POST /api/requests` menerima satu `region_code` kecamatan atau satu `regency_code` kabupaten/kota. Request kabupaten/kota dikembangkan menjadi satu permintaan per kecamatan anak. Karena itu, satu request kabupaten dapat memerlukan banyak kuota bulanan sekaligus.

Contoh respons ketika kuota bulanan pengguna tidak cukup:

```json
{
  "ok": false,
  "code": "monthly_quota",
  "error": "Kuota bulanan tidak mencukupi: 1/10 digunakan, 15 dibutuhkan."
}
```

Artinya pemakaian bulan ini sudah `1` dari batas `10`, sedangkan operasi yang diminta membutuhkan `15` kuota baru. Request ditolak seluruhnya (all-or-nothing): job dan usage log baru tidak dibuat. `code` stabil untuk logika aplikasi; `error` adalah penjelasan Bahasa Indonesia untuk pengguna. Kode batas lainnya adalah `concurrent_quota` dan `global_daily_limit`.

Batas pengguna biasa dibaca dari `settings`:

- `quota.data_request.monthly` — batas bulanan bawaan per pengguna. Jika `users.quota_requests_monthly` diisi, nilai pengguna itu yang dipakai sebagai pengganti batas bawaan.
- `quota.data_request.concurrent` — jumlah job scrape aktif yang dimiliki atau diikuti pengguna.
- `quota.global.jobs_daily` — jumlah maksimum job scrape baru yang dibuat seluruh sistem dalam sehari.

**Akun admin melewati ketiga pemeriksaan batas tersebut.** Pengecualian ini ditentukan dari role akun yang sudah diautentikasi; tidak perlu menaikkan setting global, sehingga batas akun biasa tidak berubah. Request admin tetap membuat job, watcher, dan usage log seperti biasa. Batas global harian juga dilewati admin, jadi pertimbangkan kapasitas runner sebelum meminta banyak wilayah sekaligus.

Permintaan ulang untuk coverage yang sudah memiliki job aktif mengikuti job tersebut tanpa usage log baru; coverage yang masih fresh tidak membuat job baru. Untuk mencoba endpoint dengan httpyac, lihat [api-test/requests.http](./api-test/requests.http) dan instruksi di [api-test/README.md](./api-test/README.md).

## Struktur

- `apps/app`: UI React, Worker Hono, konfigurasi Wrangler, Drizzle.
- `apps/runner`: klien API dan loop polling Node.
- `packages/shared`: normalisasi wilayah dan klasifikasi website lintas aplikasi.
- `0001_init.sql`, `runner-api.md`, `REQUIREMENT.md`: referensi skema dan requirement.

## Pola struktur aplikasi

Kode aplikasi mengikuti MVC yang disesuaikan untuk API Hono dan SPA React. Penjelasan fungsi folder dan alur request ada di [docs/MVC-GUIDE.md](./docs/MVC-GUIDE.md).
