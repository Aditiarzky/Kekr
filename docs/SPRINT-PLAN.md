# Rencana Sprint Scrum — UMKM Digital Radar

## Asumsi perencanaan

- Durasi sprint: **2 minggu**.
- Tim: Product Owner (PO), Scrum Master (SM), 1–2 developer full-stack, dan tester/QA (peran dapat dirangkap untuk tim kecil).
- Rencana ini adalah baseline; PO memprioritaskan ulang Product Backlog di setiap Sprint Planning.
- Kerangka kerja sudah memiliki monorepo, React SPA, Hono Worker, koneksi Turso/Drizzle parsial, pemeriksaan koneksi database, helper bersama, dan sebagian endpoint runner. OAuth, fitur pengguna/admin, ingest hasil scraper, dan adapter scraper belum tersedia.
- Nilai skor peluang dan tingkatan belum diputuskan; sprint terkait menggunakan skor awal yang dapat dikonfigurasi dan tidak mengklaim sebagai model final.
- Scraping Google Maps memiliki risiko ketentuan layanan yang sudah dicatat dalam requirement. PO harus menyetujui risiko, sumber data, privasi, dan batas operasional sebelum mengaktifkan scraper.

## Target rilis

**MVP internal** setelah Sprint 5: admin dapat mengelola akses dasar, pengguna yang disetujui dapat meminta cakupan data dan melihat hasil yang dikumpulkan runner untuk satu wilayah uji. Sprint 6–7 menambah pengayaan, skor, ekspor, peta, dan kesiapan rilis yang lebih luas.

## Sprint 1 — Fondasi skema dan kualitas

**Sprint Goal:** fondasi data dan deployment dapat diulang dengan aman tanpa ketergantungan pada perubahan manual yang tidak terlacak.

**Backlog utama**

- Lengkapi Drizzle schema agar sesuai seluruh tabel di `0001_init.sql`, termasuk foreign key, `CHECK`, indeks, dan indeks unik parsial; catat bagian yang perlu migrasi SQL kustom.
- Tetapkan satu alur migrasi untuk development dan production; buat migrasi awal yang ditinjau dan uji pada database kosong.
- Tambahkan validasi konfigurasi Worker saat startup/request serta dokumentasi environment lokal dan production.
- Tambahkan CI minimum: install terkunci, type-check, unit test, dan build.

**Kriteria penerimaan**

- Database baru dapat dibentuk dari migrasi yang tersimpan di repo; semua tabel dan indeks yang dibutuhkan diverifikasi.
- Migrasi dapat dijalankan pada database development tanpa menghapus data atau menimbulkan objek duplikat.
- CI menjalankan type-check, test, dan build dengan hasil lulus.
- Secret tidak masuk ke bundle frontend, artifact deploy, atau Git.

## Sprint 2 — Login, sesi, dan persetujuan akun

**Sprint Goal:** pengguna dapat masuk dengan Google dan akses dilindungi status persetujuan di sisi server.

**Backlog utama**

- Implementasikan OAuth Google dengan `state`, PKCE, callback, serta validasi identitas.
- Buat sesi acak yang disimpan dalam bentuk hash; cookie `HttpOnly`, `Secure`, `SameSite=Lax`.
- Terapkan akun baru berstatus `pending`, admin awal dari `ADMIN_EMAIL`, profil tujuan penggunaan, logout, dan pembatasan akses akun.
- Buat tampilan Indonesia untuk login, lengkapi profil, menunggu persetujuan, ditolak, dan ditangguhkan.

**Kriteria penerimaan**

- Alur login, callback gagal, logout, sesi kedaluwarsa, dan CSRF diuji.
- Pengguna pending/rejected/suspended tidak dapat mengakses endpoint approved dengan memanggil API langsung.
- Email admin awal otomatis memperoleh peran/status yang ditentukan requirement.
- Credential OAuth hanya berada di konfigurasi server, tidak di bundle SPA.

## Sprint 3 — Panel admin dan kontrol akses

**Sprint Goal:** admin dapat mengelola akun dan pengaturan dasar; akses pengguna ditegakkan konsisten oleh API.

**Backlog utama**

- Endpoint dan UI daftar pengguna serta keputusan setujui/tolak/tangguhkan beserta catatan review.
- Endpoint dan UI pengaturan kuota, freshness, lease, dan batas runner.
- Validasi role admin pada server, audit informasi review, rate limit login dan API dasar.
- Tampilkan status runner online/offline berdasarkan heartbeat.

**Kriteria penerimaan**

- Pengguna non-admin menerima `403` dari semua endpoint admin, meskipun dipanggil langsung.
- Perubahan status akun dan pengaturan tersimpan dan berlaku pada request berikutnya.
- Batas online/offline memakai nilai konfigurasi dan memiliki test batas waktu.
- Status runner dapat diperiksa melalui API oleh akun approved dan ditampilkan pada halaman utama dengan waktu heartbeat terakhir.

## Sprint 4 — Antrean job dan runner end-to-end

**Sprint Goal:** runner terautentikasi dapat mengambil job, menjalankan satu scrape lokal, mengirim hasil bertahap, dan menutup atau melaporkan kegagalan job.

**Backlog utama**

- Selesaikan autentikasi runner menggunakan hash token, heartbeat, claim atomik, extend lease, complete, fail, retry/backoff, dan Cron pengembalian lease.
- Implementasikan adapter runner untuk mode scraper yang dipilih; scraper tetap lokal dan tidak diekspos ke internet.
- Implementasikan penerimaan batch hasil idempotent berdasarkan `place_id`, validasi ukuran payload, upsert usaha, relasi coverage, klasifikasi website, dan pencocokan kecamatan.
- Uji kontrak runner dan skenario job duplikat, lease kedaluwarsa, retry, serta runner mati.

**Kriteria penerimaan**

- Dua runner paralel tidak menerima job queued yang sama.
- Pengiriman batch berulang tidak membuat usaha/relasi duplikat dan tidak menimpa data enrichment/skor.
- Job sukses memperbarui coverage; job gagal mengikuti batas retry dan akhirnya berstatus failed.
- Runner hanya berkomunikasi dengan API; database tidak dapat diakses langsung oleh runner.

## Sprint 5 — Permintaan data dan dasbor MVP

Detail backlog, kontrak API, kuota, dan alur UAT ada di [SPRINT-5-PLANNING.md](./SPRINT-5-PLANNING.md).

**Sprint Goal:** pengguna approved dapat memilih wilayah/kategori, meminta data dengan aturan kuota, dan melihat hasil scrape.

**Backlog utama**

- API wilayah, kategori, coverage, daftar/detail usaha dengan filter dan paginasi berindeks.
- Implementasikan aturan `POST /api/requests`: approved, freshness, job aktif/watchers, kuota per pengguna/bersamaan, serta batas global harian.
- UI pemilihan provinsi/kabupaten/kecamatan dan kategori; status none/fresh/stale/queued/running/failed.
- UI daftar dan detail usaha, status runner, empty/error/loading states, dan informasi sumber data.

**Kriteria penerimaan**

- Cakupan fresh dan job aktif yang sama tidak memotong kuota tambahan.
- Request baru tercatat ke usage log dan antrean; saat kuota habis API mengembalikan `429` dengan alasan yang bisa dipahami.
- Filter/paginasi menghasilkan data benar tanpa full scan yang tidak perlu.
- Satu wilayah uji dapat diproses end-to-end; target awal data tersedia kurang dari 15 menit sejak job diambil, atau penyimpangan diukur dan dicatat.

**Milestone:** rilis MVP internal terbatas untuk satu kabupaten/kota.

## Sprint 6 — Pengayaan digital dan skor awal

**Sprint Goal:** sistem dapat memperkaya profil digital dari data publik dan menyajikan skor awal yang transparan.

**Backlog utama**

- Buat job enrichment, crawler `fetch` + `cheerio`, timeout, batas ukuran/respons, dan pembatasan domain/redirect untuk mengurangi risiko SSRF.
- Deteksi website dan tautan sosial dari field website/crawl; hasil tidak pasti masuk review, bukan dianggap pasti.
- Implementasikan formula skor versi awal yang disepakati PO, breakdown, tingkatan, dan `needs_review`.
- UI indikator kehadiran digital dan rincian skor/sumber deteksi.

**Kriteria penerimaan**

- Timeout, redirect, konten besar, URL privat/lokal, dan kegagalan website ditangani aman.
- Setiap hasil enrichment menyimpan sumber, confidence, dan waktu; pengayaan ulang tidak menghapus data scrape.
- Skor dapat dihitung ulang berdasarkan versi dan breakdown dapat dijelaskan.
- Formula skor dan ambang tingkatan disetujui PO; bila belum, fitur skor ditahan atau ditandai eksperimental.

## Sprint 7 — Ekspor, peta, hardening, dan rilis

**Sprint Goal:** fitur pelaporan MVP siap diuji terbatas dengan observabilitas, privasi, dan batas penggunaan yang memadai.

**Backlog utama**

- Ekspor CSV berpaginasi/berstream sesuai kemampuan runtime dan pemotongan kuota baris.
- Peta dengan atribusi OpenStreetMap serta filter yang hemat request tile; dashboard ringkasan bila masih dalam kapasitas.
- Laporan per usaha, peninjauan data unmatched/review oleh admin.
- Uji beban kecil, pemeriksaan batas subrequest/CPU, logging, backup/restore, dokumentasi operasi dan incident response.
- UAT dengan pengguna internal dan perbaikan blocker.

**Kriteria penerimaan**

- Ekspor mengikuti filter, escaping CSV benar, dan kuota tercatat akurat termasuk kegagalan/retry yang relevan.
- Peta menampilkan atribusi dan mengikuti kebijakan tile.
- Backup dapat dipulihkan pada database uji; prosedur rilis dan rollback terdokumentasi.
- Tidak ada blocker keamanan/privasi yang diketahui; metrik error dan penggunaan dapat diperiksa.
- PO menyetujui go/no-go sebelum membuka akses lebih luas.

## Product Backlog lanjutan

Item berikut tidak masuk target MVP kecuali diprioritaskan ulang:

- Pencarian sosial untuk usaha tanpa website (`detection_source = search`) setelah sumber pencarian dipilih dan biaya/ketentuannya disetujui.
- Playwright sebagai fallback crawler setelah kebutuhan JavaScript dibuktikan dengan sampel nyata.
- Cadangan Turso terjadwal ke penyimpanan terpisah dan uji pemulihan berkala.
- Optimasi cache/kueri setelah metrik produksi menunjukkan kebutuhan.
- Pendaftaran umum setelah OAuth consent screen, kebijakan privasi, kuota, dan operasi disetujui.

### Personalisasi wilayah dan pantau usaha

Usulan backlog produk; belum dimasukkan ke komitmen sprint. Tujuannya membuat data dashboard relevan bagi tiap pengguna dan mengurangi query/pemuatan seluruh data yang tidak dibutuhkan.

**Keputusan awal**

- Saat onboarding, tawarkan saran kabupaten/kota dari geolokasi browser hanya setelah pengguna memberi izin. Pengguna mengonfirmasi saran tersebut; bila izin ditolak, sediakan pemilihan manual.
- Metode pemetaan koordinat menjadi kode kabupaten/kota (dataset batas wilayah atau layanan geocoding) masih perlu dipilih; jangan menyimpan koordinat mentah.
- Pengguna dapat memantau maksimal 15 kabupaten/kota, termasuk wilayah default. Simpan kode wilayah saja, bukan koordinat/alamat perangkat.
- Pengguna dapat memantau usaha tertentu untuk mengetahui perubahan datanya.
- Schema dasar memakai `user_monitored_regions` (dengan penanda wilayah default) dan `user_place_watches`. Relasi ini hanya menyimpan pilihan pengguna; belum membuat atau mengirim notifikasi.

**Pekerjaan dan kriteria penerimaan saat diprioritaskan**

- API onboarding/pengelolaan wilayah memvalidasi level kabupaten/kota dan batas 15 di server; satu pengguna hanya memiliki satu wilayah default.
- Halaman Wilayah memungkinkan pengguna melihat, menambah, menghapus, dan menetapkan wilayah default; wilayah awal dapat disarankan dari browser dengan persetujuan eksplisit.
- Beranda dan daftar usaha hanya memuat wilayah pantauan; pengguna dapat menambahkan wilayah lain melalui halaman Wilayah atau alur yang relevan di data usaha, dengan batas 15 tetap berlaku.
- Aksi pantau/berhenti memantau usaha idempotent dan tidak mengubah record usaha bersama.
- Daftar usaha, halaman detail, dan ringkasan tetap memiliki loading, empty, dan error state serta memakai filter/index yang sesuai.
- Tentukan event perubahan, kanal, preferensi, serta retensi notifikasi dalam refinement terpisah sebelum menambah tabel notifikasi atau mengirim alert.

## Scrum cadence dan Definition of Ready/Done

**Cadence per sprint:** Sprint Planning (goal, capacity, acceptance), Daily Scrum singkat, refinement minimal sekali per sprint, Sprint Review/UAT dengan PO, dan Retrospective dengan satu atau dua tindakan perbaikan yang ditugaskan.

**Definition of Ready**

- Story memberi nilai pengguna/operasional, punya acceptance criteria yang dapat diuji, dependensi diketahui, dan desain/risiko data atau keamanan yang relevan sudah dibahas.
- Integrasi pihak ketiga memiliki akun/credential uji atau memiliki stub yang disetujui PO.

**Definition of Done**

- Perubahan mengikuti pemisahan route/controller/service/repository dan UI/API/model yang ada.
- Validasi input dan otorisasi server diterapkan; error tidak disamarkan sebagai sukses.
- Unit/integration test relevan lulus; type-check dan production build lulus.
- Migrasi ditinjau dan diuji di database non-production bila skema berubah.
- UI berbahasa Indonesia memiliki loading, empty, error, dan status yang relevan.
- Dokumentasi operasional diperbarui; tidak ada secret di source, log, atau asset frontend.
- PO menerima acceptance criteria pada Sprint Review.

## Risiko dan dependensi utama

| Risiko/dependensi | Mitigasi/perlakuan |
|---|---|
| Skema Drizzle saat ini belum lengkap | Jadikan pekerjaan Sprint 1 sebelum fitur mengandalkan tabel baru. |
| Google OAuth memerlukan konfigurasi consent dan redirect | Siapkan project/client uji sebelum Sprint 2; uji lokal dan production callback. |
| Scraping memiliki risiko ketentuan layanan dan blokir | Persetujuan PO sebelum Sprint 4; limiter, backoff, dan kontrol stop disiapkan. |
| Kuota Workers/Turso belum terukur | Ukur tiap endpoint/batch saat Sprint 4–5 dan sesuaikan ukuran batch. |
| Skor belum punya kalibrasi data nyata | Mulai versi transparan/eksperimental; finalisasi setelah tersedia sampel yang disetujui. |
| Search sosial belum dipilih | Tetap di Product Backlog sampai penyedia dan budget diputuskan. |
