# Brain Cortex: analysis

Turn your training data into an answer to *"is this actually helping?"*

## 1. Get the data

**One device (just you):** in the app, **Profile → Training Data → Export CSV** (or JSON). Share it to yourself (AirDrop / Files / email) and save it next to this folder, e.g. `analysis/export.csv`.

**Multiple users (centralised):** opted-in users' sessions are written to the Firestore `sessions` collection (one immutable doc per session). Pull them all into one CSV with the Admin SDK:

```bash
pip install firebase-admin
# Firebase console → Project settings → Service accounts → Generate new private key
python pull_sessions.py --key /path/to/serviceAccount.json --out export.csv
```

This produces the **same per-question schema** below, plus a `user_id` column, so the analysis works unchanged, and you can also slice per user (`df.groupby('user_id')`). Two requirements: each user must opt in (**Profile → Contribute to research**), and the [Firestore rules](../firestore.rules) must be published. **Never commit the service-account key** (`analysis/*.json` is git-ignored).

**Prefer SQL?** Stream `sessions` straight into BigQuery and query it with the ready-made statements in [`bigquery.sql`](./bigquery.sql). Setup is in [BIGQUERY.md](./BIGQUERY.md).

The CSV is **one row per question** with its session context, tidy for pandas.

| column | meaning |
|---|---|
| `session_id` | groups questions into a session |
| `completed_at`, `date`, `hour_of_day`, `day_of_week` | when |
| `source` | `workout` / `train` / `coach` / `baseline` (calibration) / `puzzle` (daily puzzle) / `benchmark` (weekly fixed check-in) |
| `domain`, `exercise_type`, `interaction` | what was trained |
| `start_difficulty`, `q_difficulty` | the session's tier, and the tier of the level each question was asked at. In a Mix or a Marathon logged before 22 December 2026 it can be a live tier that moved during play instead |
| `is_correct`, `response_time_ms`, `par_time_ms`, `points_earned` | per-answer outcome. `response_time_ms` is the true time taken (no limit); `par_time_ms` is the reference time used to scale speed points (0 for untimed baseline/puzzle) |
| `session_accuracy`, `session_score` | session-level summaries |

## 2. Run the analysis

Easiest: the runner sets up an isolated venv on first use (keeping your base Python clean) and does everything:

```bash
cd analysis
./run.sh                      # analyse ./export.csv
./run.sh --key sa.json        # pull all users from the cloud, then analyse
```

Or manually, in your own environment:

```bash
pip install pandas numpy matplotlib
python analyze_improvement.py export.csv
```

It prints a per-domain improvement table and writes plots to `analysis/plots/`.

## 3. How to read it (important)

The app **adaptively holds your accuracy near ~80%**: it makes things harder when you're doing well and easier when you struggle. So:

> **Don't expect accuracy to climb.** It's pinned ~flat *by design.* Real improvement shows up as **difficulty rising** and **response time falling** at that same accuracy.

The report's verdict uses exactly that: a domain is "improving" if the difficulty you sustain trends **up** and/or your correct-answer response time trends **down**.

**The cleanest signal: `source=benchmark`.** The **weekly check-in** runs a *fixed* task per domain at a *fixed* difficulty, so it has none of the adaptive-difficulty confound. Response time on the benchmark, week over week, is the most honest answer to "am I getting faster?", so the analysis reports it separately as the gold series.

**Where baseline & puzzle fit:** your one-time **baseline calibration** (`source=baseline`) is session #1 for each domain: the anchor your later sessions are measured against. It's untimed and always at the easiest tier, so treat its response time as a careful "thinking time", not a speed score. The **Puzzle of the Day** (`source=puzzle`) is a short timed set of hard reasoning puzzles; it's pulled out of the learning curve (always-hard, special format) and reported on its own as accuracy.

## What you can (and can't) conclude

- ✅ **Within-task learning**: "I'm measurably faster/handling harder items on *these games*." Fully supported by this data.
- ✅ **Retention**: performance after gaps (compare sessions before/after a break).
- ✅ **Cohort patterns** *(with multiple users)*: average learning curves, who improves fastest, how it varies by time-of-day. More users tightens the estimates and lets you see between-person variation.
- ❌ **Far transfer**: "I'm generally smarter." *Not* provable even with many users from self-tracking alone; that needs a controlled study with a non-training control group. (This is the well-known brain-training caveat; be honest about it in any write-up.)

## Ideas to extend

- **Per-user then pooled**: `groupby('user_id')` for individual curves, then average the per-user slopes. That's more honest than pooling all rows (which over-weights heavy users).
- **Control for difficulty properly**: regress `response_time_ms ~ q_difficulty_rank + session_ordinal` (e.g. with `statsmodels`). The session coefficient is your speed gain *holding difficulty fixed*.
- **Item difficulty**: `groupby('prompt')['is_correct'].mean()` to find your hardest items. Sessions logged before 22 December 2026 stored only the instruction for some exercises (every times-table question reads `What is`), so leave those out or tell items apart by `correct_answer`.
- **Time-of-day**: `groupby('hour_of_day')` accuracy/RT: when are you sharpest?
- **Forgetting curve**: gap (days since last session) vs next-session performance.
