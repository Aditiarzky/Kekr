# Panduan Struktur MVC

Dokumen ini menjelaskan pembagian kode UMKM Digital Radar. Polanya adalah **MVC yang disesuaikan untuk API Hono dan SPA React**; ini bukan MVC server-rendered klasik. Backend dan frontend punya lapisan masing-masing, sementara runner dan paket bersama berada di luar alur MVC aplikasi web.

## Gambaran struktur

```text
apps/
├─ app/
│  └─ src/
│     ├─ worker/                 Backend API Hono (Cloudflare Worker)
│     │  ├─ routes/              Pemetaan endpoint dan middleware per fitur
│     │  ├─ controllers/         Adaptasi request/response HTTP
│     │  ├─ services/            Use case dan aturan bisnis
│     │  ├─ models/              Repository/query database dengan Drizzle
│     │  ├─ db/                  Koneksi dan definisi tabel Drizzle
│     │  ├─ app.ts               Merakit middleware dan routes
│     │  ├─ index.ts             Entry point Worker dan Cron
│     │  └─ types.ts             Binding Cloudflare dan tipe context Hono
│     └─ react-app/              Frontend React SPA
│        ├─ app/                 Provider dan komposisi aplikasi
│        ├─ components/          Komponen bersama dan primitives UI
│        │  └─ ui/               Primitives shadcn yang dipakai ulang
│        ├─ hooks/               Hook lintas fitur
│        ├─ features/            Modul berdasarkan domain/fitur
│        │  ├─ auth/             API, context, hooks, dan tipe autentikasi
│        │  └─ dashboard/        API, hooks, komponen, dan tipe dashboard
│        ├─ lib/                 Utilitas dan konfigurasi frontend bersama
│        ├─ pages/               Komponen tingkat route
│        ├─ routes/              Pemetaan URL ke halaman
│        ├─ styles/              Gaya global
│        └─ main.tsx             Bootstrap React
├─ runner/                       Proses Node.js terpisah; bukan bagian MVC web
└─ packages/shared/              Fungsi dan tipe yang dipakai lintas aplikasi
```

## Backend: `apps/app/src/worker`

### `routes/` — pintu masuk endpoint

Mendefinisikan method/path HTTP, validasi input, dan middleware khusus route seperti autentikasi runner. Route meneruskan pekerjaan ke controller, bukan tempat menaruh query SQL atau aturan bisnis panjang.

Contoh:

- `routes/health.routes.ts`: `GET /api/health` dan `GET /api/health/database`.
- `routes/runner.routes.ts`: endpoint heartbeat, claim, extend, complete, dan fail.
- `routes/auth.routes.ts`: endpoint OAuth dan sesi.

### `controllers/` — penghubung HTTP ke aplikasi

Membaca input yang sudah divalidasi, mengambil data request/context, memanggil service, lalu membentuk status dan body respons. Controller idealnya tidak mengetahui detail SQL atau cara kerja penyimpanan.

Contoh:

- `controllers/health.controller.ts`: membentuk hasil health check.
- `controllers/runner.controller.ts`: mengubah input endpoint runner menjadi pemanggilan use case dan respons JSON.

### `services/` — use case dan aturan bisnis

Menangani urutan pekerjaan aplikasi dan kebijakan bisnis. Service dapat memanggil satu atau beberapa repository, memeriksa aturan, lalu mengembalikan hasil atau error yang bermakna. Hindari ketergantungan pada objek HTTP Hono bila logikanya dapat dibuat sebagai fungsi biasa.

Contoh:

- `services/runner.service.ts`: claim job, mengatur lease, menyelesaikan atau menggagalkan job.
- `services/runner-auth.service.ts`: autentikasi token runner.
- `services/health.service.ts`: pemeriksaan koneksi database.
- `services/google-oauth.service.ts` dan `services/session.service.ts`: bagian protokol OAuth dan operasi sesi.

### `models/` — repository dan akses data

Pada repo ini, folder `models/` terutama berisi **repository**: fungsi query Drizzle untuk membaca/mengubah record. Repository menerima koneksi `Database`, menjalankan operasi database, dan mengembalikan hasil data. Jangan menaruh respons HTTP di sini.

Contoh: `models/job.repository.ts` memiliki query claim atomik dan operasi update job. SQL mentah boleh dipakai untuk operasi yang memang memerlukan perilaku spesifik seperti `UPDATE ... RETURNING`.

### `db/` — koneksi dan model skema

- `db/index.ts`: membuat koneksi libSQL dan instance Drizzle.
- `db/schema.ts`: mendefinisikan tabel, kolom, relasi, indeks, serta constraint yang dipakai Drizzle.

Nama `models/` dan `db/schema.ts` punya fungsi berbeda: `schema.ts` adalah definisi struktur tabel; repository di `models/` adalah operasi/query atas tabel tersebut.

### File entry point dan tipe

- `app.ts`: composition root API; memasang middleware umum, menggabungkan route, dan menangani error yang belum ditangani.
- `index.ts`: entry point Cloudflare Worker (`fetch`) dan scheduled Cron.
- `types.ts`: tipe binding seperti secrets/env Cloudflare dan variable context Hono.

Jangan menambahkan aturan bisnis ke `app.ts` atau `index.ts`; keduanya sebaiknya tetap fokus pada wiring/bootstrapping.

## Frontend: `apps/app/src/react-app`

### `features/<feature>/` — kode terkait satu domain

Setiap fitur mengelompokkan komunikasi API, hook, tipe, dan komponen yang hanya dipakai oleh fitur tersebut. Contoh:

- `features/auth/services/auth.api.ts`: login, profil, sesi, dan tipe error API auth.
- `features/auth/context/AuthContext.tsx`: menyediakan data akun terautentikasi ke halaman turunannya.
- `features/auth/hooks/`: hook untuk memuat akun, menyimpan profil, logout, dan state login.
- `features/auth/types/`: tipe pengguna dan status akun.
- `features/dashboard/services/`: request health database dan status runner untuk kebutuhan operasional.
- `features/dashboard/hooks/`: cache/loading/error state TanStack Query.
- `features/dashboard/components/DashboardLayout.tsx`: layout dashboard berbasis komponen shadcn Sidebar, identitas akun, role, dan aksi logout. Sidebar dapat diciutkan di desktop dan menjadi drawer di layar kecil.
- `features/dashboard/components/RunnerStatusPanel.tsx`: panel status runner yang dapat dipasang pada alur permintaan data saat alur tersebut tersedia; saat ini tidak digunakan di halaman ringkasan.
- `features/dashboard/types/`: tipe respons dashboard.

Feature-first menjaga fungsi terkait tetap berdekatan. Folder global seperti store, context, assets, atau utils tidak dibuat sebelum ada kebutuhan nyata. Context yang khusus untuk satu domain tetap berada di `features/<feature>/context/`.

### `pages/` dan `routes/`

- `pages/` berisi komponen tingkat route: `AccountPage.tsx` (form profil), `LoginPage.tsx`, `HomePage.tsx`, dan `UsersPage.tsx`.
- `routes/AppRoutes.tsx` memetakan URL ke page. Route UI bukan pengganti otorisasi backend.
- `AuthProvider` membagikan state akun ke seluruh route terautentikasi, kecuali halaman login.
- `features/auth/components/ProtectedRoute.tsx` menangani status sesi/akun dan pemeriksaan role admin secara reusable; route admin UI tetap harus dilindungi otorisasi backend.
- `/` mengarah ke dashboard di `/dash`, dan halaman admin pengguna tersedia di `/dash/users`. Tambahkan route dashboard lain sebagai child route di bawah `/dash` agar prefix dan guard akses konsisten.

### `app/`, `styles/`, dan bootstrap

- `app/App.tsx` memasang provider global (TanStack Query dan React Router).
- `styles/globals.css` memuat import Tailwind CSS, token warna dashboard light/dark, dan pemetaan token shadcn ke palet Radar. Gaya komponen lama berada di `@layer components`, sehingga utility class Tailwind dapat mengoverride-nya.
- `features/dashboard/theme.ts` membaca preferensi tema tersimpan atau preferensi sistem, menerapkan class `dark`, dan menyinkronkan warna browser; `main.tsx` menerapkannya sebelum React dirender.
- `main.tsx` membuat root React, memasang `StrictMode`, memuat stylesheet global, dan merender `App`.

Untuk standar visual, aturan sharp corners, pembagian komponen, dan checklist implementasi UI, lihat [UI-GUIDE.md](./UI-GUIDE.md).

## Alur request backend

Contoh `POST /api/runner/jobs/claim`:

1. `app.ts` memasang database ke context untuk route runner.
2. `routes/runner.routes.ts` memeriksa header runner dan menerapkan validasi/middleware.
3. Route memanggil `controllers/runner.controller.ts`.
4. Controller memanggil `services/runner.service.ts`.
5. Service menggunakan `models/job.repository.ts` untuk menjalankan query Drizzle.
6. Hasil bergerak kembali ke controller dan dikirim sebagai respons HTTP.

Alur sederhananya:

```text
HTTP request → Route → Controller → Service → Repository/Model → Database
HTTP response ← Route ← Controller ← Service ← Repository/Model ← Database
```

## Alur tampilan frontend

Halaman ringkasan (`pages/HomePage.tsx`) disiapkan untuk metrik usaha, sebaran wilayah, dan kehadiran digital. Sampai sumber data analitik tersedia, bagian tersebut memakai empty state dan tidak menampilkan angka contoh, status database, atau status runner. Navigasi dashboard menggunakan komponen shadcn Sidebar; menu fitur yang belum tersedia tetap dinonaktifkan.

Jika sebuah fitur perlu memeriksa koneksi database:

1. Page/komponen fitur memakai `features/dashboard/hooks/useDatabaseHealth.ts`.
2. Hook mengelola loading, data, error, dan cache query.
3. Hook memanggil `features/dashboard/services/health.api.ts`.
4. API client memanggil endpoint Worker dan menggunakan tipe dari `features/dashboard/types/database-health.ts`.
5. Komponen fitur menampilkan status yang sesuai; pemeriksaan ini tidak ditampilkan di halaman ringkasan.

```text
Page/feature component → Feature hook → Feature API service → Hono API
Page/feature component ← Feature hook ← Feature API service ← Hono API
```

## Batas tanggung jawab dan aturan praktis

- Validasi format input HTTP: `routes/` atau schema validasi yang dipakai route.
- Otorisasi dan kebijakan/use case: `services/` (middleware autentikasi khusus boleh berada di `routes/`).
- Query dan pemetaan record database: `models/` repository.
- Bentuk status/kode/body HTTP: `controllers/`.
- Fetch ke API: `features/<feature>/services/`; state/query UI: `features/<feature>/hooks/`; route-level JSX: `pages/`; UI khusus fitur: `features/<feature>/components/`.
- Tipe yang digunakan lintas frontend/backend dapat diletakkan di `packages/shared/`, selama tidak bergantung pada API browser, Hono, atau koneksi database.
- Jangan membuat abstraksi baru untuk satu baris kode sederhana. Tambahkan file/lapisan ketika ada tanggung jawab yang jelas atau logika perlu diuji/dipakai ulang.
- Jika satu fitur memiliki beberapa komponen, kelompokkan penamaan berdasarkan fitur dan jaga arah dependensi dari route/view menuju lapisan aplikasi, bukan sebaliknya.

## Catatan kondisi kode

Pemisahan ini dipakai pada health check, endpoint runner, dan alur OAuth/sesi. Route auth hanya memasang middleware database dan meneruskan endpoint ke controller; controller menangani cookie dan redirect; service mengorkestrasi OAuth, pembuatan akun dasar, serta sesi; repository memuat query pengguna dan sesi.

Runner (`apps/runner/src`) adalah proses background Node.js dan memiliki alur kerja sendiri. `packages/shared/src` berisi kode murni lintas aplikasi. Keduanya tidak perlu dipaksa mengikuti folder MVC web.
