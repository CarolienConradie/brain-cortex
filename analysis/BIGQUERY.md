# BigQuery export — SQL analytics on your sessions

The Admin-SDK pull (`pull_sessions.py`) is great for pandas. If you'd rather
query everything in **SQL** (and have it stay in sync automatically), stream the
`sessions` collection into BigQuery with Firebase's official extension.

> Free-tier note: BigQuery has a generous free tier (1 TB queries + 10 GB
> storage / month). Your session data is tiny, so this stays free in practice.
> The extension itself runs on Cloud Functions (Blaze plan required — but usage
> for this volume is effectively $0).

## 1. Enable the export (one time)

Interactive install is the most robust — it explains every parameter:

```bash
firebase ext:install firebase/firestore-bigquery-export --project=YOUR_PROJECT
```

Answer the prompts:

| Prompt | Value |
|---|---|
| Collection path | `sessions` |
| Dataset ID | `brain_cortex` |
| Table ID | `sessions` |
| Dataset location | `us` (or `eu` — pick once, can't change) |
| Use wildcard column / partitioning | defaults are fine |

This creates a BigQuery dataset `brain_cortex` with:
- `sessions_raw_changelog` — every write (append-only history)
- `sessions_raw_latest` — a view of the current version of each session (query this)

New sessions stream in automatically from then on.

## 2. Backfill the sessions you already have (optional)

The extension only captures writes *after* it's installed. To import existing
documents:

```bash
npx @firebaseextensions/fs-bq-import-collection \
  --project YOUR_PROJECT \
  --source-collection-path sessions \
  --dataset brain_cortex \
  --table-name-prefix sessions
```

## 3. Query it

Open the **BigQuery console** (or use the `bq` CLI) and run the queries in
[`bigquery.sql`](./bigquery.sql) — replace `PROJECT` with your project id. They
cover the weekly-check-in trend, per-user learning curves, a cohort summary, and
a per-question drill-down.

## When to use which

- **`pull_sessions.py` → pandas/matplotlib** — quick, local, great for plots and the n=1/cohort `analyze_improvement.py` workflow.
- **BigQuery + `bigquery.sql`** — always-in-sync, scales to many users, and lets you slice with SQL window functions without exporting anything.

Both read the same `sessions` data — pick whichever fits the question.
