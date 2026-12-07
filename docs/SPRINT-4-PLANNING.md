# Planning Sprint 4 — Antrean Job dan Runner End-to-End

## Tujuan dokumen

Rencana ini merinci Sprint 4 pada [SPRINT-PLAN.md](./SPRINT-PLAN.md) menjadi backlog yang dapat dipilih saat Sprint Planning. Rencana mengasumsikan sprint berlangsung dua minggu dan tim terdiri dari 1–2 developer full-stack; kapasitas akhir tetap ditetapkan tim bersama PO.

## Sprint Goal

Runner Node.js yang terdaftar dapat mengambil satu job scrape, menjalankan scraper secara lokal, mengirim hasil secara bertahap, dan menandai job selesai atau gagal. Worker tetap menjadi satu-satunya jalur akses ke database.

## Hasil yang dituju

Pada Sprint Review, tim dapat mendemonstrasikan alur berikut di environment development dengan satu runner dan satu coverage uji:

```text
Job queued → claim dan lease → scrape lokal → kirim batch hasil → upsert usaha dan coverage
           → complete → coverage done
```

Alur gagal juga harus terlihat dan dapat dipulihkan:

```text
Scrape/API gagal → fail atau lease kedaluwarsa → retry terbatas → failed setelah batas percobaan
```

Runner hanya berkomunikasi dengan API Worker. Scraper tidak diekspos ke internet dan runner tidak menerima kredensial database.

> **Update implementasi:** Worker kini menerima batch hasil scrape secara transaksional dan idempotent, memperbarui coverage saat complete/fail, dan runner menjalankan heartbeat, polling, lease extension, batching 20 hasil, retry tertunda, serta shutdown. Adapter Docker CLI dan fixture job S4-01 tersedia. Job produksi melalui UI/API, validasi end-to-end dengan image/tag yang dipilih, dan UAT PO masih perlu dilakukan; implementasi kode ini belum berarti Sprint Review/UAT selesai.

## Kondisi awal dan implikasinya

Dokumentasi dan kode saat ini menunjukkan fondasi berikut:

- `apps/app/src/worker/routes/runner.routes.ts` memiliki autentikasi runner dan endpoint heartbeat, claim, extend, complete, fail, serta results. Endpoint enrichment tetap `501`.
- `runner.service.ts` dan `job.repository.ts` menangani claim, ownership, retry, lease recovery, ingest transaksi, upsert idempotent, relasi coverage, dan sinkronisasi status coverage.
- `apps/runner/src/api.ts` dan `apps/runner/src/lifecycle.ts` menjalankan heartbeat/polling, satu job pada satu waktu, lease extension, batching, backoff, pelaporan gagal, serta shutdown melalui sinyal.
- Adapter Docker CLI di `apps/runner/src/adapters/gosom-docker.ts` menjalankan satu query, membaca JSONL, memvalidasi dan memetakan hasil; tes adapter/lifecycle memakai fixture, bukan sumber data nyata.
- Pembuatan permintaan data pengguna dan job melalui UI/API termasuk target Sprint 5. Untuk uji Sprint 4, tersedia fixture SQL development terisolasi yang membuat kategori internal, coverage, dan job scrape tanpa API produk.

Implikasi: fokus Sprint 4 adalah alur scrape end-to-end yang sempit dan dapat didemonstrasikan. Jangan menganggap endpoint job yang sudah ada berarti seluruh lifecycle atau pemrosesan hasil telah selesai.

## Definition of Ready

Sebelum Sprint Planning selesai, pastikan:

- [ ] PO menyetujui sumber scraper, cara penggunaan, serta batas operasional dan risiko ketentuan layanan yang relevan. Bila belum ada persetujuan, kerjakan kontrak, adapter palsu/fixture, dan integrasi tanpa mengaktifkan scraping sumber nyata.
- [x] PO memilih Docker CLI untuk `gosom/google-maps-scraper`. Sebelum scrape nyata, tetapkan tag image/versi yang digunakan, konfirmasi format JSONL sampel, dan setujui batas operasional serta ketentuan sumber data.
- [ ] Tim menyepakati timeout operasional, pengelolaan penghentian container, batas output, dan hasil fixture yang aman untuk pengujian.
- [ ] Ada environment database development dan runner uji yang terdaftar; token mentah hanya tersimpan lokal di `.env` yang diabaikan Git.
- [ ] Ada satu query/coverage uji dengan instruksi menyiapkan dan membersihkan data yang aman diulang.
- [ ] Kontrak payload scrape, format timestamp, ukuran batch awal, dan kebijakan data mentah disepakati sebelum implementasi endpoint results.
- [ ] Kapasitas sprint cukup untuk jalur sukses, jalur gagal/retry, dan tes integrasi; pekerjaan tambahan diturunkan bila kapasitas tidak cukup.

## Backlog Sprint

Estimasi poin adalah baseline untuk refinement, bukan komitmen kapasitas.

| ID | Prioritas | Story | Estimasi |
|---|---|---|---:|
| S4-01 | P0 | Sebagai operator, saya dapat membuat dan menjalankan job uji yang kontraknya diketahui runner. | 2 SP |
| S4-02 | P0 | Sebagai sistem, saya dapat menerima batch scrape valid dengan aman dan idempotent. | 5 SP |
| S4-03 | P0 | Sebagai operator, saya melihat coverage/job konsisten setelah hasil dan complete diterima. | 3 SP |
| S4-04 | P0 | Sebagai operator, saya dapat menjalankan runner lokal yang menjaga heartbeat, claim, lease, dan shutdown. | 5 SP |
| S4-05 | P0 | Sebagai operator, saya dapat menjalankan satu adapter scraper yang dipilih secara lokal. | 5 SP |
| S4-06 | P0 | Sebagai tim, kami dapat memverifikasi kontrak, konkurensi, retry, dan alur end-to-end secara otomatis. | 5 SP |
| S4-07 | P1 | Sebagai operator, saya dapat memeriksa konfigurasi dan memulihkan masalah runner mengikuti panduan. | 2 SP |

Total baseline: **27 SP**. Jika kapasitas tim tidak cukup, pertahankan S4-01 sampai S4-06; S4-07 dapat dipersempit ke pembaruan dokumentasi operasional minimum. Jangan memangkas acceptance criterion keamanan atau idempotensi.

### Progress backlog berdasarkan repo (7 Desember 2026)

Status berikut menilai artefak implementasi dan hasil tes repository. Verifikasi end-to-end dengan Docker dan database development belum dicatat.

| ID | Status saat ini | Yang sudah dikerjakan | Yang belum / perlu diverifikasi |
|---|---|---|---|
| S4-01 | 🟡 Implementasi dan tes tersedia; smoke test development menunggu | Payload versi 1 memvalidasi `query`/`lang`/`depth`; field asing dan versi tidak didukung ditolak. Fixture SQL menyiapkan kategori internal, coverage Mayong, dan satu job bertanda `fixture_id`; cleanup hanya menghapus resource fixture yang aman dihapus. Tes integrasi menjalankan seed dua kali dan memeriksa claim/cleanup. | Belum dijalankan pada database dan runner development pengguna. Verifikasi image Docker/tag dan satu eksekusi nyata sebelum menandai S4-01 selesai. |
| S4-02 | 🟡 Implementasi dan tes repo terverifikasi; UAT menunggu | Endpoint results membatasi body 256 KiB dan batch 20, memvalidasi schema, memeriksa ownership/tipe job, melakukan upsert transaksi/idempotent, klasifikasi website, dan pencocokan kecamatan. Tes route memeriksa batch 20/21; tes integrasi memeriksa replay, body >256 KiB dan batch invalid tanpa penulisan, serta tetap terjaganya enrichment, skor, watch pengguna, dan relasi coverage lama saat upsert. Dua suite terkait lulus. | Belum ada bukti scrape end-to-end dengan image Docker dan database development. Fixture integration memakai proxy transaksi karena SQLite memory libsql membuka koneksi kosong saat transaksi; sehingga tes tidak membuktikan rollback transaksi sesungguhnya. |
| S4-03 | 🟡 Implementasi dan tes repo terverifikasi; UAT menunggu | Tes integrasi membuktikan complete memakai jumlah relasi coverage unik, lease dilepas, retryable fail mengantrekan ulang, attempts habis menjadi terminal, request duplikat/runner lain ditolak, serta lease expired menyinkronkan status job dan coverage. | Tes memakai proxy transaksi SQLite memory sehingga tidak membuktikan rollback transaksi sesungguhnya. Belum ada uji end-to-end dengan database development. |
| S4-04 | 🟡 Lifecycle dan tes repo terverifikasi; UAT menunggu | Runner menjaga heartbeat saat antrean idle dan scrape aktif, retry claim memakai exponential backoff, shutdown membatalkan scraper dan request API yang sedang berjalan, dan token runner pada error response disamarkan. Tes runner lulus. | Belum diuji dengan proses Docker sungguhan saat shutdown atau gangguan API/network di development. |
| S4-05 | 🟡 Adapter dan fixture test tersedia; UAT Docker menunggu | Adapter menjalankan CLI tanpa shell interpolation/port publik, menerima query melalui stdin, memetakan JSONL ke kontrak Worker, memvalidasi payload, dan membatasi timeout/output. Tes fixture menjalankan pemetaan lengkap melalui executor lokal tanpa Docker/sumber eksternal. Default image kini dipin ke `gosom/google-maps-scraper:v1.30.1`. | Belum diuji dengan container image tersebut atau satu job development penuh. Scrape nyata tetap menunggu persetujuan sumber/operasional PO. |
| S4-06 | 🟡 Tes, typecheck, dan build repo lulus; UAT menunggu | Tes mencakup claim konkuren, idempotensi/duplikat, batas batch/body/string, unmatched/ambiguous region, ownership, complete/fail, retry/max attempts, lease expired, lifecycle heartbeat/backoff/shutdown, dan adapter fixture. Seluruh 40 tes app dan 17 tes runner, workspace typecheck, serta build produksi lulus. | Fixture transaksi SQLite memory tidak membuktikan rollback transaksi sesungguhnya; belum ada E2E dengan Docker dan database development. |
| S4-07 | 🟡 Dokumentasi repo lengkap; UAT menunggu | `docs/RUNNER-OPERATIONS.md` menjelaskan registrasi/rotasi token, lokasi env, migrasi, fixture dan cleanup, operasi runner, troubleshooting, serta uji aman tanpa sumber eksternal. `docs/runner-api.md` mendokumentasikan endpoint aktif dan belum didukung, schema payload, status error, lease, retry, dan semantik result count. Tag image default `v1.30.1` dicatat. | Instruksi belum diuji oleh developer lain pada database development; UAT Docker/API masih menunggu persetujuan operasional. |

**Ringkasan:** S4-02 sampai S4-06 tercakup pada level kode dan tes repository; build juga lulus. Dokumentasi S4-07 sudah diperbarui, tetapi demo end-to-end/Sprint Review tetap menunggu UAT development. Pekerjaan berikutnya paling berdampak adalah menguji image Docker bertag tetap setelah PO menyetujui sumber/operasional.

### S4-01 — Job fixture dan payload scrape

**Pekerjaan**

- Tetapkan bentuk payload scrape yang berversi atau tervalidasi. Minimal berisi query, bahasa, kedalaman, dan metadata coverage yang benar-benar dibutuhkan adapter.
- Pastikan claim mengembalikan field yang dibutuhkan runner, termasuk coverage/job identity bila diperlukan untuk hasil; jangan mengirim data sensitif atau payload internal yang tidak dibutuhkan.
- Tambahkan fixture/seed development yang membuat pasangan `coverage` + `jobs` berstatus `queued`, dapat dijalankan ulang tanpa menumpuk job aktif.
- Tangani JSON payload rusak sebagai kegagalan job yang dapat diamati dan tidak membuat job terus berada `running` tanpa pemilik pemulihan.

**Acceptance criteria**

- Job uji dapat dibuat pada development tanpa memanggil API produk Sprint 5.
- Runner menerima payload dengan bentuk yang tervalidasi; payload yang tidak didukung gagal secara jelas.
- Fixture tidak memakai database production dan memiliki langkah cleanup yang eksplisit.

### S4-02 — Penerimaan batch hasil scrape

**Pekerjaan**

- Ganti handler `501` `/jobs/:id/results` dengan validasi JSON ketat: daftar `places`, batas jumlah item dan ukuran request, string maksimum, koordinat dan rating dalam rentang, serta nilai integer non-negatif.
- Validasi bahwa job masih `running`, dimiliki runner yang mengirim, dan bertipe `scrape`; tolak job tidak dikenal/tidak dimiliki/tidak aktif dengan `409` tanpa perubahan parsial.
- Implementasikan upsert berdasarkan `places.place_id` dan relasi `coverage_places`; operasi batch harus transaksional atau memiliki strategi yang menjamin retry aman.
- Menerima ulang batch yang sama tidak boleh menambah usaha atau relasi duplikat. Konflik tidak menghapus atau mengosongkan kolom enrichment/skor yang tidak berasal dari scraper.
- Hitung `website_type` di server dari nilai website mentah sesuai aturan domain di kontrak; jangan mempercayai nilai turunan dari runner.
- Cocokkan kecamatan terhadap wilayah level 3 dalam kabupaten dari coverage. Set `matched`, `unmatched`, atau `review` secara deterministik; jangan menebak kandidat ambigu.
- Tentukan respons batch yang bisa dipakai ulang runner, misalnya jumlah diterima/baru/diperbarui. Semantik jumlah harus terdokumentasi dan tetap stabil saat retry.
- Jika menyimpan `raw_json`, tetapkan batas dan daftar field yang boleh disimpan; jangan menyimpan seluruh data yang tidak diperlukan secara default.

**Acceptance criteria**

- Batch valid memberi respons sukses dengan jumlah yang konsisten.
- Replay batch yang sama menghasilkan keadaan database yang sama, tanpa duplikasi.
- Job milik runner lain, job selesai, dan job bertipe `enrich` tidak dapat menerima scrape results.
- Request terlalu besar atau berisi nilai invalid ditolak sebelum sebagian data tersimpan.
- Update usaha yang sudah ada mempertahankan enrichment, skor, dan relasi pengguna yang bukan milik proses scrape.
- Respons dan log tidak mengandung token runner.

### S4-03 — Complete, coverage, dan kegagalan

**Pekerjaan**

- Saat scrape job selesai, set `jobs.status`, `result_count`, `finished_at`, lepaskan lease, dan perbarui coverage terkait (`status`, `last_fetched_at`, `result_count`) secara konsisten.
- Tentukan apakah `result_count` menghitung hasil unik yang terkait coverage atau jumlah record dari semua batch; gunakan definisi yang sama pada API, database, dan demo.
- Saat terminal failure, set job dan coverage `failed`; saat retryable, jangan menandai coverage gagal permanen. Pastikan job aktif dan coverage tidak tertinggal dalam state yang menyesatkan.
- Pastikan complete/fail hanya dapat dilakukan pemilik job saat job masih berjalan. Permintaan duplikat setelah terminal state mendapat konflik yang konsisten.
- Bila complete harus memicu pekerjaan enrichment atau skor, batasi pada perilaku yang sudah tersedia dan disetujui; jangan membuat job enrichment yang tidak dapat diproses pada sprint ini.

**Acceptance criteria**

- Jalur sukses memperbarui job dan coverage secara konsisten.
- Jalur terminal gagal memperbarui keduanya secara konsisten.
- Retry tidak menandai coverage selesai/gagal sebelum percobaan terminal.
- Complete/fail dari runner yang salah atau sesudah state berubah tidak mengubah data.

### S4-04 — Lifecycle runner dan protokol retry

**Pekerjaan**

- Ganti placeholder pada `apps/runner/src/index.ts` dengan lifecycle terkontrol: validasi config, heartbeat periodik, claim loop, dispatch job, dan delay poll saat antrean kosong.
- Jalankan satu job pada satu waktu untuk baseline; cegah heartbeat/poll loop menggandakan eksekusi lokal.
- Perpanjang lease sebelum sisa lease habis untuk job yang masih berjalan. Gunakan waktu server dari heartbeat/claim jika perlu mengurangi ketergantungan pada jam laptop.
- Implementasikan backoff bertahap dengan batas atas untuk kegagalan jaringan, API `5xx`, dan antrean kosong. `401`/`403`, payload invalid permanen, dan konfigurasi salah tidak boleh diulang tanpa batas cepat.
- Kirim fail hanya jika kegagalan berkaitan dengan job dan API masih dapat dihubungi. Jika API tidak tersedia, biarkan lease kedaluwarsa dan catat konteks lokal yang aman.
- Tangani `SIGINT`/`SIGTERM`: hentikan claim baru, hentikan/akhiri child process dalam batas waktu, selesaikan heartbeat loop, dan biarkan job dipulihkan melalui fail atau lease sesuai state aktual.
- Redaksi token, header Authorization, dan credential dari error HTTP dan log. Batasi/pangkas pesan kegagalan yang dikirim ke Worker.
- Perlakukan job `enrich` yang belum menjadi scope sebagai unsupported secara eksplisit dan fail non-retryable; jangan diam-diam menyelesaikannya.

**Acceptance criteria**

- Runner tidak memulai kerja tanpa konfigurasi lengkap dan tidak mencetak token.
- Heartbeat berlanjut saat idle maupun job berjalan.
- Runner mengambil job, memperpanjang lease saat perlu, dan kembali polling setelah terminal state.
- API/network error menerapkan backoff dan tidak membanjiri Worker.
- Shutdown normal berhenti mengambil job baru dan tidak meninggalkan child process berjalan.
- Job unsupported tidak menyebabkan loop claim/fail cepat.

### S4-05 — Adapter scraper lokal

**Pekerjaan**

- Implementasikan hanya adapter yang dipilih pada Definition of Ready; sembunyikan detail tool dari lifecycle runner di balik interface, misalnya `runScrape(payload, signal)`.
- Jika menggunakan CLI, jalankan executable sebagai child process dengan argumen terpisah (tanpa shell interpolation), timeout, batas output, dan terminasi proses yang aman.
- Jika menggunakan server lokal, bind hanya ke loopback dan pastikan runner menggunakan URL lokal; jangan menambahkan tunnel atau endpoint publik.
- Pemetaan hasil CSV/JSON ke kontrak `places` harus eksplisit dan tahan field opsional/missing. Normalisasi tanggal ulasan ke epoch yang disepakati; nilai tidak valid menjadi null/ditolak sesuai aturan, bukan angka palsu.
- Kirim hasil bertahap dengan batch awal **10–20** item sesuai kontrak runner-api; ukur batas Worker/Turso dan sesuaikan ukuran sebelum menaikkan.
- Uji tanpa jaringan/sumber nyata menggunakan fixture adapter agar pemetaan hasil dapat diverifikasi.

**Acceptance criteria**

- Satu query uji menghasilkan hasil lokal yang dipetakan ke payload results.
- Timeout, exit code gagal, sinyal penghentian, output invalid, dan tidak ada hasil menghasilkan jenis kegagalan yang jelas.
- Ukuran batch dibatasi dan setiap batch dapat di-retry dengan aman.
- Scraper bind lokal dan tidak membuat port publik.
- Tidak ada klaim scraping sumber nyata sebelum keputusan PO dan kebijakan operasional disetujui.

### S4-06 — Uji kontrak dan end-to-end

**Pekerjaan**

- Tambah tes repository/service dengan database SQLite in-memory untuk ownership, claim atomik, idempotensi batch, coverage, retry, lease expired, dan max attempts.
- Jalankan dua claim bersamaan dan pastikan satu queued job hanya diambil sekali.
- Uji batas validasi payload, ukuran request, batch kosong, duplikat `place_id`, field opsional, serta identifier wilayah yang unmatched/ambiguous.
- Uji runner lifecycle dengan fake API dan fixture adapter: idle, job sukses multi-batch, adapter gagal, API gagal, lease extend, dan shutdown.
- Tambah uji route untuk autentikasi `401`, ownership/state `409`, payload invalid `400`, dan sukses `200`/`204` sesuai kontrak.
- Dokumentasikan skenario manual end-to-end development yang tidak bergantung pada scraper nyata bila persetujuan belum diberikan.

**Acceptance criteria**

- Dua runner paralel tidak memperoleh job yang sama.
- Batch duplikat tidak menggandakan data/coverage relationship.
- Retry lease dan fail berhenti pada `max_attempts`; job terminal menjadi `failed`.
- Hasil sukses memindahkan coverage ke `done`; gagal terminal memindahkan coverage ke `failed`.
- Test/typecheck/build proyek yang disepakati tim lulus sebelum Sprint Review.

### S4-07 — Operasional dan dokumentasi

**Pekerjaan**

- Perbarui `docs/RUNNER-OPERATIONS.md` untuk lifecycle yang sudah benar-benar tersedia, konfigurasi, runner lokal, troubleshooting, serta rotasi token.
- Perbarui `runner-api.md` agar cocok dengan kontrak aktual; pisahkan endpoint yang sudah berjalan dari rencana masa depan.
- Sediakan langkah seed/fixture development dan contoh pemantauan status job/coverage tanpa mengungkap token.
- Catat versi scraper, mode, batas waktu, concurrency, dan batch size yang dipakai pada demo.

**Acceptance criteria**

- Developer lain dapat menjalankan demo dengan instruksi dokumentasi pada development.
- Tidak ada token/credential nyata di dokumentasi, fixture, command history yang dikomit, atau log.
- Dokumentasi tidak menyatakan dukungan enrichment atau mode scraper yang belum diimplementasikan.

## Rancangan urutan dua minggu

| Hari | Fokus | Hasil review harian |
|---|---|---|
| 1 | Sprint Planning, persetujuan scope scraper, kontrak payload, fixture, cek migration/schema | Keputusan tertulis; Definition of Ready terpenuhi atau scope dipersempit |
| 2 | Uji baseline claim/lease/Cron; finalisasi validasi dan model batch results | Kontrak endpoint dan kasus validasi disepakati |
| 3–4 | Implementasi upsert places, coverage_places, klasifikasi website, region matching | Test repository dan route untuk batch valid/idempotent |
| 5 | Sinkronisasi complete/fail/coverage, retry, lease kedaluwarsa | Jalur sukses/gagal backend dapat diuji tanpa runner |
| 6–7 | Runner lifecycle dan fake adapter; heartbeat/poll/backoff/shutdown | Loop runner berjalan di fixture lokal |
| 8 | Adapter scraper terpilih dan pemetaan output; kirim hasil bertahap | Satu job uji diproses dari payload hingga batch |
| 9 | Uji paralel, fault injection, regresi, perbaikan temuan | Acceptance criteria inti hijau; tidak ada duplikasi atau token di log |
| 10 | Demo/UAT development, dokumentasi, Sprint Review, retrospective | PO menerima hasil atau backlog sisa ditulis jelas |

Urutan dapat diubah ketika dependensi teknis ditemukan; jangan menganggap pembagian hari sebagai komitmen Scrum.

## Kontrak dan keputusan teknis yang harus disepakati

1. **Sumber dan mode scraper:** CLI atau server lokal, versi, lisensi/ketentuan layanan, dan persetujuan PO. Belum ada keputusan ini pada dokumen Sprint 4; jangan mengaktifkan akses sumber nyata tanpa keputusan.
2. **Payload job:** definisi field yang stabil, validasi versi, dan identifier coverage yang diperlukan untuk menerima hasil.
3. **Lease:** claim mengembalikan durasi dari setting `job.lease_seconds`; runner memperpanjang lease setiap sekitar sepertiga durasinya. Tetapkan toleransi jam runner pada UAT.
4. **Retry:** Worker memakai `max_attempts`; runner memakai backoff eksponensial dengan batas 60 detik untuk kegagalan dan job retryable. Verifikasi state coverage dan lease expired di UAT agar tidak ada dua eksekusi aktif.
5. **Ingest batch:** ukuran maksimum request dan batch, ukuran total body, definisi `received/inserted/updated`, transaksi, dan kebijakan `raw_json`.
6. **Penghitungan hasil:** apakah `result_count` menghitung jumlah usaha unik yang tertaut ke coverage atau jumlah baris dari batch; pilih satu definisi.
7. **Region matching:** normalisasi nama, kandidat ganda, missing borough, serta penggunaan `regency_code` sebagai batas pencarian.
8. **Scope enrichment:** job `enrich` belum mempunyai adapter/pipeline aktif. Keputusan rencana ini: belum diproses sebagai pekerjaan sukses Sprint 4; item tetap di backlog tahap enrichment kecuali PO menambahkannya secara eksplisit.

## Matriks skenario UAT

| Skenario | Hasil yang diharapkan |
|---|---|
| Runner terdaftar, idle | Heartbeat tercatat; claim kosong; runner menunggu sesuai poll interval |
| Token salah | API menolak `401`; token tidak tercetak pada log |
| Dua runner claim bersamaan | Tepat satu runner memperoleh job |
| Scrape menghasilkan beberapa batch | Semua batch diterima; hasil dan relasi coverage tidak duplikat |
| Batch dikirim ulang setelah timeout respons | API aman menerima replay; keadaan data tetap sama |
| Job selesai | `jobs` dan `coverage` berstatus done dengan jumlah dan timestamp konsisten |
| Adapter gagal sementara | Fail/retry sesuai kebijakan dan attempts; tidak langsung menandai coverage gagal permanen |
| Lease habis | Cron/recovery mengantrekan ulang atau menandai gagal sesuai max attempts |
| Job tidak dimiliki runner | Mutasi results/extend/complete/fail ditolak tanpa efek samping |
| API mati saat adapter bekerja | Backoff; hasil tidak hilang tanpa jejak; recovery melalui retry/lease terdokumentasi |
| Shutdown runner | Tidak ada claim baru atau child process yatim; job aktif bisa dipulihkan |
| Scrape tidak menemukan hasil | Complete dengan result count nol hanya jika itu hasil valid; coverage mengikuti kebijakan freshness yang disepakati |

## Risiko dan mitigasi

| Risiko | Mitigasi |
|---|---|
| PO belum menyetujui sumber/mode scraper | Implementasi adapter dengan fixture dan jangan aktifkan scraper sumber nyata sampai disetujui. |
| Batch request melebihi limit Worker/Turso | Mulai dari 10–20 item, ukur subrequest/CPU/ukuran body, lalu tetapkan batas server eksplisit. |
| Job di-claim dua kali ketika lease/DB race | Claim atomik, uji konkurensi pada backend yang sama, dan periksa state/ownership untuk setiap mutasi. |
| Retry mengulang hasil parsial | Upsert place dan relasi idempotent; complete terpisah dari penerimaan batch. |
| Hasil scraper menimpa enrichment atau skor | Update hanya kolom scrape dan tambahkan tes regresi untuk kolom yang harus dipertahankan. |
| Jam laptop berbeda dari Worker | Gunakan lease timestamp server dan perpanjang berdasarkan sisa lease dengan toleransi yang disepakati. |
| Child process menggantung atau tetap hidup setelah shutdown | Timeout, signal handling, batas masa tunggu, dan uji proses fixture yang sengaja menggantung. |
| Isi error memuat credential atau data personal | Redaksi log, batasi pesan error, dan jangan menyimpan raw payload yang tidak diperlukan. |
| Job enrichment masuk antrean sebelum adapter siap | Fail non-retryable dengan alasan jelas atau cegah claim berdasarkan tipe sampai worker mendukungnya. |

## Definition of Done Sprint 4

- Acceptance criteria untuk jalur sukses dan gagal end-to-end terpenuhi pada development.
- Runner tidak memiliki akses langsung ke database dan token mentah tidak masuk database/log/Git.
- Claim tetap eksklusif di bawah request paralel; lease, retry, dan max attempts konsisten.
- Hasil batch tervalidasi, idempotent, dibatasi ukurannya, serta tidak menimpa enrichment/skor.
- Coverage dan job tersinkron saat sukses, retry, terminal failure, dan lease kedaluwarsa.
- Adapter berhenti dengan aman saat error, timeout, dan shutdown; scraper hanya berjalan lokal.
- Tes terkait, typecheck, dan build lulus sesuai pipeline repo.
- `RUNNER-OPERATIONS.md` dan `runner-api.md` mencerminkan perilaku implementasi aktual.
- PO menyetujui demo dan setiap risiko sumber data yang diperlukan; pekerjaan tersisa dicatat untuk Sprint 5 atau backlog berikutnya.
