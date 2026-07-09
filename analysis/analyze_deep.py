#!/usr/bin/env python3
"""
Deep analysis supplement for Brain Cortex training data.

Extends the original analyze_improvement.py with:
  1. Forgetting curve — accuracy vs days since last session
  2. Time-of-day performance heatmap
  3. Exercise-type breakdown (which games you're best/worst at)
  4. Session streak analysis (daily streaks and their effect)
  5. Retention analysis (performance before/after breaks ≥3 days)
  6. Learning rate estimation (per-domain speed of improvement)
  7. Multi-user cohort comparison (if user_id column present)
  8. Comprehensive text report

Usage:
    python analyze_deep.py export.csv [--outdir deep_plots]
"""

import argparse
import os
import sys
from datetime import datetime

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
    if "user_id" not in df.columns:
        df["user_id"] = "default"
    return df


def trend(x, y):
    x = np.asarray(x, float)
    y = np.asarray(y, float)
    m = np.isfinite(x) & np.isfinite(y)
    if m.sum() < 3:
        return float("nan"), float("nan")
    slope = np.polyfit(x[m], y[m], 1)[0]
    r = (
        float("nan")
        if np.std(x[m]) == 0 or np.std(y[m]) == 0
        else np.corrcoef(x[m], y[m])[0, 1]
    )
    return slope, r


def build_sessions(df: pd.DataFrame) -> pd.DataFrame:
    sessions = (
        df.groupby(["user_id", "session_id"])
        .agg(
            completed_at=("completed_at", "min"),
            domain=("domain", "first"),
            source=("source", "first"),
            exercise_type=("exercise_type", "first"),
            hour_of_day=("hour_of_day", "first"),
            day_of_week=("day_of_week", "first"),
            accuracy=("is_correct", "mean"),
            mean_difficulty=("q_difficulty_rank", "mean"),
            n_questions=("is_correct", "size"),
            total_score=("points_earned", "sum"),
        )
        .reset_index()
    )
    correct_rt = (
        df[df["is_correct"] == 1]
        .groupby(["user_id", "session_id"])["response_time_ms"]
        .median()
        .rename("correct_rt_ms")
    )
    sessions = sessions.merge(correct_rt, on=["user_id", "session_id"], how="left")
    sessions = sessions.sort_values(["user_id", "completed_at"]).reset_index(drop=True)
    sessions["ordinal"] = sessions.groupby("user_id").cumcount() + 1
    sessions["days_since_last"] = sessions.groupby("user_id")["completed_at"].diff().dt.days.fillna(0)
    sessions["date"] = sessions["completed_at"].dt.date
    return sessions


def compute_exercise_stats(df: pd.DataFrame) -> pd.DataFrame:
    stats = (
        df.groupby(["domain", "exercise_type"])
        .agg(
            n_questions=("is_correct", "size"),
            accuracy=("is_correct", "mean"),
            median_rt_ms=("response_time_ms", "median"),
            mean_difficulty=("q_difficulty_rank", "mean"),
            total_points=("points_earned", "sum"),
        )
        .reset_index()
    )
    stats["accuracy"] = stats["accuracy"].round(3)
    stats["median_rt_ms"] = stats["median_rt_ms"].round(0).astype(int)
    return stats


def plot_forgetting_curve(sessions: pd.DataFrame, domain: str, outdir: str) -> str:
    g = sessions[sessions["domain"] == domain].dropna(subset=["days_since_last"])
    g = g[g["days_since_last"] > 0]
    if len(g) < 5:
        return ""
    fig, ax = plt.subplots(figsize=(7, 4))
    ax.scatter(g["days_since_last"], g["accuracy"], alpha=0.5, s=30, c="#6C63FF")
    bins = np.linspace(0, min(g["days_since_last"].max(), 30), 6)
    g["bin"] = pd.cut(g["days_since_last"], bins=bins)
    binned = g.groupby("bin", observed=True).agg(acc=("accuracy", "mean"), n=("accuracy", "size"))
    if len(binned) >= 2:
        bin_centers = [(b.left + b.right) / 2 for b in binned.index]
        ax.plot(bin_centers, binned["acc"], "r-o", linewidth=2, markersize=6, label="binned avg")
    ax.set_xlabel("Days since last session")
    ax.set_ylabel("Accuracy")
    ax.set_title(f"{domain} — forgetting curve")
    ax.legend()
    fig.tight_layout()
    path = os.path.join(outdir, f"forgetting_{domain}.png")
    fig.savefig(path, dpi=120)
    plt.close(fig)
    return path


def plot_time_of_day(sessions: pd.DataFrame, outdir: str) -> str:
    tod = sessions.groupby("hour_of_day").agg(
        accuracy=("accuracy", "mean"),
        rt=("correct_rt_ms", "median"),
        n=("accuracy", "size"),
    ).reset_index()
    if len(tod) < 2:
        return ""
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4))
    ax1.bar(tod["hour_of_day"], tod["accuracy"], color="#34C759", alpha=0.7, width=0.8)
    ax1.set_xlabel("Hour of day")
    ax1.set_ylabel("Accuracy")
    ax1.set_title("Accuracy by time of day")
    ax1.set_xticks(range(0, 24, 2))
    ax2.bar(tod["hour_of_day"], tod["rt"] / 1000, color="#FF9F0A", alpha=0.7, width=0.8)
    ax2.set_xlabel("Hour of day")
    ax2.set_ylabel("Median response time (s)")
    ax2.set_title("Response time by time of day")
    ax2.set_xticks(range(0, 24, 2))
    fig.tight_layout()
    path = os.path.join(outdir, "time_of_day.png")
    fig.savefig(path, dpi=120)
    plt.close(fig)
    return path


def plot_day_of_week(sessions: pd.DataFrame, outdir: str) -> str:
    dow = sessions.groupby("day_of_week").agg(
        accuracy=("accuracy", "mean"),
        rt=("correct_rt_ms", "median"),
        n=("accuracy", "size"),
    ).reset_index()
    if len(dow) < 2:
        return ""
    labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10, 4))
    colors_bar = ["#6C63FF"] * 7
    ax1.bar(dow["day_of_week"], dow["accuracy"], color=colors_bar, alpha=0.7, width=0.6)
    ax1.set_xticks(range(7))
    ax1.set_xticklabels(labels)
    ax1.set_ylabel("Accuracy")
    ax1.set_title("Accuracy by day of week")
    ax2.bar(dow["day_of_week"], dow["rt"] / 1000, color="#FF9F0A", alpha=0.7, width=0.6)
    ax2.set_xticks(range(7))
    ax2.set_xticklabels(labels)
    ax2.set_ylabel("Median response time (s)")
    ax2.set_title("Response time by day of week")
    fig.tight_layout()
    path = os.path.join(outdir, "day_of_week.png")
    fig.savefig(path, dpi=120)
    plt.close(fig)
    return path


def plot_exercise_heatmap(stats: pd.DataFrame, outdir: str) -> str:
    if stats.empty:
        return ""
    pivot = stats.pivot_table(
        index="exercise_type", columns="domain", values="accuracy", aggfunc="mean"
    )
    fig, ax = plt.subplots(figsize=(10, max(6, len(pivot) * 0.4)))
    im = ax.imshow(pivot, cmap="RdYlGn", aspect="auto", vmin=0.4, vmax=0.95)
    ax.set_xticks(range(len(pivot.columns)))
    ax.set_xticklabels(pivot.columns, rotation=45, ha="right")
    ax.set_yticks(range(len(pivot.index)))
    ax.set_yticklabels(pivot.index)
    ax.set_title("Accuracy by exercise type × domain", fontsize=12, weight="bold")
    for i in range(len(pivot.index)):
        for j in range(len(pivot.columns)):
            v = pivot.iloc[i, j]
            if not np.isnan(v):
                ax.text(j, i, f"{v:.0%}", ha="center", va="center", fontsize=9, color="black" if 0.4 < v < 0.85 else "white")
    fig.colorbar(im, ax=ax, fraction=0.04, pad=0.02)
    fig.tight_layout()
    path = os.path.join(outdir, "exercise_heatmap.png")
    fig.savefig(path, dpi=120)
    plt.close(fig)
    return path


def plot_streak_analysis(sessions: pd.DataFrame, outdir: str) -> str:
    sessions = sessions.copy()
    sessions["date"] = pd.to_datetime(sessions["date"])
    daily = sessions.sort_values("date").groupby(["user_id", "date"]).agg(
        accuracy=("accuracy", "mean"),
        n_sessions=("session_id", "nunique"),
    ).reset_index()
    daily["streak"] = daily.groupby("user_id")["date"].transform(
        lambda s: s.diff().dt.days.ne(1).cumsum()
    )
    streak_stats = daily.groupby("streak").agg(
        days=("date", "count"),
        accuracy=("accuracy", "mean"),
    ).reset_index()
    if len(streak_stats) < 2:
        return ""
    fig, ax = plt.subplots(figsize=(8, 4))
    ax.scatter(streak_stats["days"], streak_stats["accuracy"], alpha=0.5, s=40, c="#6C63FF")
    if len(streak_stats) >= 3:
        s, _ = trend(streak_stats["days"], streak_stats["accuracy"])
        if np.isfinite(s):
            xs = np.array([streak_stats["days"].min(), streak_stats["days"].max()])
            b = np.polyfit(streak_stats["days"], streak_stats["accuracy"].astype(float), 1)
            ax.plot(xs, np.polyval(b, xs), "r--", lw=2, label=f"slope={s:+.4f}/day")
            ax.legend()
    ax.set_xlabel("Streak length (days)")
    ax.set_ylabel("Avg accuracy during streak")
    ax.set_title("Does longer training streaks improve accuracy?")
    fig.tight_layout()
    path = os.path.join(outdir, "streak_analysis.png")
    fig.savefig(path, dpi=120)
    plt.close(fig)
    return path


def plot_retention_analysis(sessions: pd.DataFrame, domain: str, outdir: str) -> str:
    g = sessions[sessions["domain"] == domain].copy()
    g["prev_date"] = g.groupby("user_id")["completed_at"].shift(1)
    g["gap_days"] = (g["completed_at"] - g["prev_date"]).dt.days
    g = g.dropna(subset=["gap_days"])
    if len(g) < 6:
        return ""
    g["post_break"] = g["gap_days"] >= 3
    fig, ax = plt.subplots(figsize=(7, 4))
    colors = {"pre_break": "#34C759", "post_break": "#FF3B30"}
    for i, row in g.iterrows():
        label = "post_break" if row["post_break"] else "pre_break"
        ax.scatter(row["ordinal"], row["accuracy"], c=colors[label], alpha=0.5, s=25)

    if g["post_break"].any():
        pre = g[~g["post_break"]]["accuracy"].mean()
        post = g[g["post_break"]]["accuracy"].mean()
        ax.axhline(pre, color="#34C759", linestyle="--", alpha=0.8, label=f"pre-break avg={pre:.0%}")
        ax.axhline(post, color="#FF3B30", linestyle="--", alpha=0.8, label=f"post-break avg={post:.0%}")
    ax.set_xlabel("Session ordinal")
    ax.set_ylabel("Accuracy")
    ax.set_title(f"{domain} — retention after breaks (≥3 day gaps)")
    ax.legend(fontsize=9)
    fig.tight_layout()
    path = os.path.join(outdir, f"retention_{domain}.png")
    fig.savefig(path, dpi=120)
    plt.close(fig)
    return path


def report_time_of_day(sessions: pd.DataFrame) -> None:
    tod = sessions.groupby("hour_of_day").agg(
        accuracy=("accuracy", "mean"),
        rt=("correct_rt_ms", "median"),
        n=("accuracy", "size"),
    ).reset_index()
    tod = tod.sort_values("accuracy", ascending=False)
    print("\n── Time-of-day performance ──")
    print(f"{'hour':>5}  {'acc':>5}  {'RT(ms)':>7}  {'sessions':>9}")
    for _, r in tod.iterrows():
        print(f"{int(r['hour_of_day']):>5}  {r['accuracy']:.0%}  {r['rt']:>7.0f}  {int(r['n']):>9}")
    best = tod.iloc[0]
    print(f"  Best hour: {int(best['hour_of_day']):02d}:00 ({best['accuracy']:.0%} acc)")


def report_exercise_stats(stats: pd.DataFrame) -> None:
    print("\n── Exercise-type breakdown ──")
    for domain in stats["domain"].unique():
        g = stats[stats["domain"] == domain].sort_values("accuracy", ascending=False)
        print(f"  {domain}:")
        for _, r in g.iterrows():
            print(f"    {r['exercise_type']:<20} {r['accuracy']:.0%} acc  {r['median_rt_ms']:>5}ms  ({r['n_questions']} questions)")


def report_forgetting(sessions: pd.DataFrame) -> None:
    print("\n── Forgetting curve (accuracy drop vs days since last session) ──")
    for domain in sessions["domain"].unique():
        g = sessions[(sessions["domain"] == domain) & (sessions["days_since_last"] > 0)].dropna(subset=["days_since_last"])
        if len(g) < 5:
            print(f"  {domain}: insufficient data")
            continue
        slope, r = trend(g["days_since_last"], g["accuracy"])
        if np.isfinite(slope):
            print(f"  {domain}: {slope:+.4f} acc/day (r={r:.2f}) {'⬇️ drops' if slope < 0 else '➡️ flat/rise'}")
        else:
            print(f"  {domain}: too noisy to estimate")


def report_retention(sessions: pd.DataFrame) -> None:
    print("\n── Retention analysis (before vs after ≥3 day break) ──")
    for domain in sessions["domain"].unique():
        g = sessions[sessions["domain"] == domain].copy()
        g["gap_days"] = g.groupby("user_id")["completed_at"].diff().dt.days
        g = g.dropna(subset=["gap_days"])
        if len(g) < 6:
            continue
        pre = g[g["gap_days"] < 3]["accuracy"].mean()
        post = g[g["gap_days"] >= 3]["accuracy"].mean()
        print(f"  {domain}: pre-break={pre:.0%}  post-break={post:.0%}  {'↘ drop' if post < pre else '↗ stable'}")


def report_learning_rates(sessions: pd.DataFrame) -> None:
    print("\n── Learning rates (per-domain improvement) ──")
    print(f"{'domain':<12} {'sessions':>9} {'acc trend':>10} {'diff trend':>11} {'RT trend':>9}  verdict")
    print("-" * 65)
    for domain, g in sessions.groupby("domain"):
        if len(g) < 3:
            continue
        acc_s, _ = trend(g["ordinal"], g["accuracy"])
        diff_s, _ = trend(g["ordinal"], g["mean_difficulty"])
        rt_s, _ = trend(g["ordinal"], g["correct_rt_ms"])
        improving = (diff_s > 0.02) or (rt_s < -20)
        verdict = "improving" if improving else "holding"
        acc_str = f"{acc_s:+.4f}" if np.isfinite(acc_s) else "—"
        diff_str = f"{diff_s:+.4f}" if np.isfinite(diff_s) else "—"
        rt_str = f"{rt_s:+.0f}" if np.isfinite(rt_s) else "—"
        print(f"{domain:<12} {len(g):>9} {acc_str:>10} {diff_str:>11} {rt_str:>9}  {verdict}")


def plot_multi_user_comparison(sessions: pd.DataFrame, outdir: str) -> str:
    users = sessions[sessions["user_id"] != "default"]
    if users["user_id"].nunique() < 2:
        return ""
    per_user = users.groupby("user_id").agg(
        sessions=("session_id", "nunique"),
        avg_acc=("accuracy", "mean"),
        avg_rt=("correct_rt_ms", "median"),
    ).reset_index()
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4))
    ax1.barh(range(len(per_user)), per_user["avg_acc"], color="#6C63FF")
    ax1.set_yticks(range(len(per_user)))
    ax1.set_yticklabels(per_user["user_id"])
    ax1.set_xlabel("Avg accuracy")
    ax1.set_title("Per-user accuracy")
    ax2.barh(range(len(per_user)), per_user["avg_rt"] / 1000, color="#FF9F0A")
    ax2.set_yticks(range(len(per_user)))
    ax2.set_yticklabels(per_user["user_id"])
    ax2.set_xlabel("Median response time (s)")
    ax2.set_title("Per-user speed")
    fig.tight_layout()
    path = os.path.join(outdir, "multi_user_comparison.png")
    fig.savefig(path, dpi=120)
    plt.close(fig)
    return path


def report_multi_user(orig_df: pd.DataFrame, sessions: pd.DataFrame) -> None:
    users = sessions[sessions["user_id"] != "default"]
    if users["user_id"].nunique() < 2:
        return
    print("\n── Cohort comparison ──")
    per_user = users.groupby("user_id").agg(
        sessions=("session_id", "nunique"),
        questions=("n_questions", "sum"),
        avg_acc=("accuracy", "mean"),
        avg_rt=("correct_rt_ms", "median"),
    ).reset_index()
    print(f"{'user_id':<10} {'sessions':>9} {'questions':>10} {'avg_acc':>8} {'avg_RT(ms)':>10}")
    for _, r in per_user.iterrows():
        print(f"{r['user_id']:<10} {int(r['sessions']):>9} {int(r['questions']):>10} {r['avg_acc']:.0%}  {r['avg_rt']:>8.0f}")
    print(f"\n  Cohort avg accuracy: {per_user['avg_acc'].mean():.0%} ± {per_user['avg_acc'].std():.0%}")
    print(f"  Cohort avg response time: {per_user['avg_rt'].mean():.0f}ms")


def main() -> None:
    ap = argparse.ArgumentParser(description="Deep brain-training analysis")
    ap.add_argument("csv", help="per-question CSV exported from the app")
    ap.add_argument("--outdir", default="deep_plots", help="where to save plots")
    args = ap.parse_args()

    df = load(args.csv)
    if df.empty:
        print("No rows in the CSV.")
        sys.exit(1)

    os.makedirs(args.outdir, exist_ok=True)
    sessions = build_sessions(df)

    timed = sessions[sessions["source"].isin(["workout", "train", "coach", "benchmark"])].copy()
    timed["ordinal"] = timed.groupby("user_id").cumcount() + 1

    # Summary header
    print(f"Deep Analysis — {len(sessions)} sessions, {len(df)} questions, {sessions['user_id'].nunique()} user(s)")
    print(f"Range: {sessions['completed_at'].min():%Y-%m-%d} → {sessions['completed_at'].max():%Y-%m-%d}")

    # 1. Learning rates
    report_learning_rates(timed)

    # 2. Exercise-type breakdown
    stats = compute_exercise_stats(df)
    report_exercise_stats(stats)

    # 3. Time-of-day
    report_time_of_day(timed)

    # 4. Forgetting curve
    report_forgetting(timed)

    # 5. Retention
    report_retention(timed)

    # 6. Multi-user
    report_multi_user(df, sessions)

    # Plots
    print(f"\n── Writing deep plots to {args.outdir}/ ──")
    paths = []
    for domain in timed["domain"].unique():
        p = plot_forgetting_curve(timed, domain, args.outdir)
        if p:
            paths.append(p)
            print(f"  wrote {p}")
        p = plot_retention_analysis(timed, domain, args.outdir)
        if p:
            paths.append(p)
            print(f"  wrote {p}")

    p = plot_time_of_day(timed, args.outdir)
    if p:
        paths.append(p)
        print(f"  wrote {p}")

    p = plot_day_of_week(timed, args.outdir)
    if p:
        paths.append(p)
        print(f"  wrote {p}")

    p = plot_exercise_heatmap(stats, args.outdir)
    if p:
        paths.append(p)
        print(f"  wrote {p}")

    p = plot_streak_analysis(sessions, args.outdir)
    if p:
        paths.append(p)
        print(f"  wrote {p}")

    p = plot_multi_user_comparison(sessions, args.outdir)
    if p:
        paths.append(p)
        print(f"  wrote {p}")

    print(f"\nDone — {len(paths)} plots in {args.outdir}/")


if __name__ == "__main__":
    main()
