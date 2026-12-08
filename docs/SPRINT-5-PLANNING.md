# Planning Sprint 5 — Permintaan Data dan Dasbor MVP

## Tujuan dokumen

Rencana ini merinci Sprint 5 pada [SPRINT-PLAN.md](./SPRINT-PLAN.md). Planning mengasumsikan sprint dua minggu dengan 1–2 developer full-stack; PO dan tim menetapkan kapasitas final saat Sprint Planning.

## Sprint Goal

Pengguna berstatus `approved` dapat memilih wilayah dan kategori, meminta pengumpulan data sesuai kuota, melihat status coverage, lalu menelusuri usaha hasil pengumpulan dengan filter dan paginasi. Alur satu kabupaten/kota uji dapat ditunjukkan dari permintaan sampai data muncul.

## Kondisi awal

- Sprint 4 menyediakan runner lokal, job queue, batch ingest usaha, relasi `coverage_places`, serta state coverage/job. Job development dapat dibuat melalui fixture SQL; belum ada permintaan job melalui API pengguna.
- Tabel `regions`, `categories`, `coverage`, `jobs`, `job_watchers`, `usage_log`, `places`, dan `coverage_places` sudah tersedia. Katalog kategori awal berada di migrasi; data wilayah di-seed terpisah.
- API Worker saat ini memasang route health, auth, admin, runner, dan runner status. Route wilayah, kategori, coverage, request, dan places belum tersedia.
- React sudah memiliki navigasi untuk `/dash/requests`, `/dash/businesses`, dan `/dash/regions`, tetapi route halaman produk tersebut belum dibuat. `HomePage` masih menampilkan state placeholder. Komponen/API status runner sudah tersedia, namun perlu dipasang pada alur produk yang sesuai.
- Kode Sprint 4 sudah memiliki settings kuota/freshness yang dibaca sebagian oleh layanan runner. Sprint 5 perlu memakai definisi yang sama, bukan membuat konfigurasi kedua.
- Sprint 4 menyediakan hasil data untuk uji, tetapi UAT real runner/scraper perlu dilakukan terhadap database development yang aman dan sesuai persetujuan operasional.

Implikasi: Sprint 5 adalah integrasi baru antara API produk, transaksi kuota, dan UI. Tidak perlu membangun ulang runner atau ingest results. Jangan menampilkan metrik rekaan saat endpoint ringkasan belum tersedia.

## Cakupan Sprint

### Termasuk

- API wilayah bertingkat, kategori aktif, status coverage, pembuatan request, daftar usaha, dan detail usaha.
- Validasi approval, freshness, deduplikasi job aktif/watchers, kuota bulanan/per akun, kuota concurrent, dan batas job global.
- Transaksi request yang tidak memotong kuota atau membuat job setengah jadi saat ditolak.
- UI permintaan data, hierarki provinsi/kabupaten/kota/kecamatan, status coverage, daftar usaha, detail usaha, pagination, dan status runner.
- Loading, error, empty, success, serta pesan quota error yang dapat dipahami pengguna.
- UAT satu wilayah uji menggunakan runner Sprint 4 di database development.

### Tidak termasuk

- Pengayaan website/sosial, crawler, skor peluang, kategori skor, dan review unmatched oleh admin; direncanakan untuk Sprint 6 atau backlog lanjutan.
- Export, peta, notifikasi, dashboard analitik agregat, dan pembukaan pendaftaran umum.
- Geolokasi browser, penyimpanan wilayah pantauan/default per pengguna, serta fitur pantau usaha. Tabel `user_monitored_regions` dan `user_place_watches` tidak berarti fiturnya harus ikut dibuat pada Sprint 5.
- Pembuatan atau rotasi token runner melalui UI admin.

## Keputusan scope untuk MVP

1. Pengguna memilih wilayah secara manual; tidak ada koordinat perangkat atau izin geolokasi yang dikumpulkan.
2. Satu request dapat berupa satu kecamatan (`region` level 3) atau seluruh kecamatan di satu kabupaten/kota (level 2). Request kabupaten/kota membentuk cakupan per kategori-kecamatan. Batas kuota dihitung per cakupan baru, bukan satu kali per klik.
3. Request kabupaten/kota bersifat atomik: jika kuota tidak cukup untuk seluruh cakupan baru, tolak seluruh pembuatan job dengan `429`; jangan enqueue sebagian secara diam-diam. Coverage yang sudah `fresh` tidak membutuhkan kuota baru. Job `queued/running` yang sama diikuti sebagai watcher tanpa biaya bulanan baru.
4. Untuk job aktif yang diikuti, pengguna tetap harus berada di bawah batas jumlah job aktif per akun. Jumlah aktif dihitung dari job yang dibuat oleh pengguna atau yang diikuti melalui `job_watchers`, dihitung unik.
5. Untuk coverage `failed`, pengguna boleh meminta ulang. Data yang pernah berhasil tetap dapat dilihat dan timestamp sukses lama tidak dihapus oleh kegagalan baru.
6. Belum ada preferensi wilayah tersimpan. Halaman `/dash/regions` berfungsi sebagai penjelajah cakupan dan pintu ke alur request, bukan daftar wilayah pantauan personal.
7. Listing usaha memerlukan pemilihan wilayah dan menggunakan filter wilayah/kategori sebagai batas query utama. Pencarian teks global tanpa batas wilayah tidak masuk MVP.

PO perlu menerima keputusan ini saat Sprint Planning; perubahan scope dicatat sebelum implementasi terkait dimulai.

## Backlog Sprint

Estimasi awal untuk refinement. Acceptance criteria dan kebijakan kuota server-side tidak boleh dikorbankan demi UI.

| ID    | Prioritas | Story                                                                                                                             | Estimasi |
| ----- | --------- | --------------------------------------------------------------------------------------------------------------------------------- | -------: |
| S5-01 | P0        | Sebagai pengguna approved, saya dapat mengambil wilayah, kategori aktif, dan status coverage untuk menentukan data yang tersedia. |     3 SP |
| S5-02 | P0        | Sebagai pengguna approved, saya dapat meminta satu atau banyak cakupan data dengan kuota serta deduplikasi yang konsisten.        |     8 SP |
| S5-03 | P0        | Sebagai pengguna approved, saya dapat melihat daftar dan detail usaha berdasarkan cakupan dengan pagination.                      |     5 SP |
| S5-04 | P0        | Sebagai pengguna, saya dapat memilih wilayah/kategori, memahami status coverage, dan mengirim permintaan data.                    |     3 SP |
| S5-05 | P0        | Sebagai pengguna, saya dapat menelusuri daftar/detail usaha dan status runner di dashboard.                                       |     5 SP |
| S5-06 | P0        | Sebagai tim, kami dapat membuktikan aturan akses, kuota, pagination, dan alur satu wilayah end-to-end.                            |     3 SP |

Total baseline: **27 SP**. Bila kapasitas kurang, pertahankan S5-01, S5-02, S5-04, dan jalur daftar usaha minimal untuk satu wilayah. Kemampuan request satu kecamatan harus tetap utuh; request seluruh kabupaten dapat dijadikan P1 setelah PO menyetujui pemotongan scope.

### S5-01 — API wilayah, kategori, dan coverage (3 SP)

**Endpoint usulan**

- `GET /api/regions?parent=<code>`: bila tanpa `parent`, kembalikan provinsi; jika parent provinsi kembalikan kabupaten/kota; jika parent kabupaten/kota kembalikan kecamatan. Respons berisi `code`, `name`, `level`, `parent_code`, dan `kind` yang diperlukan UI.
  - `q`: pencarian **prefix** pada `name_norm` (case-insensitive). Bila `parent` disertakan, pencarian hanya pada anak region tersebut; bila `parent` tidak disertakan, `level` wajib `1`, `2`, atau `3`.
  - `level`: dipilih hanya saat `parent` tidak ada; nilai 1, 2, atau 3. Saat `q` diberikan, level wajib diberikan.
- `GET /api/categories?q=<prefix>`: kembalikan kategori aktif dengan `id`, `slug`, `name`, dan metadata minimum untuk request. `q` dicocokkan sebagai prefix pada `slug` atau `name` (case-insensitive). Tanpa `q`, kembalikan semua kategori aktif. Jangan kirim `query_template` internal ke browser.
- `GET /api/coverage?category_id=<id>&region_code=<code>`: menerima wilayah level 2 atau 3. Untuk level 2, kembalikan status per kecamatan; untuk level 3, satu status. Tidak ada pencarian pada endpoint ini.

**Perilaku dan penerimaan**

- Semua respons sukses memakai `{ ok: true, data: ... }`; error validasi, autentikasi, konfigurasi, dan internal memakai `{ ok: false, error: "..." }`.
- Semua endpoint hanya dapat diakses akun approved (admin approved boleh memakai endpoint ini).
- Kode wilayah tidak dikenal, parent salah level, kategori nonaktif, dan parameter invalid menghasilkan respons validasi yang konsisten.
- Coverage diturunkan dari data aktual tanpa membuat record baru saat hanya dibaca:
  - tidak ada record → `none`;
  - job aktif → `queued` atau `running`;
  - job gagal terminal → `failed`;
  - status berhasil dengan `last_fetched_at` dalam masa freshness kategori → `fresh`;
  - status berhasil di luar masa freshness → `stale`.
- Respons coverage menyertakan jumlah hasil serta timestamp fetch terakhir jika ada. Untuk failed dengan hasil sukses lama, UI dapat menjelaskan kegagalan terbaru dan tetap menunjukkan data lama.
- Freshness memakai `categories.freshness_group` dan setting `stale_days.fast`, `stale_days.stable`, atau `stale_days.default`, dengan nilai default dari konfigurasi yang sudah ada.
- Lookup wilayah memanfaatkan `idx_regions_parent`; lookup kategori membatasi `is_active = 1`.

### S5-02 — Use case request dan kuota (8 SP)

**Endpoint usulan**

- `POST /api/requests` menerima salah satu `region_code` level kecamatan atau `regency_code` level kabupaten/kota, dan `category_id` aktif.
- Respons membedakan hasil `fresh`, `queued`, `running`, dan job baru, serta menyertakan status per kecamatan ketika request level kabupaten/kota.
- `429` berisi kode yang stabil (`monthly_quota`, `concurrent_quota`, atau `global_daily_limit`) dan pesan Bahasa Indonesia.

**Urutan use case**

1. Pastikan sesi ada dan status akun `approved`; UI guard tidak menggantikan pemeriksaan ini.
2. Validasi kategori aktif dan level/keterkaitan kode wilayah. Untuk level 2, ambil daftar kecamatan anak dari `regions`.
3. Untuk setiap kategori-kecamatan, baca state coverage/job: fresh dikecualikan dari request baru; queued/running dapat diikuti; none/stale/failed menjadi kandidat job baru.
4. Hitung batas bulanan pengguna: gunakan `users.quota_requests_monthly` bila terisi, selain itu setting `quota.data_request.monthly`. Pemakaian dihitung dari `usage_log` kind `data_request` pada periode bulan berjalan.
5. Hitung batas concurrent dari job unik milik/diikuti pengguna dengan status queued/running dan bandingkan dengan `quota.data_request.concurrent`.
6. Hitung jumlah job scrape baru yang akan dibuat hari ini dan bandingkan dengan `quota.global.jobs_daily`.
   - Akun admin melewati batas bulanan, concurrent, dan global harian; jangan mengubah setting global untuk memberi pengecualian admin, karena batas tersebut tetap berlaku untuk akun user.
7. Bila satu batas terlampaui, tolak seluruh transaksi `429`; jangan membuat job, watcher, coverage baru, atau usage log parsial.
8. Dalam satu transaksi, upsert coverage yang belum ada, bentuk query dari template kategori dan nama wilayah yang berasal dari DB, buat job scrape baru, catat satu `usage_log` untuk setiap cakupan baru, dan hubungkan requester melalui `requested_by`/`job_watchers` sesuai kontrak yang disepakati.
9. Untuk job queued/running yang sudah ada, tambah watcher secara idempotent tanpa biaya bulanan baru. Untuk coverage fresh, jangan buat job atau usage log.
10. Tangani dua request bersamaan dengan unique index `uq_jobs_scrape_active`: saat konflik baca ulang job aktif dan ikutkan requester; jangan membebankan kuota dua kali.

**Acceptance criteria**

- Request anonymous, pending, rejected, dan suspended tidak dapat membuat job; approved dapat.
- Fresh coverage tidak membuat job dan tidak memotong kuota.
- Request identik saat job aktif menambah watcher sekali saja dan tidak memotong kuota bulanan lagi.
- Stale/failed/none menghasilkan job baru jika kuota cukup; request failed yang lama tidak memblokir job baru.
- Batas bulanan, concurrent, dan global harian ditegakkan di backend. Uji nilai tepat pada batas dan satu di atasnya.
- Penolakan kuota tidak meninggalkan write parsial. Transaksi dan penanganan race dibuktikan dengan tes terhadap adapter database yang benar-benar menjalankan transaksi.
- Respons `429` menjelaskan batas yang habis tanpa membocorkan detail internal.
- Nilai query berasal dari template/kategori dan nama region di database, bukan SQL/teks bebas yang dikirim client.

### S5-03 — API daftar dan detail usaha (5 SP)

**Endpoint usulan**

- `GET /api/places?region_code=&category_id=&website_type=&region_match=&cursor=&limit=`: `region_code` wajib pada MVP; kategori dan filter lain opsional.
- `GET /api/places/:id`: detail satu usaha termasuk informasi sumber yang tersedia, timestamp terakhir diambil, coverage terkait, dan field scrape yang aman untuk ditampilkan.

**Perilaku dan penerimaan**

- Semua query memerlukan akun approved dan memakai parameter tervalidasi.
- Listing mengecek relasi `coverage_places` untuk kategori yang dipilih; tidak menampilkan usaha yang tidak terkait dengan coverage/region filter yang diminta.
- Pagination memakai keyset cursor stabil (misalnya ID + sort key), `limit` default kecil dan maksimum 50; gunakan `limit + 1`, jangan jalankan `COUNT(*)` penuh untuk menentukan halaman selanjutnya.
- Urutan hasil harus deterministik dengan tie-breaker unik. Cursor invalid ditolak, bukan diabaikan.
- Filter yang didukung Sprint 5: wilayah wajib, kategori, `website_type`, dan `region_match`. Skor tidak dipakai sebagai filter sebelum Sprint 6.
- Query plan diperiksa terhadap data indeks yang ada (`places.region_code`, `places.regency_code`, `coverage_places` primary key/reverse index). Tambahkan migration/index hanya bila query plan dan volume uji membuktikan perlu.
- Respons tidak mengembalikan `raw_json`, email/requester, token, atau field enrichment internal yang belum menjadi fitur pengguna.
- Detail usaha yang tidak ada menghasilkan `404`; respons hanya memuat data usaha publik yang disetujui untuk ditampilkan, tanpa requester, user watch, token, atau field internal.

### S5-04 — UI request data dan cakupan (3 SP)

**Halaman**

- `/dash/requests`: alur permintaan; pilih provinsi → kabupaten/kota → kecamatan opsional → kategori, lihat status coverage, lalu minta data.
- `/dash/regions`: penjelajah cakupan berdasarkan wilayah (bukan preferensi wilayah pantauan). Dari kabupaten, tampilkan status per kecamatan dan tautan/aksi untuk melihat atau meminta coverage.
- Form region harus mencegah pilihan anak sebelum parent dipilih dan mengosongkan pilihan turunannya saat parent berubah.

**Acceptance criteria**

- Menggunakan API/hook feature-first; page hanya menghubungkan layout dan komponen feature.
- State API terlihat: loading, kosong (tidak ada kategori/wilayah), error/retry, coverage fresh/stale/queued/running/failed, submit pending, sukses, dan quota error.
- Tombol request dinonaktifkan ketika input invalid, coverage fresh, atau mutasi sedang berjalan; queued/running menjelaskan bahwa permintaan sudah ada.
- Pesan kuota memberi langkah yang jelas; jangan mengklaim request berhasil sebelum API mengonfirmasi.
- Tidak memakai geolokasi atau menyimpan wilayah pilihan personal secara permanen pada Sprint 5.
- UI tetap usable di mobile, keyboard, dan tema light/dark; labels dan status dapat dibaca screen reader.

### S5-05 — UI daftar/detail usaha dan status runner (5 SP)

**Halaman dan komponen**

- `/dash/businesses`: daftar usaha dengan pemilihan wilayah/kategori dan filter minimum yang didukung API; pagination/infinite load yang tidak mengirim request ganda.
- `/dash/businesses/:id`: detail usaha, alamat/kecamatan, website/jenis kehadiran yang berasal dari ingest, jumlah/rating ulasan, dan waktu data terakhir diambil. Nilai null ditampilkan sebagai belum tersedia, bukan contoh.
- Pasang kembali komponen status runner yang sudah ada pada Beranda atau alur request yang relevan; gunakan endpoint `/api/runner-status` yang sudah tersedia. Hindari membuat API status kedua.

**Acceptance criteria**

- Navigasi sidebar `/dash/businesses`, `/dash/requests`, `/dash/regions` mengarah ke halaman nyata; protected route tetap mensyaratkan approved account.
- Daftar dan detail memiliki loading, error/retry, empty/filter-empty, serta status hasil.
- Penggantian wilayah/kategori mengosongkan cursor lama dan mengganti query key/cache yang benar.
- Card/list item mengarah ke detail, tombol kembali mempertahankan filter dasar bila memungkinkan.
- Label sumber dan timestamp memberi konteks bahwa data dihimpun dari informasi publik. Tidak ada peta, skor, atau kanal enrichment yang belum tersedia.
- Status runner membedakan online/offline/tidak terdaftar/error/loading dan menunjukkan heartbeat terakhir; jangan menampilkan token atau hash.

### S5-06 — Integrasi, regresi, dan UAT (3 SP)

**Skenario wajib**

- Auth: approved success; unauthenticated/pending/non-approved ditolak untuk setiap endpoint produk.
- Request: fresh no-charge, active watcher no-charge, new job and usage, setiap quota `429`, daily global limit, repeated/concurrent request, request level kabupaten/kota atomik, serta retry coverage failed.
- Coverage: none/fresh/stale/queued/running/failed, beda freshness group, dan batas timestamp tepat sebelum/pada/sesudah stale threshold.
- Places: filter region/category/website type/region match, cursor pages tanpa duplikat/hilang pada tie, invalid cursor, empty result, detail 404, serta akses region yang diminta.
- E2E development: pilih satu kabupaten/kota uji dan satu kategori, request coverage, runner Sprint 4 mengambil job, results masuk, status berubah, lalu usaha tampil pada daftar/detail.
- Kuota awal/setting harus dapat dipulihkan sesudah UAT; jalankan pada database development saja.

**Acceptance criteria**

- Test route/service/repository mencakup race/atomicity request dan pagination query.
- `pnpm typecheck`, `pnpm test`, dan `pnpm build` lulus.
- UAT menunjukkan data baru dalam target awal kurang dari 15 menit sejak job diambil, atau durasi dan alasan penyimpangan diukur serta dicatat.
- Tidak ada data usaha contoh yang tampil seperti data riil.
- PO menerima alur satu wilayah uji dan daftar limitasi MVP.

## Rancangan urutan dua minggu

| Hari | Fokus                                                                                                | Hasil review                                    |
| ---- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 1    | Planning; putuskan scope kabupaten/kota, definisi quota, status coverage, filter daftar, wilayah uji | Kontrak dan Definition of Ready disetujui       |
| 2–3  | S5-01: region/category/coverage API dan state mapping                                                | Uji lookup dan freshness per kategori           |
| 3–5  | S5-02: transaksi request, usage/quota, dedup/watcher, error 429                                      | Jalur request baru, fresh, active, quota tested |
| 5–6  | S5-03: list/detail query, cursor, authorization, query plan                                          | Pagination/filter/API contract stabil           |
| 6–7  | S5-04: request/coverage UI dan route wilayah                                                         | Flow pilih wilayah hingga request berjalan      |
| 7–8  | S5-05: list/detail usaha, runner status, loading/error/empty                                         | Data hasil ingest dapat ditelusuri              |
| 9    | S5-06: integration, concurrency, regresi, typecheck/build                                            | Gate teknis lulus atau bug terprioritaskan      |
| 10   | UAT database development, demo, docs, Sprint Review/retro                                            | PO menerima atau backlog carry-over diputuskan  |

Pembagian hari adalah panduan dependensi, bukan komitmen harian Scrum. Mulai UI memakai kontrak sementara hanya setelah bentuk API disepakati di hari pertama; hindari implementasi paralel pada kontrak request yang berubah-ubah.

## Definition of Ready

- [ ] PO menyetujui apakah request kabupaten/kota membuat satu job per kecamatan dan menerima perilaku all-or-nothing saat quota tidak cukup.
- [ ] Periode quota bulanan dan batas harian memakai zona waktu yang disepakati (rekomendasi: UTC konsisten dengan timestamp server); tanggal rollover tercatat.
- [ ] Aturan hitung quota dan job concurrent untuk requester vs watcher disetujui.
- [ ] PO menyetujui format query template kategori dan informasi sumber/privasi yang akan dilihat pengguna.
- [ ] Satu database development, kategori aktif, region seed yang valid, dan runner Sprint 4 tersedia untuk UAT.
- [ ] Kontrak API request, coverage, list/detail, cursor, dan kode error dipublikasikan sebelum frontend/backend paralel.
- [ ] Kapasitas tim disepakati; jika 27 SP terlalu tinggi, scope pemotongan dipilih lebih awal.

## Risiko dan mitigasi

| Risiko                                                          | Mitigasi                                                                                                                                        |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Dua request bersamaan melewati quota atau membuat job duplikat  | Hitung/insert dalam transaksi, unique active-job index, tangani konflik dengan baca ulang dan tambah watcher secara idempotent.                 |
| Request kabupaten/kota membuat job lebih banyak dari sisa quota | Hitung semua cakupan baru sebelum write; all-or-nothing dan `429` dengan jumlah kebutuhan/sisa yang aman ditampilkan.                           |
| Freshness salah akibat zona waktu atau kategori                 | Timestamp epoch server, period UTC, `freshness_group` category, dan tes pada batas waktu.                                                       |
| Listing menjadi full scan atau membuat banyak subrequest Turso  | Wilayah wajib, query berindeks, cursor, `limit+1`, ukur query plan dan Worker subrequest.                                                       |
| Satu usaha masuk lebih dari satu coverage/kategori              | Query menggunakan relasi dan deduplikasi usaha pada halaman, tetap mempertahankan metadata cakupan.                                             |
| Hasil wilayah tidak cocok                                       | Filter `region_match`, tampilkan status unmatched/review; tidak membuat kecocokan otomatis selain algoritma Sprint 4.                           |
| Runner offline menyebabkan request seolah macet                 | Status runner tampil jelas; job tetap queued dan UI menyediakan status/refresh, bukan mengklaim segera selesai.                                 |
| Data scrape sumber nyata belum disetujui/tersedia               | UAT gunakan sumber dan batas yang sudah disetujui; jangan mengubah scope menjadi scraping nyata tanpa PO.                                       |
| Scope sprint terlalu lebar                                      | Prioritaskan satu kabupaten dan request kecamatan; fanout kabupaten, filter tambahan, dan dashboard agregat dapat dipindah sesuai keputusan PO. |

## Definition of Done Sprint 5

- Pengguna approved dapat menyelesaikan pemilihan wilayah/kategori, membuat request, dan melihat state coverage yang benar.
- Persetujuan, freshness, watcher, quota bulanan/concurrent/global, serta transaksi enforced di Worker.
- API list/detail hanya mengembalikan usaha yang sesuai cakupan/filter dan memakai cursor stabil tanpa full count.
- Hasil job runner development muncul pada daftar/detail usaha dan tidak menampilkan nilai contoh sebagai data nyata.
- Status runner yang sudah tersedia dipakai ulang dan memiliki state loading/error/empty.
- UI Bahasa Indonesia responsif, aksesibel, dan mengikuti UI guide.
- Tes relevan, typecheck, build, dan UAT satu kabupaten/kota lulus; penyimpangan SLA dicatat.
- Migration/index baru ditinjau dan diuji di development bila diperlukan; dokumentasi endpoint dan operasi diperbarui.
- PO menerima acceptance criteria pada Sprint Review; carry-over dicatat dengan pemilik dan prioritas.
