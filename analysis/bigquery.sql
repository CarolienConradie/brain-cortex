-- Brain Cortex — BigQuery analytics
-- ---------------------------------------------------------------------------
-- These run against the view the "Stream Firestore to BigQuery" extension
-- creates from the `sessions` collection (see BIGQUERY.md to enable it).
-- Replace `PROJECT` and the dataset name `brain_cortex` to match your setup.
--
-- The extension stores each session document as one row whose `data` column is
-- the document JSON. We parse it with JSON_VALUE / JSON_QUERY_ARRAY. The
-- `_latest` view already de-duplicates to the current version of each doc.

-- A tidy, reusable "sessions" CTE you can paste in front of any query below.
WITH sessions AS (
  SELECT
    JSON_VALUE(data, '$.userId')                          AS user_id,
    document_id                                           AS session_id,
    JSON_VALUE(data, '$.source')                         AS source,
    JSON_VALUE(data, '$.domain')                         AS domain,
    JSON_VALUE(data, '$.exerciseType')                   AS exercise_type,
    JSON_VALUE(data, '$.startDifficulty')                AS difficulty,
    JSON_VALUE(data, '$.date')                           AS date,
    TIMESTAMP(JSON_VALUE(data, '$.completedAt'))         AS completed_at,
    CAST(JSON_VALUE(data, '$.accuracy') AS FLOAT64)      AS accuracy,
    CAST(JSON_VALUE(data, '$.avgResponseTimeMs') AS INT64) AS avg_rt_ms,
    CAST(JSON_VALUE(data, '$.totalScore') AS INT64)      AS total_score,
    CAST(JSON_VALUE(data, '$.questionCount') AS INT64)   AS question_count
  FROM `PROJECT.brain_cortex.sessions_raw_latest`
  WHERE data IS NOT NULL
)

-- 1) Weekly check-in trend (the clean signal): benchmark RT per user × domain.
SELECT user_id, domain,
       COUNT(*)                              AS checks,
       MIN(completed_at)                     AS first_check,
       MAX(completed_at)                     AS last_check,
       ROUND(AVG(avg_rt_ms))                 AS mean_rt_ms
FROM sessions
WHERE source = 'benchmark'
GROUP BY user_id, domain
ORDER BY user_id, domain;

-- 2) Per-user learning curve — gameplay RT over session ordinal (per domain).
--    Negative slope of avg_rt_ms vs ordinal = getting faster.
-- SELECT user_id, domain, completed_at, avg_rt_ms, accuracy,
--        ROW_NUMBER() OVER (PARTITION BY user_id, domain ORDER BY completed_at) AS ordinal
-- FROM sessions
-- WHERE source IN ('workout', 'train', 'coach')
-- ORDER BY user_id, domain, ordinal;

-- 3) Cohort summary — average accuracy & speed by domain across all users.
-- SELECT domain,
--        COUNT(DISTINCT user_id)  AS users,
--        COUNT(*)                 AS sessions,
--        ROUND(AVG(accuracy), 3)  AS mean_accuracy,
--        ROUND(AVG(avg_rt_ms))    AS mean_rt_ms
-- FROM sessions
-- WHERE source IN ('workout', 'train', 'coach')
-- GROUP BY domain
-- ORDER BY domain;

-- 4) Per-question drill — accuracy by item (UNNEST the questions array).
-- SELECT
--   JSON_VALUE(q, '$.prompt')                          AS prompt,
--   COUNT(*)                                           AS attempts,
--   ROUND(AVG(CAST(JSON_VALUE(q, '$.isCorrect') AS BOOL) IS TRUE), 3) AS accuracy,
--   APPROX_QUANTILES(CAST(JSON_VALUE(q, '$.responseTimeMs') AS INT64), 2)[OFFSET(1)] AS median_rt_ms
-- FROM `PROJECT.brain_cortex.sessions_raw_latest`,
--   UNNEST(JSON_QUERY_ARRAY(data, '$.questions')) AS q
-- GROUP BY prompt
-- ORDER BY attempts DESC
-- LIMIT 50;
