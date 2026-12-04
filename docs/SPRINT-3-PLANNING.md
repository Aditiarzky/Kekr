# Sprint 3 — Detail Sprint Planning

## Konteks

Rencana ini merinci Sprint 3 pada [SPRINT-PLAN.md](./SPRINT-PLAN.md). Fokusnya adalah panel admin dan kontrol akses, bukan fitur permintaan data atau scraping end-to-end.

**Durasi rencana:** 2 minggu kerja.  
**Sprint Goal:** *Admin dapat meninjau akun, mengubah pengaturan operasional, dan memantau runner; seluruh operasi admin dilindungi otorisasi server.*

Sebelum Sprint Planning, tim perlu mengonfirmasi kapasitas aktual. Estimasi di bawah dalam story points relatif, bukan janji jumlah pekerjaan harian. Jika tim kecil hanya memiliki satu developer, ambil prioritas P1 lebih dahulu dan pindahkan item P2 ke sprint berikutnya bila kapasitas tidak cukup.

## Kondisi awal dan dependensi

Sudah tersedia:

- OAuth Google, sesi cookie, pembuatan user, serta middleware `requireSession` dan `requireApprovedAccount`.
- Kolom user untuk `role`, `status`, `reviewed_by`, `reviewed_at`, dan `review_note`.
- Tabel `settings` dengan nilai awal untuk kuota, freshness, lease, dan batas offline runner.
- Tabel `runners` dengan `last_seen_at`.
- React SPA, pola route/controller/service/repository di backend, dan API client/controller/view di frontend.

Belum tersedia:

- Guard `requireAdmin` yang dipakai semua endpoint admin.
- Endpoint dan UI daftar/review user, baca/simpan settings, dan status runner.
- Rate limit login/API yang benar-benar aktif.
- UI admin dan audit history terpisah; untuk sprint ini gunakan kolom review user yang sudah ada, kecuali PO meminta audit trail penuh.

**Dependensi wajib / Definition of Ready:**

1. Migrasi Sprint 1 sudah diterapkan ke database development bersama tim.
2. Akun `ADMIN_EMAIL` dapat login dan memiliki `role=admin`, `status=approved`.
3. Ada akun uji dengan status `pending`, `approved`, `rejected`, dan `suspended`.
4. URL callback dan cookie sesi telah diuji pada environment development.
5. PO menyepakati batas nilai settings dan apakah admin boleh meninjau akun admin lain.

Jika salah satu dependensi belum siap, Sprint Planning perlu memasukkan penyelesaian blocker atau memperkecil scope.

## Sprint Backlog

| ID | Prioritas | Story | Estimasi |
|---|---|---|---:|
| S3-01 | P1 | Sebagai sistem, saya hanya mengizinkan admin mengakses route admin setelah sesi diverifikasi. | 3 SP |
| S3-02 | P1 | Sebagai admin, saya dapat melihat dan memfilter akun yang perlu ditinjau. | 3 SP |
| S3-03 | P1 | Sebagai admin, saya dapat menyetujui, menolak, atau menangguhkan akun dengan catatan. | 5 SP |
| S3-04 | P1 | Sebagai admin, saya dapat membaca dan mengubah pengaturan operasional yang diizinkan. | 5 SP |
| S3-05 | P1 | Sebagai admin, saya dapat melihat apakah runner online atau offline. | 3 SP |
| S3-06 | P1 | Sebagai admin, saya dapat menjalankan review user dan mengelola settings melalui UI. | 5 SP |
| S3-07 | P2 | Sebagai operator, saya dapat membatasi percobaan login OAuth untuk mengurangi penyalahgunaan. | 5 SP |
| S3-08 | P1 | Sebagai tim, kami dapat membuktikan akses dan perubahan admin benar melalui tes/UAT. | 3 SP |
|  |  | **Total baseline** | **32 SP** |

Estimasi total adalah titik awal diskusi. Jangan menaikkan scope sprint hanya agar seluruh tabel selesai; komitmen ditetapkan berdasarkan kapasitas aktual dan hasil refinement.

## Rincian story dan acceptance criteria

### S3-01 — Guard admin server-side (3 SP)

**Pekerjaan**

- Tambahkan `requireAdmin` setelah sesi terautentikasi; periksa `role === 'admin'` di server.
- Terapkan pada seluruh route `/api/admin/*`, bukan hanya menyembunyikan navigasi/tombol di UI.
- Pastikan sesi kedaluwarsa/tidak ada menghasilkan `401`, user non-admin menghasilkan `403`, dan admin dapat lanjut.
- Pastikan mutasi memakai perlindungan CSRF sesuai kebijakan auth aplikasi.

**Acceptance criteria**

- Request tanpa sesi tidak dapat mencapai handler admin.
- User biasa dengan sesi valid memperoleh `403` dari setiap endpoint admin.
- Pengguna tidak dapat memperoleh akses admin hanya dengan mengubah request atau data profil.
- Pengujian mencakup admin, non-admin, dan tanpa sesi.

### S3-02 — Daftar dan filter user (3 SP)

**Kontrak API usulan**

- `GET /api/admin/users?status=pending&limit=20&cursor=...`
- Filter status opsional; paginasi memiliki batas maksimum dan urutan deterministik.
- Kembalikan hanya field yang diperlukan: id, email, nama, tujuan penggunaan, status, role, tanggal dibuat, dan informasi review.

**Acceptance criteria**

- Input query divalidasi; status tak dikenal, limit invalid, atau cursor invalid menghasilkan error validasi yang konsisten.
- Daftar tidak mengembalikan `google_sub`, token sesi, atau rahasia lain.
- Paginasi tidak menduplikasi atau melewatkan hasil ketika urutan stabil.
- Empty state dan loading/error state tersedia di UI admin.

### S3-03 — Review akun (5 SP)

**Kontrak API usulan**

- `POST /api/admin/users/:id/review`
- Body: `{ "decision": "approved" | "rejected" | "suspended", "note": "..." }`
- Simpan `status`, `reviewed_by`, `reviewed_at`, dan `review_note`.

**Acceptance criteria**

- Hanya admin dapat menjalankan aksi.
- ID user, keputusan, dan panjang catatan divalidasi.
- Perubahan status dan metadata review tersimpan konsisten dan tampil pada daftar/detail berikutnya.
- User tidak bisa mengubah role dirinya sendiri lewat endpoint review.
- Keputusan menampilkan konfirmasi dan hasil yang dapat dipahami admin.
- Operasi gagal tidak memberi respons sukses palsu.

**Keputusan PO sebelum implementasi**

- Apakah admin boleh mengubah status admin lain?
- Cegah admin menangguhkan/menurunkan hak akun admin terakhir yang aktif; perilaku ini harus eksplisit dan diuji.
- Apakah alasan review wajib untuk `rejected` dan `suspended`?

### S3-04 — Pengaturan admin (5 SP)

**Kontrak API usulan**

- `GET /api/admin/settings`
- `PUT /api/admin/settings` menerima hanya key yang boleh diubah; key yang tidak dikenal ditolak.
- Key awal: `quota.data_request.monthly`, `quota.data_request.concurrent`, `quota.global.jobs_daily`, `quota.export.monthly_rows`, `stale_days.fast`, `stale_days.stable`, `stale_days.default`, `runner.offline_after_seconds`, `job.lease_seconds`.

**Acceptance criteria**

- Semua endpoint dibatasi `requireAdmin`.
- Nilai dikonversi dan divalidasi sebagai bilangan bulat pada rentang yang disepakati PO; nilai negatif, overflow, teks bebas, dan key tidak dikenal ditolak.
- Perubahan di-upsert ke tabel `settings` bersama timestamp pembaruan.
- Nilai baru dibaca oleh service yang relevan pada request berikutnya; tidak perlu deploy ulang.
- Update batch bersifat atomik atau seluruh kegagalan dilaporkan dengan jelas.
- Default dan deskripsi tetap dapat ditampilkan walau satu key belum ada, tanpa menulis nilai default diam-diam ke database.

### S3-05 — Status runner (3 SP)

**Status implementasi: selesai.**

`GET /api/runner-status` tersedia untuk pengguna yang sudah disetujui, termasuk admin. Status dihitung dari `runners.last_seen_at` dan `runner.offline_after_seconds`; tidak ada kolom online/offline tersimpan yang perlu disinkronkan. Halaman utama menampilkan status, versi, waktu heartbeat, serta state loading/error/runner belum terdaftar. Tes mencakup ambang sebelum, tepat pada, dan sesudah timeout serta otorisasi endpoint.

**Acceptance criteria**

- Belum ada heartbeat menghasilkan `offline`.
- Heartbeat dalam ambang menghasilkan `online`; heartbeat lebih lama menghasilkan `offline`.
- Ambang dibaca dari settings dan perbandingan waktu diuji pada batas tepat sebelum/pada/sesudah timeout.
- Respons tidak memuat `token_hash`.
- UI menunjukkan status dan waktu heartbeat terakhir atau keterangan belum ada heartbeat.

### S3-06 — UI admin (5 SP)

**Rute UI usulan**

- `/admin/users`: daftar, filter status, detail tujuan penggunaan, aksi review dan catatan.
- `/admin/settings`: form pengaturan dengan label Bahasa Indonesia, nilai awal, validasi inline, tombol simpan, dan konfirmasi perubahan.
- Navigasi/admin route hanya ditampilkan untuk admin, tetapi perlindungan utamanya tetap guard backend.
- Status runner dapat berada pada dashboard admin atau komponen status bersama.

**Acceptance criteria**

- Role non-admin diarahkan ke halaman yang sesuai dan tetap tidak dapat mengakses operasi admin lewat API.
- Semua halaman memiliki loading, empty, error, dan success feedback.
- Nilai form tidak dianggap tersimpan sebelum server mengonfirmasi.
- Aksi review berbahaya memerlukan konfirmasi; UI tidak mengandalkan nilai status yang belum diperbarui.
- Interaksi keyboard dasar dan label form dapat digunakan.

### S3-07 — Rate limit (5 SP, P2)

**Status implementasi: selesai** sesuai scope yang disetujui.

**Keputusan spike:** gunakan Cloudflare Workers Rate Limiting binding. Untuk `/api/auth/google` dan `/api/auth/google/callback`, batasi masing-masing 10 request per 60 detik per IP. Tidak ada endpoint tambahan yang dibatasi pada scope ini.

Binding memakai jendela approximate dan counter terpisah per lokasi Cloudflare; request dapat melampaui angka konfigurasi karena counter disinkronkan secara eventual. IP yang dipakai bersama (misalnya jaringan kantor atau carrier NAT) juga berbagi budget. Ini kontrol pengurangan penyalahgunaan, bukan batas keamanan global yang ketat. Batas global yang ketat memerlukan Durable Object atau penyimpanan bersama dan belum termasuk scope yang disetujui. `Retry-After: 60` dipakai karena binding tidak menyediakan waktu reset yang tepat.

**Pekerjaan**

- Terapkan binding `OAUTH_RATE_LIMITER` di `apps/app/wrangler.jsonc`; `namespace_id` harus unik di akun Cloudflare yang digunakan.
- Gunakan `CF-Connecting-IP` sebagai key bersama prefix route terpisah untuk login start dan callback. Jangan memakai email, OAuth code/state, atau token sesi sebagai key.
- Gagal membaca binding/IP atau gagal memanggil layanan rate limit harus menolak login dengan `503`, bukan melewati limiter.
- Saat batas tercapai, kembalikan `429` dengan `Retry-After` dan tanpa mencatat IP, secret, atau credential ke log.

**Acceptance criteria**

- Konfigurasi menetapkan 10 request per 60 detik untuk setiap route OAuth per IP; jendela serta keterbatasan approximate didokumentasikan dan dapat diuji.
- Binding mengizinkan request normal dan menolak request yang dianggap melewati batas; request dapat diterima kembali setelah jendela berakhir.
- Kegagalan layanan rate limit tidak mengubah autentikasi menjadi terbuka tanpa batas.
- Tidak ada email/token OAuth atau token sesi mentah pada log/counter key.

**Catatan scope:** endpoint perubahan profil, logout, dan mutasi admin tidak masuk dalam scope limiter ini. Counter Cloudflare tidak konsisten secara global; jangan mengandalkannya untuk kebijakan yang mensyaratkan batas ketat lintas lokasi.

### S3-08 — Integration test, regression, dan UAT (3 SP)

**Status:** integration test dan regression otomatis selesai; UAT PO manual masih menunggu persetujuan.

Tes di `apps/app/src/worker/routes/admin.integration.test.ts` menjalankan route admin dan status runner dengan database SQLite in-memory. Cakupannya meliputi `401`, `403`, respons admin `200`, validasi payload, perlindungan mutasi dari non-admin, penyimpanan keputusan review, perubahan status runner dari setting, dan pembacaan ulang kuota. Perintah root `pnpm typecheck`, `pnpm test`, dan `pnpm build` lulus.

**Acceptance criteria**

- Test route admin dengan kasus `401`, `403`, `200`, validasi input, perubahan status, dan settings.
- Test perubahan settings memengaruhi perhitungan status runner dan pembacaan kuota berikutnya.
- `pnpm typecheck`, `pnpm test`, dan `pnpm build` lulus.
- UAT PO mencakup review akun pending dan perubahan satu setting pada environment development.
- Tidak ada blocker terbuka yang dapat memberi akses admin ke user non-admin.

**Checklist UAT PO (environment development saja)**

1. Pastikan aplikasi menunjuk ke database development, bukan production.
2. Gunakan akun pending disposable yang memang boleh diubah; review akun itu dari `/dash/users` dan pastikan status serta catatan review tersimpan. Jangan gunakan akun pengguna nyata karena statusnya tidak dapat dikembalikan ke pending melalui UI.
3. Catat nilai awal `quota.data_request.monthly` di `/dash/settings`, ubah sementara ke nilai lain yang valid, simpan, muat ulang, lalu pastikan nilai baru terbaca.
4. Pulihkan nilai setting awal dan minta PO mengonfirmasi hasil UAT.

## Urutan kerja dan dependensi

```text
S3-01 guard admin
  ├─ S3-02 daftar user ─ S3-03 review user ─┐
  ├─ S3-04 settings ────────────────────────┼─ S3-06 UI ─ S3-08 UAT
  └─ S3-05 status runner ───────────────────┘
S3-07 rate limit: spike, keputusan platform/PO, dan implementasi selesai sesuai scope yang disetujui
```

Rekomendasi pembagian dua minggu:

- **Hari 1:** review Definition of Ready, sepakati kontrak API, rentang settings, dan aturan admin-ke-admin.
- **Hari 2–4:** guard admin, repository/service, endpoint daftar/review/settings.
- **Hari 4–6:** endpoint runner status dan test backend; mulai integrasi UI setelah kontrak endpoint stabil.
- **Hari 6–8:** halaman admin, validasi form, status/loading/error state.
- **Hari 8:** spike dan keputusan rate limit; implementasi bila mekanisme sudah tersedia dan kapasitas cukup.
- **Hari 9:** integration/regression test, perbaikan bug, cek log dan respons error.
- **Hari 10:** UAT/Sprint Review, dokumentasi operasi, Retrospective.

Pembagian hari hanya panduan sequencing; Scrum tidak mewajibkan item selesai pada hari tertentu.

## Risiko dan mitigasi

| Risiko | Mitigasi |
|---|---|
| `requireAdmin` terlupa pada salah satu route | Kelompokkan route di bawah admin router dengan middleware grup; test seluruh prefix admin. |
| Admin mengunci dirinya/akun admin terakhir | Tetapkan aturan PO dan validasi service-side sebelum menyimpan review. |
| Settings yang salah menonaktifkan layanan atau membuat beban melonjak | Rentang nilai, validasi server, konfirmasi UI, dan simpan perubahan secara atomik. |
| Status runner online tampil tidak akurat karena jam berbeda | Gunakan waktu server saat evaluasi, satuan epoch yang konsisten, dan test ambang batas. |
| Rate limiter tidak tersedia pada Workers Free/konfigurasi lokal | Lakukan spike lebih awal; gunakan test adapter lokal dan dokumentasikan perbedaan produksi. |
| Perubahan settings mengubah kuota tanpa audit memadai | Simpan actor/time bila memungkinkan; minimal pakai `updated_at` dan log aksi admin tanpa data rahasia. |

## Definition of Done Sprint 3

- Semua acceptance criteria item yang masuk Sprint Goal terpenuhi.
- Otorisasi admin diterapkan dan diuji di server; UI bukan satu-satunya kontrol akses.
- Query memakai indeks/paginasi yang sesuai dan tidak mengembalikan data sensitif.
- Type-check, tes terkait, dan production build lulus.
- Migrasi (bila ada) ditinjau dan diuji pada database development.
- Error, validasi, serta hasil aksi ditampilkan jelas; tidak ada fallback sukses diam-diam.
- Dokumentasi endpoint dan konfigurasi yang berubah diperbarui.
- PO menerima Sprint Goal pada Sprint Review; sisa pekerjaan dikembalikan ke Product Backlog.
