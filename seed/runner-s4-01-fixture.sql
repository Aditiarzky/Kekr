-- Development-only fixture for Sprint 4 S4-01. Run against the same DB as the Worker.
-- Re-running does not create another job if this fixture job already exists.
BEGIN;

INSERT INTO categories (slug, name, query_template, freshness_group, is_active)
VALUES (
  'runner-s4-01-fixture',
  'Runner S4-01 development fixture',
  'toko kelontong di {kecamatan}, {kabupaten}',
  'stable',
  0
)
ON CONFLICT(slug) DO UPDATE SET
  name = excluded.name,
  query_template = excluded.query_template,
  freshness_group = excluded.freshness_group,
  is_active = 0;

INSERT OR IGNORE INTO coverage (category_id, region_code, regency_code, status)
SELECT category.id, district.code, regency.code, 'queued'
FROM categories AS category
JOIN regions AS district
  ON district.level = 3
 AND district.name_norm = 'mayong'
JOIN regions AS regency
  ON regency.code = district.parent_code
 AND regency.level = 2
 AND regency.name_norm = 'jepara'
WHERE category.slug = 'runner-s4-01-fixture'
  AND (
    SELECT COUNT(*)
    FROM regions AS candidate
    WHERE candidate.level = 3
      AND candidate.name_norm = 'mayong'
      AND candidate.parent_code = regency.code
  ) = 1;

UPDATE coverage
SET status = 'queued'
WHERE category_id = (
    SELECT id FROM categories WHERE slug = 'runner-s4-01-fixture'
  )
  AND region_code = (
    SELECT district.code
    FROM regions AS district
    JOIN regions AS regency ON regency.code = district.parent_code
    WHERE district.level = 3
      AND district.name_norm = 'mayong'
      AND regency.level = 2
      AND regency.name_norm = 'jepara'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM jobs
    WHERE jobs.coverage_id = coverage.id
      AND jobs.type = 'scrape'
      AND jobs.status IN ('queued', 'running')
  )
  AND NOT EXISTS (
    SELECT 1
    FROM jobs AS fixture_job
    WHERE CASE
      WHEN json_valid(fixture_job.payload_json)
      THEN json_extract(fixture_job.payload_json, '$.fixture_id')
    END = 's4-01-mayong-kelontong'
  );

INSERT INTO jobs (
  type,
  coverage_id,
  payload_json,
  status,
  priority,
  max_attempts
)
SELECT
  'scrape',
  coverage.id,
  json_object(
    'version', 1,
    'query', replace(
      replace(category.query_template, '{kecamatan}', district.name),
      '{kabupaten}',
      regency.name
    ),
    'lang', 'id',
    'depth', 1,
    'fixture_id', 's4-01-mayong-kelontong'
  ),
  'queued',
  100,
  1
FROM coverage
JOIN categories AS category ON category.id = coverage.category_id
JOIN regions AS district ON district.code = coverage.region_code
JOIN regions AS regency ON regency.code = coverage.regency_code
WHERE category.slug = 'runner-s4-01-fixture'
  AND district.name_norm = 'mayong'
  AND regency.name_norm = 'jepara'
  AND NOT EXISTS (
    SELECT 1
    FROM jobs AS fixture_job
    WHERE CASE
      WHEN json_valid(fixture_job.payload_json)
      THEN json_extract(fixture_job.payload_json, '$.fixture_id')
    END = 's4-01-mayong-kelontong'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM jobs AS active_job
    WHERE active_job.coverage_id = coverage.id
      AND active_job.type = 'scrape'
      AND active_job.status IN ('queued', 'running')
  );

COMMIT;

SELECT
  jobs.id,
  jobs.type,
  jobs.status,
  jobs.attempts,
  jobs.max_attempts,
  jobs.payload_json,
  coverage.status AS coverage_status
FROM jobs
JOIN coverage ON coverage.id = jobs.coverage_id
JOIN categories ON categories.id = coverage.category_id
WHERE categories.slug = 'runner-s4-01-fixture'
  AND CASE
    WHEN json_valid(jobs.payload_json)
    THEN json_extract(jobs.payload_json, '$.fixture_id')
  END = 's4-01-mayong-kelontong'
ORDER BY jobs.id DESC
LIMIT 1;
