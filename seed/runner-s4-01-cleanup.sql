-- Development-only cleanup. A running job is left untouched; rerun after it finishes.
BEGIN;

UPDATE jobs
SET status = 'cancelled',
    runner_id = NULL,
    lease_expires_at = NULL,
    finished_at = unixepoch(),
    error = 'S4-01 development fixture cleaned up'
WHERE status = 'queued'
  AND CASE
    WHEN json_valid(payload_json)
    THEN json_extract(payload_json, '$.fixture_id')
  END = 's4-01-mayong-kelontong';

DELETE FROM jobs
WHERE status IN ('done', 'failed', 'cancelled')
  AND CASE
    WHEN json_valid(payload_json)
    THEN json_extract(payload_json, '$.fixture_id')
  END = 's4-01-mayong-kelontong';

DELETE FROM coverage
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
    SELECT 1 FROM jobs WHERE jobs.coverage_id = coverage.id
  );

DELETE FROM categories
WHERE slug = 'runner-s4-01-fixture'
  AND NOT EXISTS (
    SELECT 1 FROM coverage
    WHERE coverage.category_id = categories.id
  );

COMMIT;

SELECT
  jobs.id,
  jobs.status,
  jobs.error
FROM jobs
WHERE CASE
  WHEN json_valid(payload_json)
  THEN json_extract(payload_json, '$.fixture_id')
END = 's4-01-mayong-kelontong';
