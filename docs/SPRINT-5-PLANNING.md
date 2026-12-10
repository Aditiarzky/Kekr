# Planning Sprint 5 — Permintaan Data dan Dasbor MVP

## Tujuan dokumen

Rencana ini merinci Sprint 5 pada [SPRINT-PLAN.md](./SPRINT-PLAN.md). Planning mengasumsikan sprint dua minggu dengan 1–2 developer full-stack; PO dan tim menetapkan kapasitas final saat Sprint Planning.

## Sprint Goal

Pengguna berstatus `approved` dapat mengelola wilayah pantauan, meminta pengumpulan data sesuai kuota, melihat usaha hasil pengumpulan yang relevan dengan wilayah pantauannya, dan menyimpan usaha untuk dipantau. Alur satu kabupaten/kota uji dapat ditunjukkan dari pilihan wilayah sampai hasil muncul.

## Kondisi awal

- Sprint 4 menyediakan runner lokal, job queue, batch ingest usaha, relasi `coverage_places`, serta state coverage/job. Job development dapat dibuat melalui fixture SQL; belum ada permintaan job melalui API pengguna.
- Tabel `regions`, `categories`, `coverage`, `jobs`, `job_watchers`, `usage_log`, `places`, dan `coverage_places` sudah tersedia. Katalog kategori awal berada di migrasi; data wilayah di-seed terpisah.
- API katalog, request, dan places sudah dikerjakan sampai S5-03 menurut progres pengguna. Perubahan komitmen ini memerlukan pemeriksaan ulang agar request/list/detail menghormati wilayah pantauan.
- React sudah memiliki navigasi untuk `/dash/requests`, `/dash/businesses`, dan `/dash/regions`; halaman request, pengelolaan wilayah, daftar/detail usaha, dan aksi pantau tetap termasuk pekerjaan UI sprint. `HomePage` masih perlu memakai wilayah default dan status data yang nyata.
- Skema sudah memiliki `user_monitored_regions` dengan unique partial index untuk satu default, serta `user_place_watches`; implementasi API/aturan batas/UI belum dianggap tersedia hanya karena tabelnya ada.
- Kode Sprint 4 sudah memiliki settings kuota/freshness yang dibaca sebagian oleh layanan runner. Sprint 5 perlu memakai definisi yang sama, bukan membuat konfigurasi kedua.
- Sprint 4 menyediakan hasil data untuk uji, tetapi UAT real runner/scraper perlu dilakukan terhadap database development yang aman dan sesuai persetujuan operasional.

Implikasi: Sprint 5 adalah integrasi baru antara API produk, transaksi kuota, dan UI. Tidak perlu membangun ulang runner atau ingest results. Jangan menampilkan metrik rekaan saat endpoint ringkasan belum tersedia.

## Cakupan Sprint

### Termasuk

- API wilayah bertingkat, kategori aktif, status coverage, pembuatan request, daftar usaha, dan detail usaha.
- Validasi approval, freshness, deduplikasi job aktif/watchers, kuota bulanan/per akun, kuota concurrent, dan batas job global.
- Transaksi request yang tidak memotong kuota atau membuat job setengah jadi saat ditolak.
- UI permintaan data, hierarki provinsi/kabupaten/kota/kecamatan, status coverage, daftar usaha, detail usaha, pagination, dan status runner.
- Pengelolaan maksimum 15 wilayah kabupaten/kota per pengguna, wilayah default tunggal, saran geolokasi berbasis dataset batas wilayah lokal setelah consent, dan pilihan manual.
- Pantau/berhenti pantau usaha secara idempotent dan filter daftar usaha yang dipantau.
- Batasi Beranda, request, daftar, dan detail usaha ke wilayah pantauan pengguna.
- Loading, error, empty, success, serta pesan quota error yang dapat dipahami pengguna.
- UAT satu wilayah uji menggunakan runner Sprint 4 di database development.

### Tidak termasuk

- Pengayaan website/sosial, crawler, skor peluang, kategori skor, dan review unmatched oleh admin; direncanakan untuk Sprint 6 atau backlog lanjutan.
- Export, peta, dashboard analitik agregat, dan pembukaan pendaftaran umum.
- Pembuatan atau rotasi token runner melalui UI admin.
- Pengiriman notifikasi atas perubahan usaha. Relasi pantauan hanya menyimpan pilihan pengguna pada Sprint 5.

## Keputusan scope untuk MVP

1. Geolokasi browser hanya digunakan setelah pengguna memberi izin eksplisit. Koordinat dipetakan secara lokal terhadap dataset batas kabupaten/kota untuk menyarankan kode wilayah; koordinat tidak dikirim ke Worker/pihak ketiga dan tidak disimpan. Pengguna harus mengonfirmasi saran; izin ditolak, gagal, atau ambigu selalu menyediakan pemilihan manual.
2. Satu request dapat berupa satu kecamatan (`region` level 3) atau seluruh kecamatan di satu kabupaten/kota (level 2). Request kabupaten/kota membentuk cakupan per kategori-kecamatan. Batas kuota dihitung per cakupan baru, bukan satu kali per klik.
3. Request kabupaten/kota bersifat atomik: jika kuota tidak cukup untuk seluruh cakupan baru, tolak seluruh pembuatan job dengan `429`; jangan enqueue sebagian secara diam-diam. Coverage yang sudah `fresh` tidak membutuhkan kuota baru. Job `queued/running` yang sama diikuti sebagai watcher tanpa biaya bulanan baru.
4. Untuk job aktif yang diikuti, pengguna tetap harus berada di bawah batas jumlah job aktif per akun. Jumlah aktif dihitung dari job yang dibuat oleh pengguna atau yang diikuti melalui `job_watchers`, dihitung unik.
5. Untuk coverage `failed`, pengguna boleh meminta ulang. Data yang pernah berhasil tetap dapat dilihat dan timestamp sukses lama tidak dihapus oleh kegagalan baru.
6. Pengguna dapat memantau maksimal 15 kabupaten/kota dan satu di antaranya menjadi default. Penambahan wilayah pertama otomatis menjadikannya default; menghapus wilayah default mempromosikan wilayah tertua yang tersisa. Pengguna boleh memiliki nol wilayah setelah menghapus semua pilihan.
7. Halaman `/dash/regions` mengelola wilayah pantauan dan status cakupan, bukan seluruh katalog wilayah tanpa batas. Pengguna menambahkan kabupaten/kota sebelum meminta atau menelusuri datanya.
8. Request, Beranda, daftar, dan detail hanya boleh membaca cakupan di kabupaten/kota yang dipantau pengguna. Admin juga mengikuti aturan yang sama untuk pengalaman produk; akses admin operasional tetap melalui endpoint admin khusus.
9. Pantauan usaha adalah relasi privat per pengguna; pantau/berhenti pantau tidak mengubah `places`. Tidak ada notifikasi atau jaminan pemantauan perubahan otomatis di Sprint 5.
10. Listing usaha memerlukan wilayah pantauan sebagai batas query utama. Pencarian teks global tanpa batas wilayah tidak masuk MVP.

PO perlu menerima keputusan ini saat Sprint Planning; perubahan scope dicatat sebelum implementasi terkait dimulai.

## Backlog Sprint

Estimasi awal untuk refinement. Acceptance criteria dan kebijakan kuota server-side tidak boleh dikorbankan demi UI.

| ID    | Prioritas | Story                                                                                                                                        | Estimasi |
| ----- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------: |
| S5-01 | P0        | Sebagai pengguna approved, saya dapat mengambil wilayah, kategori aktif, dan status coverage untuk menentukan data yang tersedia.            |     3 SP |
| S5-02 | P0        | Sebagai pengguna approved, saya dapat meminta satu atau banyak cakupan data dengan kuota serta deduplikasi yang konsisten.                   |     8 SP |
| S5-03 | P0        | Sebagai pengguna approved, saya dapat melihat daftar dan detail usaha berdasarkan cakupan dengan pagination.                                 |     5 SP |
| S5-04 | P0        | Sebagai pengguna, saya dapat mengelola hingga 15 wilayah pantauan, menetapkan default, dan menerima saran wilayah setelah consent geolokasi. |     8 SP |
| S5-05 | P0        | Sebagai pengguna, saya dapat memilih wilayah pantauan/kategori, memahami status coverage, dan mengirim permintaan data.                      |     3 SP |
| S5-06 | P0        | Sebagai pengguna, saya dapat memantau/melepas pantauan usaha secara idempotent.                                                              |     3 SP |
| S5-07 | P0        | Sebagai pengguna, saya dapat menelusuri daftar/detail usaha dan status runner di dashboard.                                                  |     5 SP |
| S5-08 | P0        | Sebagai tim, kami dapat membuktikan akses wilayah, pantauan usaha, kuota, pagination, dan alur end-to-end.                                   |     3 SP |

Total baseline yang diperbarui: **38 SP**. Pengguna melaporkan sudah mengerjakan sampai S5-03 (baseline 16 SP); estimasi sisa setelah S5-03 adalah **22 SP**. Estimasi ini perlu dikonfirmasi terhadap kapasitas tim saat Planning. Jika perlu memotong scope, pertahankan batas akses wilayah server-side, wilayah pantauan/default, dan request satu kecamatan; kurangi fanout kabupaten atau presentasi non-esensial hanya dengan persetujuan PO.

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
- Request parameter wilayah harus berada di kabupaten/kota yang dipantau pengguna; detail usaha harus mengecek wilayah usaha terhadap daftar pantauan pengguna di server, bukan hanya menyembunyikan link di UI.
- Listing mengecek relasi `coverage_places` untuk kategori yang dipilih; tidak menampilkan usaha yang tidak terkait dengan coverage/region filter yang diminta.
- Pagination memakai keyset cursor stabil (misalnya ID + sort key), `limit` default kecil dan maksimum 50; gunakan `limit + 1`, jangan jalankan `COUNT(*)` penuh untuk menentukan halaman selanjutnya.
- Urutan hasil harus deterministik dengan tie-breaker unik. Cursor invalid ditolak, bukan diabaikan.
- Filter yang didukung Sprint 5: wilayah wajib, kategori, `website_type`, dan `region_match`. Skor tidak dipakai sebagai filter sebelum Sprint 6.
- Query plan diperiksa terhadap data indeks yang ada (`places.region_code`, `places.regency_code`, `coverage_places` primary key/reverse index). Tambahkan migration/index hanya bila query plan dan volume uji membuktikan perlu.
- Respons tidak mengembalikan `raw_json`, email/requester, token, atau field enrichment internal yang belum menjadi fitur pengguna.
- Detail usaha yang tidak ada menghasilkan `404`; respons hanya memuat data usaha publik yang disetujui untuk ditampilkan, tanpa requester, user watch, token, atau field internal.

### S5-04 — API wilayah pantauan, default, dan saran geolokasi (8 SP)

**Endpoint usulan**

- `GET /api/me/regions`: daftar wilayah level kabupaten/kota pengguna dengan `code`, `name`, `kind`, `is_default`, dan `created_at`.
- `POST /api/me/regions`: tambah `region_code` level 2; duplikat mengembalikan state yang sama tanpa membuat row baru.
- `PATCH /api/me/regions/:code/default`: jadikan wilayah milik pengguna sebagai default.
- `DELETE /api/me/regions/:code`: hapus wilayah milik pengguna. Jika yang dihapus default dan masih ada wilayah lain, promosikan wilayah tertua; jika kosong, tidak ada default.

**Perilaku dan acceptance criteria**

- API memakai `authUser.id` dari session dan tidak menerima `user_id` dari client. Hanya akun approved boleh membaca/mengubah daftar sendiri.
- Server menolak wilayah yang bukan level kabupaten/kota dan penambahan ke-16 dengan kode error stabil. Batas tetap benar pada dua request penambahan paralel; unique default tetap tunggal.
- Penambahan pertama otomatis menjadi default. Set default hanya berlaku untuk wilayah yang sudah dipantau pengguna. Aksi default untuk wilayah asing menghasilkan 404/409 tanpa mengubah default sebelumnya.
- Semua mutation dijalankan dalam transaksi; indeks/constraint yang ada dipakai untuk default tunggal. Bila race batas 15 tidak dapat dijamin oleh transaksi adapter saat ini, tambahkan mekanisme database-safe dan migration setelah ditinjau.
- `/dash/regions` menjadi setup wilayah pertama setelah akun disetujui, lalu menampilkan daftar, default, sisa slot dari 15, tambah/hapus, dan ubah default. Hapus wilayah memakai konfirmasi bila wilayah itu default atau memiliki data pilihan terkait.
- Geolokasi hanya dipanggil setelah klik tombol yang menjelaskan tujuan dan izin browser. Hasilnya adalah saran; pengguna mengonfirmasi sebelum kode wilayah disimpan.
- Gunakan dataset polygon kabupaten/kota lokal yang sumber, tanggal/version, lisensi, atribusi, dan proses pembaruannya tercatat. Lakukan point-in-polygon di browser; jangan mengirim atau menyimpan latitude/longitude.
- Polygon kosong/tidak tersedia, lokasi ditolak, timeout, akurasi rendah, atau titik cocok ke nol/lebih dari satu wilayah menghasilkan fallback manual yang jelas; jangan menebak atau memilih wilayah otomatis.
- Dataset lokal tidak membuat initial bundle membesar tanpa batas; lazy-load/simplify polygon bila perlu dan ukur ukuran artifact.
- Update service request dan places yang sudah dibuat: penambahan/request coverage serta listing/detail usaha wajib memastikan kabupaten/kota target berada di `user_monitored_regions` pengguna. Beranda memakai default; pengguna bisa mengganti hanya ke wilayah pantauan.
- Menghapus wilayah tidak menghapus record `user_place_watches`; pantauan usaha di wilayah itu tidak ditampilkan/dapat diakses sampai wilayah dipantau kembali. Konfirmasi kebijakan ini pada refinement.

### S5-05 — UI wilayah pantauan/request data dan cakupan (3 SP)

**Halaman**

- `/dash/requests`: alur permintaan; pilih provinsi → kabupaten/kota → kecamatan opsional → kategori, lihat status coverage, lalu minta data.
- `/dash/regions`: daftar wilayah pantauan, status default, aksi hapus/tetapkan default, penambahan kabupaten/kota, dan saran lokasi melalui geolokasi dengan consent. Tampilkan status coverage dan aksi menuju request dari wilayah yang dipantau.
- Form region harus mencegah pilihan anak sebelum parent dipilih dan mengosongkan pilihan turunannya saat parent berubah.

**Acceptance criteria**

- Menggunakan API/hook feature-first; page hanya menghubungkan layout dan komponen feature.
- State API terlihat: loading, kosong (tidak ada kategori/wilayah), error/retry, coverage fresh/stale/queued/running/failed, submit pending, sukses, dan quota error.
- Tombol request dinonaktifkan ketika input invalid, coverage fresh, atau mutasi sedang berjalan; queued/running menjelaskan bahwa permintaan sudah ada.
- Pesan kuota memberi langkah yang jelas; jangan mengklaim request berhasil sebelum API mengonfirmasi.
- Geolokasi hanya berjalan setelah pengguna menekan aksi yang menjelaskan tujuannya dan browser memberi izin; hasil ditampilkan sebagai saran yang harus dikonfirmasi. Jika ditolak, gagal, atau ambigu, tersedia pemilihan manual.
- Tidak mengirim koordinat mentah ke Worker/penyedia luar dan tidak menyimpan koordinat; hanya kode kabupaten/kota terkonfirmasi yang disimpan.
- Jika pengguna belum mempunyai wilayah pantauan, tampilkan empty state dengan aksi tambah wilayah dan nonaktifkan request sampai wilayah ditambahkan.
- Pemilih wilayah request hanya menawarkan kabupaten/kota pantauan; perubahan daftar pantauan membatalkan pilihan/cursor yang sudah tidak valid.
- UI tetap usable di mobile, keyboard, dan tema light/dark; labels dan status dapat dibaca screen reader.

### S5-06 — Pantau usaha per pengguna (3 SP)

**Endpoint usulan**

- `POST /api/places/:id/watch`: buat relasi watch untuk user aktif.
- `DELETE /api/places/:id/watch`: hapus relasi watch user aktif; kedua aksi idempotent.
- Tambahkan `is_watched` untuk user aktif di list/detail dan filter `watched=true` pada `GET /api/places`.

**Acceptance criteria**

- Hanya akun approved yang dapat menambah/menghapus watch; id user selalu berasal dari session.
- Watch hanya dapat dibuat untuk usaha yang boleh diakses dalam wilayah pantauan user.
- Pengulangan POST/DELETE menghasilkan state yang sama dan tidak membuat duplikasi; uniqueness `(user_id, place_id)` tetap sumber kebenaran.
- Daftar pantauan dapat dilihat melalui filter di `/dash/businesses`; halaman detail dan item daftar mempunyai aksi berlabel pantau/berhenti pantau dengan feedback pending/success/error.
- Watch/unwatch tidak mengubah record `places`, coverage, data pengguna lain, dan tidak mengirim notifikasi.
- Mutasi region list dan watch hanya memengaruhi akun pemanggil.

### S5-07 — UI daftar/detail usaha dan status runner (5 SP)

**Halaman dan komponen**

- `/dash/businesses`: daftar usaha hanya dalam wilayah pantauan; sediakan filter wilayah pantauan dan filter "dipantau saya" serta aksi pantau/berhenti pantau.
- `/dash/businesses/:id`: detail usaha, alamat/kecamatan, website/jenis kehadiran yang berasal dari ingest, jumlah/rating ulasan, waktu data terakhir diambil, dan state pantau pengguna. Nilai null ditampilkan sebagai belum tersedia, bukan contoh.
- Beranda menggunakan wilayah default untuk cakupan awal; pergantian wilayah hanya dari pilihan pantauan. Tanpa wilayah default, tampilkan CTA kelola wilayah, bukan analitik contoh.
- Pasang kembali komponen status runner yang sudah ada pada Beranda atau alur request yang relevan; gunakan endpoint `/api/runner-status` yang sudah tersedia. Hindari membuat API status kedua.

**Acceptance criteria**

- Navigasi sidebar `/dash/businesses`, `/dash/requests`, `/dash/regions` mengarah ke halaman nyata; protected route tetap mensyaratkan approved account.
- Daftar dan detail memiliki loading, error/retry, empty/filter-empty, serta status hasil.
- Penggantian wilayah/kategori mengosongkan cursor lama dan mengganti query key/cache yang benar.
- Daftar, detail, dan beranda tidak dapat membaca usaha dari kabupaten/kota yang tidak dipantau; API menegakkan batas ini.
- Aksi pantau dan berhenti pantau idempotent; data usaha bersama tidak berubah. Filter "dipantau saya" hanya memuat relasi pengguna aktif.
- Card/list item mengarah ke detail, tombol kembali mempertahankan filter dasar bila memungkinkan.
- Label sumber dan timestamp memberi konteks bahwa data dihimpun dari informasi publik. Tidak ada peta, skor, atau kanal enrichment yang belum tersedia.
- Status runner membedakan online/offline/tidak terdaftar/error/loading dan menunjukkan heartbeat terakhir; jangan menampilkan token atau hash.

### S5-08 — Integrasi, regresi, dan UAT (3 SP)

**Skenario wajib**

- Auth: approved success; unauthenticated/pending/non-approved ditolak untuk setiap endpoint produk.
- Request: fresh no-charge, active watcher no-charge, new job and usage, setiap quota `429`, daily global limit, repeated/concurrent request, request level kabupaten/kota atomik, serta retry coverage failed.
- Coverage: none/fresh/stale/queued/running/failed, beda freshness group, dan batas timestamp tepat sebelum/pada/sesudah stale threshold.
- Places: filter region/category/website type/region match, cursor pages tanpa duplikat/hilang pada tie, invalid cursor, empty result, detail 404, serta akses region yang diminta.
- E2E development: pilih satu kabupaten/kota uji dan satu kategori, request coverage, runner Sprint 4 mengambil job, results masuk, status berubah, lalu usaha tampil pada daftar/detail.
- Kuota awal/setting harus dapat dipulihkan sesudah UAT; jalankan pada database development saja.
- Region: level selain kabupaten/kota ditolak, duplikat idempotent, batas 15 tetap berlaku saat request paralel, satu default, hapus default mempromosikan pilihan tertua, dan koordinat tidak masuk request/log/storage.
- Geolokasi: consent diminta hanya setelah aksi pengguna; tes izin ditolak, timeout, lokasi di luar dataset, dan titik batas yang ambigu; selalu sediakan pilihan manual.
- Watches: watch/unwatch duplikat aman; daftar/detail menunjukkan state pengguna; request/list/detail tetap membatasi akses ke wilayah pantauan.

**Acceptance criteria**

- Test route/service/repository mencakup race/atomicity request dan pagination query.
- `pnpm typecheck`, `pnpm test`, dan `pnpm build` lulus.
- UAT menunjukkan data baru dalam target awal kurang dari 15 menit sejak job diambil, atau durasi dan alasan penyimpangan diukur serta dicatat.
- Tidak ada data usaha contoh yang tampil seperti data riil.
- PO menerima alur satu wilayah uji dan daftar limitasi MVP.

## Urutan awal (digantikan)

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

Tabel di atas adalah rencana awal sebelum backlog personalisasi masuk komitmen; gunakan urutan terbaru di bawah.

## Rancangan urutan komitmen Sprint 5 setelah S5-03

Dengan asumsi S5-01 sampai S5-03 sudah dikerjakan seperti dilaporkan, rencana sisa sprint:

| Hari | Fokus                                                                                                                             | Hasil review                                                              |
| ---- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1    | Refine delta; setujui batas/default, consent, sumber/lisensi polygon, kebijakan hapus region/watch, dan scope UAT                 | Kontrak delta dan Definition of Ready jelas                               |
| 2–4  | S5-04: endpoint wilayah pantauan, default, cap 15, scope guard request/places; siapkan dataset polygon lokal dan point-in-polygon | API mengisolasi data tiap pengguna; saran geolokasi punya fallback manual |
| 4–5  | Integrasikan S5-04 ke S5-05: UI wilayah pantauan dan pemilih wilayah request                                                      | Request memakai daftar wilayah yang sudah disimpan                        |
| 5–6  | S5-06: watch/unwatch dan filter pantauan; integrasikan ke S5-07                                                                   | State pantauan idempotent dan privat                                      |
| 6–7  | Selesaikan S5-07: daftar/detail usaha, Home default, status dan state UI                                                          | Semua view mengikuti wilayah pantauan                                     |
| 8    | Regression S5-01/02/03 dengan region scope baru; test race cap 15/default/watch                                                   | Tidak ada akses lintas pengguna/wilayah                                   |
| 9    | S5-08: integrasi, pipeline, perbaikan blocker                                                                                     | Acceptance inti terverifikasi                                             |
| 10   | UAT development, demo, dokumentasi, Sprint Review/retro                                                                           | PO menerima atau menyepakati carry-over                                   |

Pembagian hari adalah panduan dependensi, bukan komitmen harian Scrum. Kontrak API dan kebijakan privasi lokasi harus disepakati sebelum frontend/backend mengerjakan alur terkait secara paralel.

## Definition of Ready

- [ ] PO menyetujui apakah request kabupaten/kota membuat satu job per kecamatan dan menerima perilaku all-or-nothing saat quota tidak cukup.
- [ ] Periode quota bulanan dan batas harian memakai zona waktu yang disepakati (rekomendasi: UTC konsisten dengan timestamp server); tanggal rollover tercatat.
- [ ] Aturan hitung quota dan job concurrent untuk requester vs watcher disetujui.
- [ ] PO menyetujui format query template kategori dan informasi sumber/privasi yang akan dilihat pengguna.
- [ ] Pilih sumber dataset polygon kabupaten/kota lokal, pastikan lisensi/atribusi, versi, tingkat simplifikasi, dan proses update. Dataset dipakai offline di browser tanpa mengirim koordinat.
- [ ] PO menyetujui behavior saat region default dihapus, watch usaha di wilayah yang dilepas, serta arti consent geolocation (saran saja; perlu konfirmasi sebelum menyimpan region).
- [ ] Rencana ukuran polygon dan lazy loading disepakati agar dataset tidak membebani initial bundle.
- [ ] Satu database development, kategori aktif, region seed yang valid, dan runner Sprint 4 tersedia untuk UAT.
- [ ] Kontrak API request, coverage, list/detail, monitored regions, watches, cursor, dan kode error dipublikasikan sebelum frontend/backend paralel.
- [ ] Kapasitas tim disepakati; estimasi 22 SP sisa setelah S5-03 dikonfirmasi dan scope pemotongan dipilih lebih awal.

## Risiko dan mitigasi

| Risiko                                                              | Mitigasi                                                                                                                                |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Dua request bersamaan melewati quota atau membuat job duplikat      | Hitung/insert dalam transaksi, unique active-job index, tangani konflik dengan baca ulang dan tambah watcher secara idempotent.         |
| Request kabupaten/kota membuat job lebih banyak dari sisa quota     | Hitung semua cakupan baru sebelum write; all-or-nothing dan `429` dengan jumlah kebutuhan/sisa yang aman ditampilkan.                   |
| Freshness salah akibat zona waktu atau kategori                     | Timestamp epoch server, period UTC, `freshness_group` category, dan tes pada batas waktu.                                               |
| Listing menjadi full scan atau membuat banyak subrequest Turso      | Wilayah wajib, query berindeks, cursor, `limit+1`, ukur query plan dan Worker subrequest.                                               |
| Satu usaha masuk lebih dari satu coverage/kategori                  | Query menggunakan relasi dan deduplikasi usaha pada halaman, tetap mempertahankan metadata cakupan.                                     |
| Hasil wilayah tidak cocok                                           | Filter `region_match`, tampilkan status unmatched/review; tidak membuat kecocokan otomatis selain algoritma Sprint 4.                   |
| Runner offline menyebabkan request seolah macet                     | Status runner tampil jelas; job tetap queued dan UI menyediakan status/refresh, bukan mengklaim segera selesai.                         |
| Data scrape sumber nyata belum disetujui/tersedia                   | UAT gunakan sumber dan batas yang sudah disetujui; jangan mengubah scope menjadi scraping nyata tanpa PO.                               |
| Saran lokasi keliru di perbatasan atau polygon tidak cocok          | Jangan pilih otomatis jika tidak ada tepat satu kecocokan; minta konfirmasi dan pertahankan pilihan manual.                             |
| Dataset polygon menambah ukuran bundle atau lisensinya tidak sesuai | Pilih data berlisensi jelas, simplify/lazy-load berdasarkan provinsi, ukur artifact dan lakukan review lisensi sebelum rilis.           |
| Koordinat lokasi pengguna terekspos atau tersimpan                  | Minta consent setelah aksi, lakukan matching lokal, jangan kirim atau log koordinat, simpan hanya kode wilayah.                         |
| Dua penambahan wilayah paralel melewati batas 15                    | Transaksi/constraint database-safe; tes konkurensi dan kembalikan konflik tanpa partial write.                                          |
| Penghapusan wilayah meninggalkan akses data tidak terjaga           | Filter request/list/detail di server berdasarkan `user_monitored_regions`; tes API langsung setelah wilayah dilepas.                    |
| Scope sprint terlalu lebar                                          | Konfirmasi estimasi 22 SP sisa; fanout kabupaten, filter tambahan, atau kosmetik UI dipindah dengan keputusan PO, bukan access control. |

## Definition of Done Sprint 5

- Pengguna approved dapat menyelesaikan pemilihan wilayah/kategori, membuat request, dan melihat state coverage yang benar.
- Pengguna dapat mengelola maksimum 15 kabupaten/kota dan satu default; saran geolokasi memakai polygon lokal setelah consent, tidak menyimpan koordinat, dan selalu punya fallback manual.
- Beranda, request, listing, dan detail usaha menerapkan wilayah pantauan di server; pengguna tidak dapat membaca wilayah lain lewat API langsung.
- Pantau/berhenti pantau idempotent, terikat pada pengguna, dan tidak mengubah data usaha bersama atau mengirim notifikasi.
- Persetujuan, freshness, watcher, quota bulanan/concurrent/global, serta transaksi enforced di Worker.
- API list/detail hanya mengembalikan usaha yang sesuai cakupan/filter dan memakai cursor stabil tanpa full count.
- Hasil job runner development muncul pada daftar/detail usaha dan tidak menampilkan nilai contoh sebagai data nyata.
- Status runner yang sudah tersedia dipakai ulang dan memiliki state loading/error/empty.
- UI Bahasa Indonesia responsif, aksesibel, dan mengikuti UI guide.
- Tes relevan, typecheck, build, dan UAT satu kabupaten/kota lulus; penyimpangan SLA dicatat.
- Tes mencakup batas 15 saat request paralel, default tunggal, consent/fallback lokasi, isolasi region, watch idempotent, dan koordinat tidak masuk network/persistence/log.
- Migration/index baru ditinjau dan diuji di development bila diperlukan; dokumentasi endpoint dan operasi diperbarui.
- PO menerima acceptance criteria pada Sprint Review; carry-over dicatat dengan pemilik dan prioritas.
