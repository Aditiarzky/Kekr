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

Salin `apps/runner/.env.example` ke `apps/runner/.env`, isi URL API, ID, dan token runner (token mentah hanya di laptop; simpan hash SHA-256-nya di tabel `runners`). Jalankan dengan `pnpm runner`.

Klien API runner menyediakan operasi heartbeat, claim, complete, dan fail. Proses runner sengaja belum mulai mengambil job sampai adapter Docker untuk `gosom/google-maps-scraper` tersedia; pengiriman hasil/enrichment dan UI persetujuan akun belum diimplementasikan.

## Struktur

- `apps/app`: UI React, Worker Hono, konfigurasi Wrangler, Drizzle.
- `apps/runner`: klien API dan loop polling Node.
- `packages/shared`: normalisasi wilayah dan klasifikasi website lintas aplikasi.
- `0001_init.sql`, `runner-api.md`, `REQUIREMENT.md`: referensi skema dan requirement.

## Pola struktur aplikasi

Kode aplikasi mengikuti MVC yang disesuaikan untuk API Hono dan SPA React. Penjelasan fungsi folder dan alur request ada di [docs/MVC-GUIDE.md](./docs/MVC-GUIDE.md).
