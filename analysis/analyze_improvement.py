#!/usr/bin/env python3
"""
Brain Cortex — n=1 improvement analysis.

Usage:
    python analyze_improvement.py export.csv [--outdir plots]

Loads the per-question CSV exported from the app (Profile → Training Data →
Export CSV) and reports whether you're actually improving — accounting for the
adaptive difficulty engine.

THE KEY IDEA
------------
The app keeps you near ~80% accuracy on purpose (it raises/lowers difficulty to
match your skill). So **raw accuracy is a bad improvement signal here — it's held
roughly flat by design.** Real improvement shows up as:
  • the DIFFICULTY you can sustain rising over time, and
  • your RESPONSE TIME (on correct answers) falling over time.
This script measures all three so you can see the real picture.
"""

import argparse
import os
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

DIFF_RANK = {"beginner": 0, "easy": 1, "medium": 2, "hard": 3}


def load(path: str) -> pd.DataFrame:
    df = pd.read_csv(path)
    df["completed_at"] = pd.to_datetime(df["completed_at"], errors="coerce")
    df["q_difficulty_rank"] = df["q_difficulty"].map(DIFF_RANK)
    return df


def trend(x, y):
    """Least-squares slope + Pearson r (NaN if too little data)."""
    x = np.asarray(x, float)
    y = np.asarray(y, float)
    m = np.isfinite(x) & np.isfinite(y)
    if m.sum() < 3:
        return float("nan"), float("nan")
    slope = np.polyfit(x[m], y[m], 1)[0]
    # corrcoef divides by the standard deviation, so a flat series (e.g. accuracy
    # held constant by the adaptive engine) would warn + return NaN. Skip it.
    r = float("nan") if np.std(x[m]) == 0 or np.std(y[m]) == 0 else np.corrcoef(x[m], y[m])[0, 1]
    return slope, r


def build_sessions(df: pd.DataFrame) -> pd.DataFrame:
    sessions = (
        df.groupby("session_id")
        .agg(
            completed_at=("completed_at", "min"),
            domain=("domain", "first"),
            source=("source", "first"),
            hour_of_day=("hour_of_day", "first"),
            accuracy=("is_correct", "mean"),
            mean_difficulty=("q_difficulty_rank", "mean"),
            n_questions=("is_correct", "size"),
        )
        .reset_index()
    )
    correct_rt = (
        df[df["is_correct"] == 1]
        .groupby("session_id")["response_time_ms"]
        .median()
        .rename("correct_rt_ms")
    )
    sessions = sessions.merge(correct_rt, on="session_id", how="left")
    sessions = sessions.sort_values("completed_at").reset_index(drop=True)
    return sessions


def report(sessions: pd.DataFrame) -> None:
    print("\n================  BRAIN CORTEX — IMPROVEMENT REPORT  ================\n")
    print(f"Sessions: {len(sessions)}   "
          f"Range: {sessions['completed_at'].min():%Y-%m-%d} → {sessions['completed_at'].max():%Y-%m-%d}\n")

    print(f"{'domain':<11}{'n':>4}{'acc Δ/ses':>11}{'diff Δ/ses':>12}{'RT Δ/ses(ms)':>14}   verdict")
    print("-" * 72)
    for domain, g in sessions.groupby("domain"):
        if len(g) < 3:
            print(f"{domain:<11}{len(g):>4}   (need ≥3 sessions to assess)")
            continue
        acc_s, _ = trend(g["ordinal"], g["accuracy"])
        diff_s, _ = trend(g["ordinal"], g["mean_difficulty"])
        rt_s, _ = trend(g["ordinal"], g["correct_rt_ms"])

        improving = (diff_s > 0.02) or (rt_s < -20)
        verdict = "improving ✅" if improving else "holding / noisy"
        print(f"{domain:<11}{len(g):>4}{acc_s:>+11.3f}{diff_s:>+12.3f}{rt_s:>+14.0f}   {verdict}")

    print("\nReading it: accuracy is held ~flat by the adaptive engine, so look at")
    print("difficulty (should rise) and response time (should fall). Those moving in")
    print("the right direction = genuine skill gains.")
    print("(Session #1 per domain is your untimed baseline calibration — the anchor.)\n")
    print("Caveat: this is within-task improvement on these specific games (and n=1).")
    print("It does NOT prove general/'far-transfer' cognitive gains — that needs a")
    print("controlled study.\n")


def report_puzzle(puzzle: pd.DataFrame) -> None:
    """Puzzle of the Day = a short timed set of hard reasoning items; on its own."""
    if puzzle.empty:
        return
    p = puzzle.sort_values("completed_at").reset_index(drop=True)
    acc = p["accuracy"].mean()  # mean accuracy across puzzle attempts
    print("Puzzle of the Day")
    print("-" * 40)
    print(f"  attempts: {len(p)}   avg accuracy: {acc:.0%}")
    if len(p) >= 3:
        rt = p["correct_rt_ms"].dropna()
        if len(rt) >= 3:
            slope, _ = trend(range(len(rt)), rt)
            print(f"  solve-time trend: {slope:+.0f} ms/puzzle (negative = faster)")
    print()


def report_benchmark(bench: pd.DataFrame) -> None:
    """Weekly check-in = a FIXED task per domain at fixed difficulty. Because it
    never changes, response time over time is the cleanest 'am I improving?'
    signal — no adaptive-difficulty confound."""
    if bench.empty:
        return
    print("Weekly check-in (fixed benchmark — the clean comparable signal)")
    print("-" * 60)
    print(f"{'domain':<11}{'checks':>7}{'latest':>9}{'RT Δ/check (ms)':>17}")
    for domain, g in bench.groupby("domain"):
        g = g.sort_values("completed_at")
        rt = g["correct_rt_ms"]
        latest = rt.dropna()
        latest_str = f"{latest.iloc[-1] / 1000:.1f}s" if len(latest) else "—"
        slope, _ = trend(range(len(g)), rt) if len(g) >= 3 else (float("nan"), 0)
        slope_str = f"{slope:+.0f}" if slope == slope else "—"
        print(f"{domain:<11}{len(g):>7}{latest_str:>9}{slope_str:>17}")
    print("  (negative RT slope = faster on the same fixed task = real improvement)\n")


def plot_domains(sessions: pd.DataFrame, outdir: str) -> None:
    os.makedirs(outdir, exist_ok=True)
    for domain, g in sessions.groupby("domain"):
        if len(g) < 3:
            continue
        fig, ax = plt.subplots(1, 3, figsize=(13, 3.6))
        fig.suptitle(f"{domain} — {len(g)} sessions", fontsize=13, weight="bold")
        for a, col, title, color in [
            (ax[0], "accuracy", "Accuracy (held ~flat by design)", "#34C759"),
            (ax[1], "mean_difficulty", "Difficulty sustained ↑ = better", "#6C63FF"),
            (ax[2], "correct_rt_ms", "Response time ↓ = better", "#FF9F0A"),
        ]:
            a.scatter(g["ordinal"], g[col], s=18, color=color, alpha=0.6)
            s, _ = trend(g["ordinal"], g[col])
            if np.isfinite(s):
                xs = np.array([g["ordinal"].min(), g["ordinal"].max()], float)
                b = np.polyfit(g["ordinal"], g[col].astype(float), 1)
                a.plot(xs, np.polyval(b, xs), color=color, lw=2)
            a.set_title(title, fontsize=10)
            a.set_xlabel("session #")
        fig.tight_layout(rect=[0, 0, 1, 0.92])
        path = os.path.join(outdir, f"{domain}.png")
        fig.savefig(path, dpi=120)
        plt.close(fig)
        print(f"  wrote {path}")


def plot_fatigue(df: pd.DataFrame, outdir: str) -> None:
    # Only the timed gameplay sessions show real fatigue (baseline is untimed,
    # the puzzle is a single item).
    timed = df[df["source"].isin(["workout", "train", "coach"])]
    if timed.empty:
        return
    by_idx = timed.groupby("q_index").agg(
        accuracy=("is_correct", "mean"),
        rt=("response_time_ms", "median"),
    )
    fig, ax = plt.subplots(1, 2, figsize=(9, 3.4))
    fig.suptitle("Within-session fatigue (by question position)", fontsize=12, weight="bold")
    ax[0].plot(by_idx.index, by_idx["accuracy"], "o-", color="#34C759")
    ax[0].set_title("Accuracy by question #", fontsize=10)
    ax[1].plot(by_idx.index, by_idx["rt"], "o-", color="#FF9F0A")
    ax[1].set_title("Median response time by question #", fontsize=10)
    fig.tight_layout(rect=[0, 0, 1, 0.9])
    path = os.path.join(outdir, "fatigue.png")
    fig.savefig(path, dpi=120)
    plt.close(fig)
    print(f"  wrote {path}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("csv", help="per-question CSV exported from the app")
    ap.add_argument("--outdir", default="plots", help="where to save plots")
    args = ap.parse_args()

    df = load(args.csv)
    if df.empty:
        print("No rows in the CSV — play a few sessions and export again.")
        return
    all_sessions = build_sessions(df)

    # Pull out the special formats so they don't distort the adaptive learning
    # curve: the puzzle (timed hard-reasoning challenge) and the weekly benchmark
    # (fixed difficulty by design). Baseline stays in as each domain's session-#1
    # anchor. Both are reported on their own below.
    puzzle = all_sessions[all_sessions["source"] == "puzzle"]
    benchmark = all_sessions[all_sessions["source"] == "benchmark"]
    sessions = all_sessions[~all_sessions["source"].isin(["puzzle", "benchmark"])].copy()
    sessions["ordinal"] = sessions.groupby("domain").cumcount() + 1

    report(sessions)
    report_benchmark(benchmark)
    report_puzzle(puzzle)
    print("Writing plots…")
    plot_domains(sessions, args.outdir)
    plot_fatigue(df, args.outdir)
    print("\nDone.\n")


if __name__ == "__main__":
    main()
