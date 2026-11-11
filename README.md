# UMKM Digital Radar

Kerangka monorepo pnpm untuk React SPA + Hono di Cloudflare Workers, Turso/libSQL, paket helper bersama, dan runner Node.js 22.

## Mulai lokal

Panduan setup layanan, database (melalui Turso Web; Turso CLI/WSL hanya alternatif), lokasi file environment, menjalankan lokal, dan deploy tersedia di [docs/SETUP-DEPLOY.md](./docs/SETUP-DEPLOY.md).
Roadmap sprint Scrum dan kriteria penerimaan tersedia di [docs/SPRINT-PLAN.md](./docs/SPRINT-PLAN.md).

Ringkas: pasang Node.js 22+ dan pnpm, jalankan `pnpm install`, siapkan Turso dan `apps/app/.dev.vars`, lalu `pnpm dev`.
Uji API di `http://localhost:5173/api/health` dan koneksi database di `http://localhost:5173/api/health/database`.

## Database dan rahasia

- `apps/app/src/worker/db/schema.ts` memetakan semua 14 tabel; migrasi awal tersimpan di `migrations/generated/`.
- Untuk database kosong, jalankan `pnpm db:migrate`. Untuk perubahan berikutnya, gunakan `pnpm db:generate`, tinjau SQL, lalu `pnpm db:migrate`.
- Database yang sudah dibentuk memakai `0001_init.sql` harus di-baseline sebelum menerima migrasi awal Drizzle. Jangan jalankan migrasi awal pada database tersebut.
- Jangan meng-commit `.dev.vars`, `.env`, atau token.
- Drizzle Kit membaca `apps/app/.env` (template: `apps/app/.env.example`); Worker lokal membaca `apps/app/.dev.vars`.
- Jalankan `pnpm seed:regions` untuk membangun helper bersama lalu menghasilkan `seed/regions.sql`.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, dan `ADMIN_EMAIL` telah dicantumkan sebagai konfigurasi awal; alur OAuth dan sesi belum dipasang.

## Runner

Salin `apps/runner/.env.example` ke `apps/runner/.env`, isi URL API, ID, dan token runner (token mentah hanya di laptop; simpan hash SHA-256-nya di tabel `runners`). Jalankan dengan `pnpm runner`.

Klien API runner menyediakan operasi heartbeat, claim, complete, dan fail. Proses runner sengaja belum mulai mengambil job sampai adapter Docker untuk `gosom/google-maps-scraper` tersedia; pengiriman hasil/enrichment dan login Google juga belum diimplementasikan.

## Struktur

- `apps/app`: UI React, Worker Hono, konfigurasi Wrangler, Drizzle.
- `apps/runner`: klien API dan loop polling Node.
- `packages/shared`: normalisasi wilayah dan klasifikasi website lintas aplikasi.
- `0001_init.sql`, `runner-api.md`, `REQUIREMENT.md`: referensi skema dan requirement.

## Pola struktur aplikasi

Kode aplikasi dipisah menurut peran agar mudah dikembangkan:

- Backend Hono: `routes/` menerima request, `controllers/` menangani HTTP, `services/` memuat aturan bisnis, `models/` berisi query repository, dan `db/schema.ts` mendefinisikan tabel Drizzle.
- Frontend React: `api/` memanggil endpoint, `models/` mendefinisikan tipe data, `controllers/` mengelola state/query UI, dan `views/` merender tampilan.

Ini pendekatan MVC yang disesuaikan untuk API Hono dan SPA React, bukan MVC server-rendered klasik.
