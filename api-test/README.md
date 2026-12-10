# API tests (httpyac)

Setiap file mengelompokkan request berdasarkan layanan/route:

- `health.http` — liveness API dan koneksi database.
- `auth.http` — login Google, akun aktif, profil, dan logout.
- `catalog.http` — wilayah, kategori aktif, dan status coverage, termasuk pencarian `q` per level.
- `requests.http` — permintaan data tingkat kecamatan dan kabupaten/kota, validasi wilayah, dan alur 401/404/400.
- `places.http` — daftar/detail usaha, keyset pagination, filter website/region match, dan validasi 401/400/404.
- `monitored-regions.http` — daftar, tambah, ubah default, dan hapus wilayah pantauan pengguna.
- `admin.http` — health admin, daftar pengguna, dan review.
- `runner.http` — heartbeat dan lifecycle job runner.
- `runner-status.http` — status runner untuk akun yang sudah disetujui.

## Cara pakai

Tes otomatis route dan autentikasi runner dijalankan dari root repository:

```powershell
pnpm --filter @umkm-radar/app test
```

Tes tersebut memakai mock service/database dan tidak mengubah database Turso. Berkas `.http` di bawah tetap berguna untuk smoke test manual terhadap Worker lokal/remote.

1. Jalankan aplikasi dari root repository:

   ```powershell
   pnpm dev
   ```

2. Buka salah satu file `.http` di VS Code dengan ekstensi httpyac.
3. Default `baseUrl` adalah `http://localhost:5173`. Ubah nilai `@baseUrl` di file terkait bila port development berbeda atau API sudah dideploy.
4. Klik **Send Request** di atas request yang ingin dijalankan, atau gunakan perintah httpyac pada terminal.

Variabel yang perlu diganti:

- Auth: isi `@sessionToken` dengan **nilai cookie mentah saja**, bukan teks `__Host-umkm_session=` dan bukan seluruh header `Cookie:`. Nilai ini adalah token acak dari cookie browser; jangan gunakan `sessions.id` dari database karena database hanya menyimpan hash token. Hindari menyimpan token di file atau Git; setelah uji, hapus kembali nilainya.
- Catalog: isi `@sessionToken` dengan sesi akun approved; endpoint katalog memakai cookie sesi seperti file `runner-status.http`, bukan token runner. Search `q` memakai prefix case-insensitive pada slug/nama (`/api/categories?q=stable`) dan pada `nameNorm` wilayah (`/api/regions?q=jawa&level=1`). Semua request GET, jadi tidak perlu header CSRF; tetap pertahankan `# @no-cookie-jar` agar cookie eksplisit dikirim. Semua request GET, jadi tidak perlu header CSRF; tetap pertahankan `# @no-cookie-jar` agar cookie eksplisit dikirim.
- Requests: isi `@sessionToken` dengan sesi akun approved; jangan pakai token runner. Endpoint mengubah data sehingga perlu `Origin` dan `Sec-Fetch-Site: same-origin`; jangan mengirim `Content-Type` tanpa body. Nilai `@regionCode` dan `@regencyCode` harus berasal dari `/api/regions`, bukan kode acak. Jalankan dua kali request yang sama untuk membuktikan idempoten: job aktif yang kedua seharusnya hanya menambah watcher dan tidak menambah usage log. Untuk uji quota, ubah `quota.data_request.monthly` lewat `PUT /api/admin/settings` dengan akun admin, lalu kembalikan nilainya. `GET /api/requests` hanya menampilkan job scrape yang dibuat oleh user tersebut, dengan status dan coverage, serta memakai `data.next_cursor` untuk halaman berikutnya.
- Places: isi `@sessionToken` dengan sesi akun approved, `@categoryId` dengan kategori aktif, dan `@regionCode` dengan kode kabupaten/kota atau kecamatan yang memiliki coverage serta berada di `user_monitored_regions` akun tersebut. Admin dapat mengakses wilayah tanpa pantauan. Jalankan request daftar pertama, salin `data.next_cursor` ke `@cursor`, lalu jalankan request pagination. `@placeId` menggunakan field `data.items[].id` (ID numerik internal), bukan `place_id` eksternal. Endpoint daftar hanya mengembalikan usaha yang terhubung ke coverage kategori/wilayah yang diminta; daftar user tanpa pantauan mendapat 403, sedangkan detail usaha di luar pantauan mendapat 404.
- Monitored regions: gunakan akun approved. `POST /api/me/regions` hanya menerima region level 2; penambahan pertama menjadi default dan batas maksimum adalah 15. Penghapusan default mempromosikan wilayah tertua yang tersisa. Endpoint tidak menerima `user_id`; identitas selalu berasal dari session.
- Geolocation: browser hanya memberi saran setelah klik dan izin eksplisit; koordinat tidak dikirim/disimpan. Dataset polygon yang dirujuk adalah geoBoundaries Indonesia ADM2 simplified, tahun 2020, CC BY 3.0 IGO. Metadata dan atribusi ada di `apps/app/public/data/geoboundaries-IDN-ADM2.metadata.json`. Pastikan file GeoJSON dipasang pada path yang sama sebelum mengaktifkan saran lokasi.
- Admin: gunakan token sesi akun admin. `@userId` harus menunjuk akun uji yang statusnya sesuai keputusan.
- Runner: isi `@runnerId` dan `@runnerToken` dari runner yang sudah terdaftar. Token harus cocok dengan SHA-256 hash pada kolom `runners.token_hash`.
- Status runner: isi `@sessionToken` dengan nilai cookie sesi mentah milik akun approved. Endpoint ini memakai autentikasi sesi pengguna, bukan token runner.
- Pagination admin: ganti `cursor` dengan `data.next_cursor` dari respons sebelumnya. Field response admin menggunakan `snake_case`, sama seperti endpoint produk lainnya.

Request dengan cookie sesi menonaktifkan cookie jar otomatis httpyac melalui `# @no-cookie-jar`, agar header `Cookie` yang diisi eksplisit benar-benar dikirim. Mutasi berbasis cookie juga mengirim `Origin` dan `Sec-Fetch-Site` agar sesuai dengan pemeriksaan CSRF aplikasi. Request OAuth sebaiknya dimulai dari browser agar cookie transaksi OAuth dan redirect Google bekerja normal; jangan mengarang request callback karena `state`, PKCE verifier, dan cookie harus berasal dari alur tersebut.

## Catatan cakupan dan dampak

- `GET /api/health` tidak mengakses database; `GET /api/health/database` menjalankan `SELECT 1`.
- Request runner yang mengubah state (claim, complete, fail) dan request review admin benar-benar mengubah database. Gunakan hanya database development dan record uji.
- Jika request claim berhasil, simpan `job.id` dari respons untuk request extend/complete/fail yang sesuai.
- `/api/runner/jobs/:id/results` dan `/enrichment` saat ini placeholder dan diharapkan merespons `501`.
- `GET /api/runner-status` menampilkan status runner hanya untuk akun approved dan tidak mengembalikan hash token.
- Jangan menaruh credential di file `.http` sebelum commit. Gunakan nilai lokal sementara dan pulihkan placeholder setelah pengujian.

Untuk cara membuat record runner, menghasilkan token aman, dan memahami kenapa `pnpm runner` belum menjalankan polling, lihat [panduan operasional runner](../docs/RUNNER-OPERATIONS.md).
