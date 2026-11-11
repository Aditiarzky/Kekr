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
│        ├─ api/                 Klien HTTP untuk backend
│        ├─ models/              Tipe dan bentuk data frontend
│        ├─ controllers/         Hook untuk state, query, dan aksi UI
│        ├─ views/               Halaman dan komponen tampilan
│        ├─ main.tsx             Bootstrap React, router, provider
│        └─ styles.css           Gaya global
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

### `api/` — komunikasi HTTP

Berisi fungsi `fetch`/klien API yang mengetahui URL endpoint, format request/response, dan penanganan respons HTTP. Tidak memuat markup UI. Contoh: `api/health.api.ts`.

### `models/` — bentuk data frontend

Berisi tipe/interface dan transformasi data sederhana yang digunakan UI. Bukan tempat menyimpan state React global atau markup. Contoh: `models/database-health.ts`.

### `controllers/` — state dan koordinasi UI

Di SPA ini, controller biasanya berupa custom hook React. Ia menghubungkan fungsi pada `api/` dengan state/cache seperti TanStack Query, serta menyediakan data dan aksi bagi view. Tidak mengandung HTML/JSX halaman yang besar. Contoh: `controllers/useDatabaseHealth.ts`.

### `views/` — tampilan

Berisi halaman dan komponen React yang merender data dan meneruskan interaksi pengguna ke controller/hook. View sebaiknya tidak mengulang detail URL API atau query database. Contoh: `views/HomePage.tsx` dan `views/LoginPage.tsx`.

### Bootstrap dan gaya

- `main.tsx`: membuat root React, memasang router/provider global, dan mendaftarkan halaman.
- `styles.css`: gaya global; gaya komponen spesifik dapat dipindah ke file/component styling bila jumlah UI bertambah.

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

Contoh indikator koneksi database di halaman utama:

1. `views/HomePage.tsx` memakai `controllers/useDatabaseHealth.ts`.
2. Hook controller mengelola loading, data, error, dan cache query.
3. Hook memanggil `api/health.api.ts`.
4. API client memanggil endpoint Worker dan mengembalikan tipe dari `models/database-health.ts`.
5. View menampilkan status yang sesuai.

```text
View → Controller hook → API client → Hono API
View ← Controller hook ← API client ← Hono API
```

## Batas tanggung jawab dan aturan praktis

- Validasi format input HTTP: `routes/` atau schema validasi yang dipakai route.
- Otorisasi dan kebijakan/use case: `services/` (middleware autentikasi khusus boleh berada di `routes/`).
- Query dan pemetaan record database: `models/` repository.
- Bentuk status/kode/body HTTP: `controllers/`.
- Fetch ke API: frontend `api/`; state/query UI: `controllers/`; JSX: `views/`.
- Tipe yang digunakan lintas frontend/backend dapat diletakkan di `packages/shared/`, selama tidak bergantung pada API browser, Hono, atau koneksi database.
- Jangan membuat abstraksi baru untuk satu baris kode sederhana. Tambahkan file/lapisan ketika ada tanggung jawab yang jelas atau logika perlu diuji/dipakai ulang.
- Jika satu fitur memiliki beberapa komponen, kelompokkan penamaan berdasarkan fitur dan jaga arah dependensi dari route/view menuju lapisan aplikasi, bukan sebaliknya.

## Catatan kondisi kode

Pemisahan ini adalah pola target dan sudah dipakai pada health check serta sebagian endpoint runner. Beberapa kode autentikasi yang sudah ada masih menggabungkan operasi route, query, dan alur callback dalam `routes/auth.routes.ts`; saat mengembangkan fitur auth berikutnya, pecah secara bertahap ke controller/service/repository tanpa mengubah perilaku login. Hindari refactor besar yang tidak diperlukan untuk fitur tersebut.

Runner (`apps/runner/src`) adalah proses background Node.js dan memiliki alur kerja sendiri. `packages/shared/src` berisi kode murni lintas aplikasi. Keduanya tidak perlu dipaksa mengikuti folder MVC web.
