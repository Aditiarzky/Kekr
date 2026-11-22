# API tests (httpyac)

Setiap file mengelompokkan request berdasarkan layanan/route:

- `health.http` — liveness API dan koneksi database.
- `auth.http` — login Google, akun aktif, profil, dan logout.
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
- Admin: gunakan token sesi akun admin. `@userId` harus menunjuk akun uji yang statusnya sesuai keputusan.
- Runner: isi `@runnerId` dan `@runnerToken` dari runner yang sudah terdaftar. Token harus cocok dengan SHA-256 hash pada kolom `runners.token_hash`.
- Status runner: isi `@sessionToken` dengan nilai cookie sesi mentah milik akun approved. Endpoint ini memakai autentikasi sesi pengguna, bukan token runner.
- Pagination admin: ganti `cursor` dengan `data.nextCursor` dari respons sebelumnya.

Request dengan cookie sesi menonaktifkan cookie jar otomatis httpyac melalui `# @no-cookie-jar`, agar header `Cookie` yang diisi eksplisit benar-benar dikirim. Mutasi berbasis cookie juga mengirim `Origin` dan `Sec-Fetch-Site` agar sesuai dengan pemeriksaan CSRF aplikasi. Request OAuth sebaiknya dimulai dari browser agar cookie transaksi OAuth dan redirect Google bekerja normal; jangan mengarang request callback karena `state`, PKCE verifier, dan cookie harus berasal dari alur tersebut.

## Catatan cakupan dan dampak

- `GET /api/health` tidak mengakses database; `GET /api/health/database` menjalankan `SELECT 1`.
- Request runner yang mengubah state (claim, complete, fail) dan request review admin benar-benar mengubah database. Gunakan hanya database development dan record uji.
- Jika request claim berhasil, simpan `job.id` dari respons untuk request extend/complete/fail yang sesuai.
- `/api/runner/jobs/:id/results` dan `/enrichment` saat ini placeholder dan diharapkan merespons `501`.
- `GET /api/runner-status` menampilkan status runner hanya untuk akun approved dan tidak mengembalikan hash token.
- Jangan menaruh credential di file `.http` sebelum commit. Gunakan nilai lokal sementara dan pulihkan placeholder setelah pengujian.

Untuk cara membuat record runner, menghasilkan token aman, dan memahami kenapa `pnpm runner` belum menjalankan polling, lihat [panduan operasional runner](../docs/RUNNER-OPERATIONS.md).
