-- UMKM Digital Radar: skema database (Turso / libSQL, kompatibel SQLite)
-- Selaras dengan PRD v0.2 dan requirement.md v0.2. Simpan sebagai migrations/0001_init.sql
-- Terapkan ke Turso: turso db shell <NAMA_DB> < migrations/0001_init.sql   (atau lewat drizzle-kit)
--
-- Konvensi:
--   * Waktu = INTEGER unix epoch (detik, UTC).
--   * Kode wilayah = TEXT dari wilayah.id, mis. '33.20' (kabupaten), '33.20.01' (kecamatan).
--   * Urutan pembuatan tabel penting karena ada foreign key. Pastikan foreign key aktif di koneksi
--     (jalankan PRAGMA foreign_keys = ON bila perlu; periksa perilaku bawaan Turso).

-- =====================================================================
-- 1. Pengguna, sesi, pengaturan
-- =====================================================================

CREATE TABLE users (
  id                      INTEGER PRIMARY KEY AUTOINCREMENT,
  email                   TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  google_sub              TEXT    NOT NULL UNIQUE,   -- ID akun Google (klaim `sub`); login hanya lewat Google
  name                    TEXT    NOT NULL,
  avatar_url              TEXT,
  purpose                 TEXT,                      -- tujuan penggunaan, diisi setelah login pertama (bahan review admin)
  role                    TEXT    NOT NULL DEFAULT 'user'    CHECK (role   IN ('user','admin')),
  status                  TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','suspended')),
  quota_requests_monthly  INTEGER,                   -- NULL = pakai nilai bawaan di settings
  quota_export_monthly    INTEGER,                   -- NULL = pakai nilai bawaan di settings
  reviewed_by             INTEGER REFERENCES users(id),
  reviewed_at             INTEGER,
  review_note             TEXT,
  created_at              INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER))
);
CREATE INDEX idx_users_status ON users(status);

CREATE TABLE sessions (
  id          TEXT    PRIMARY KEY,                   -- hash dari token sesi (jangan simpan token mentah)
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  INTEGER NOT NULL,
  created_at  INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER))
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

-- Pengaturan yang bisa diubah admin tanpa deploy ulang.
CREATE TABLE settings (
  key          TEXT PRIMARY KEY,
  value        TEXT NOT NULL,
  description  TEXT,
  updated_at   INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER))
);

-- =====================================================================
-- 2. Wilayah (disalin dari wilayah.id oleh scripts/seed-regions.mjs)
-- =====================================================================

CREATE TABLE regions (
  code         TEXT    PRIMARY KEY,                  -- '33', '33.20', '33.20.01'
  level        INTEGER NOT NULL CHECK (level IN (1,2,3)),  -- 1 provinsi, 2 kabupaten/kota, 3 kecamatan
  parent_code  TEXT    REFERENCES regions(code),
  name         TEXT    NOT NULL,
  name_norm    TEXT    NOT NULL,                     -- nama ternormalisasi untuk pencocokan
  kind         TEXT    CHECK (kind IN ('kabupaten','kota'))  -- hanya untuk level 2
);
CREATE INDEX idx_regions_parent ON regions(parent_code);
CREATE INDEX idx_regions_level_norm ON regions(level, name_norm);

-- =====================================================================
-- 3. Kategori usaha
-- =====================================================================

CREATE TABLE categories (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  slug             TEXT    NOT NULL UNIQUE,
  name             TEXT    NOT NULL,
  query_template   TEXT    NOT NULL,                 -- placeholder: {kecamatan}, {kabupaten}
  freshness_group  TEXT    NOT NULL DEFAULT 'default' CHECK (freshness_group IN ('fast','stable','default')),
  is_active        INTEGER NOT NULL DEFAULT 1
);

-- =====================================================================
-- 4. Runner (program di laptop) dan antrean job
-- =====================================================================

CREATE TABLE runners (
  id            TEXT    PRIMARY KEY,                 -- nama runner, mis. 'laptop-rizuta'
  token_hash    TEXT    NOT NULL,                    -- hash token; token mentah hanya ada di runner
  version       TEXT,
  last_seen_at  INTEGER,
  created_at    INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER))
);

-- Catatan cakupan: kombinasi (kategori, kecamatan) yang pernah/akan diambil.
-- Baris tidak ada = belum pernah diambil.
CREATE TABLE coverage (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id      INTEGER NOT NULL REFERENCES categories(id),
  region_code      TEXT    NOT NULL REFERENCES regions(code),   -- level 3 (kecamatan)
  regency_code     TEXT    NOT NULL REFERENCES regions(code),   -- level 2, denormalisasi untuk filter kabupaten
  status           TEXT    NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed')),
  last_fetched_at  INTEGER,                          -- terakhir selesai sukses
  result_count     INTEGER,
  created_at       INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER)),
  UNIQUE (category_id, region_code)
);
CREATE INDEX idx_coverage_regency ON coverage(regency_code, category_id);

CREATE TABLE jobs (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  type              TEXT    NOT NULL CHECK (type IN ('scrape','enrich')),
  coverage_id       INTEGER REFERENCES coverage(id) ON DELETE CASCADE,   -- untuk type 'scrape'
  payload_json      TEXT    NOT NULL DEFAULT '{}',   -- scrape: query + parameter; enrich: daftar place yang dicek
  status            TEXT    NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed','cancelled')),
  priority          INTEGER NOT NULL DEFAULT 0,
  requested_by      INTEGER REFERENCES users(id),    -- NULL = dibuat sistem/admin
  attempts          INTEGER NOT NULL DEFAULT 0,
  max_attempts      INTEGER NOT NULL DEFAULT 3,
  runner_id         TEXT    REFERENCES runners(id),
  lease_expires_at  INTEGER,                         -- job 'running' yang lewat batas ini dikembalikan ke antrean
  error             TEXT,
  result_count      INTEGER,
  created_at        INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER)),
  started_at        INTEGER,
  finished_at       INTEGER
);
CREATE INDEX idx_jobs_claim ON jobs(status, priority DESC, created_at);
-- Satu coverage hanya boleh punya satu job scrape yang aktif: permintaan yang sama tidak dibuat dua kali.
CREATE UNIQUE INDEX uq_jobs_scrape_active ON jobs(coverage_id)
  WHERE type = 'scrape' AND status IN ('queued','running');

-- Pengguna lain yang meminta hal yang sama ikut menunggu job yang sedang berjalan (tidak memotong kuota).
CREATE TABLE job_watchers (
  job_id   INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (job_id, user_id)
);

-- =====================================================================
-- 5. Kuota pemakaian
-- =====================================================================

CREATE TABLE usage_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT    NOT NULL CHECK (kind IN ('data_request','export_rows')),
  amount      INTEGER NOT NULL DEFAULT 1,
  period      TEXT    NOT NULL,                      -- 'YYYY-MM' (UTC)
  ref_job_id  INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER))
);
CREATE INDEX idx_usage_user_period ON usage_log(user_id, kind, period);

-- =====================================================================
-- 6. Usaha, pengayaan, skor
-- =====================================================================

CREATE TABLE places (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  place_id         TEXT    NOT NULL UNIQUE,          -- kunci dedup dari Google Maps
  cid              TEXT,
  title            TEXT    NOT NULL,
  category_raw     TEXT,                             -- kategori mentah dari Google Maps
  address          TEXT,
  borough_raw      TEXT,                             -- nama kecamatan mentah dari hasil scraper
  region_code      TEXT    REFERENCES regions(code), -- kecamatan hasil pencocokan (level 3)
  regency_code     TEXT    REFERENCES regions(code), -- kabupaten/kota
  region_match     TEXT    NOT NULL DEFAULT 'unmatched' CHECK (region_match IN ('matched','unmatched','review')),
  latitude         REAL,
  longitude        REAL,
  phone            TEXT,
  website_raw      TEXT,                             -- isi kolom website apa adanya
  website_type     TEXT    NOT NULL DEFAULT 'none'
                   CHECK (website_type IN ('none','website','instagram','facebook','tiktok','whatsapp','linkinbio','marketplace','other')),
  review_count     INTEGER NOT NULL DEFAULT 0,
  review_rating    REAL,
  last_review_at   INTEGER,                          -- dari ulasan yang ikut terambil (perkiraan aktivitas)
  has_thumbnail    INTEGER NOT NULL DEFAULT 0,
  has_hours        INTEGER NOT NULL DEFAULT 0,
  has_about        INTEGER NOT NULL DEFAULT 0,
  raw_json         TEXT,                             -- baris asli scraper; KOSONGKAN secara bawaan (ulasan dan foto membuatnya besar, boros storage)
  first_seen_at    INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER)),
  last_fetched_at  INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER))
);
CREATE INDEX idx_places_region   ON places(region_code);
CREATE INDEX idx_places_regency  ON places(regency_code);
CREATE INDEX idx_places_review   ON places(review_count DESC, review_rating DESC);
CREATE INDEX idx_places_match    ON places(region_match) WHERE region_match <> 'matched';

-- Satu usaha bisa muncul dari beberapa kategori/kueri.
CREATE TABLE coverage_places (
  coverage_id  INTEGER NOT NULL REFERENCES coverage(id) ON DELETE CASCADE,
  place_id     INTEGER NOT NULL REFERENCES places(id)   ON DELETE CASCADE,
  PRIMARY KEY (coverage_id, place_id)
);
CREATE INDEX idx_coverage_places_place ON coverage_places(place_id);

-- Hasil deteksi kehadiran digital. "tidak ditemukan" bukan berarti "tidak ada": simpan sumber dan keyakinan.
CREATE TABLE enrichment (
  place_id          INTEGER PRIMARY KEY REFERENCES places(id) ON DELETE CASCADE,
  website_status    TEXT    NOT NULL DEFAULT 'unchecked' CHECK (website_status IN ('unchecked','none','alive','dead')),
  instagram_url     TEXT,
  facebook_url      TEXT,
  tiktok_url        TEXT,
  whatsapp          TEXT,
  marketplace_json  TEXT,                            -- mis. {"tokopedia":"https://...","shopee":"https://..."}
  detection_source  TEXT    CHECK (detection_source IN ('website_field','crawl','search','manual')),
  confidence        REAL    CHECK (confidence BETWEEN 0 AND 1),
  needs_review      INTEGER NOT NULL DEFAULT 0,
  enriched_at       INTEGER
);

-- Skor terkini per usaha. Dihitung ulang kapan saja tanpa scraping ulang (naikkan score_version bila bobot berubah).
CREATE TABLE scores (
  place_id         INTEGER PRIMARY KEY REFERENCES places(id) ON DELETE CASCADE,
  score_version    INTEGER NOT NULL,
  computed_at      INTEGER NOT NULL,
  skor_online      INTEGER NOT NULL,
  skor_kontak      INTEGER NOT NULL,
  skor_profil      INTEGER NOT NULL,
  skor_reputasi    INTEGER NOT NULL,
  skor_total       INTEGER NOT NULL CHECK (skor_total BETWEEN 0 AND 100),
  tingkatan        TEXT    NOT NULL CHECK (tingkatan IN ('belum_digital','pemula','berkembang','aktif','matang')),
  peluang          INTEGER NOT NULL CHECK (peluang BETWEEN 0 AND 100),
  breakdown_json   TEXT
);
CREATE INDEX idx_scores_peluang  ON scores(peluang DESC);
CREATE INDEX idx_scores_tingkat  ON scores(tingkatan);

-- =====================================================================
-- 7. Data awal
-- =====================================================================

INSERT INTO settings (key, value, description) VALUES
  ('quota.data_request.monthly',    '10',  'Permintaan data baru per akun per bulan (1 permintaan = 1 kategori di 1 kecamatan)'),
  ('quota.data_request.concurrent', '2',   'Permintaan aktif bersamaan per akun'),
  ('quota.global.jobs_daily',       '50',  'Batas job scrape global per hari (nilai awal, belum diukur)'),
  ('quota.export.monthly_rows',     '500', 'Baris export per akun per bulan'),
  ('stale_days.fast',               '30',  'Masa basi kategori cepat berubah (hari)'),
  ('stale_days.stable',             '60',  'Masa basi kategori relatif stabil (hari)'),
  ('stale_days.default',            '30',  'Masa basi kategori lainnya (hari)'),
  ('runner.offline_after_seconds',  '90',  'Runner dianggap offline bila tidak ada heartbeat selama ini'),
  ('job.lease_seconds',             '900', 'Batas waktu satu job sebelum dikembalikan ke antrean'),
  ('scraper.lang',                  'id',  'Parameter -lang untuk scraper'),
  ('scraper.depth',                 '1',   'Parameter -depth untuk scraper'),
  ('score.version',                 '1',   'Versi bobot skor yang berlaku');

INSERT INTO categories (slug, name, query_template, freshness_group) VALUES
  ('toko-kelontong', 'Toko kelontong', 'toko kelontong di {kecamatan}, {kabupaten}', 'stable'),
  ('grosir',         'Grosir',         'grosir di {kecamatan}, {kabupaten}',         'stable'),
  ('bengkel-motor',  'Bengkel motor',  'bengkel motor di {kecamatan}, {kabupaten}',  'stable'),
  ('konveksi',       'Konveksi',       'konveksi di {kecamatan}, {kabupaten}',       'stable'),
  ('warung-makan',   'Warung makan',   'warung makan di {kecamatan}, {kabupaten}',   'fast'),
  ('restoran',       'Restoran',       'restoran di {kecamatan}, {kabupaten}',       'fast'),
  ('kafe',           'Kafe',           'kafe di {kecamatan}, {kabupaten}',           'fast'),
  ('salon',          'Salon',          'salon di {kecamatan}, {kabupaten}',          'fast');