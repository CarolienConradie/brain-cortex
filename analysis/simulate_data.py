#!/usr/bin/env python3
"""
Generate realistic synthetic brain-training data for development and testing.

Produces a CSV matching the exact app export schema (one row per question)
so it can be fed directly to analyze_improvement.py and the dashboard.

Usage:
    python simulate_data.py                         # writes ./export.csv (3 months)
    python simulate_data.py --sessions 200 --users 5  # multi-user
    python simulate_data.py --out demo.csv --seed 42
"""

import argparse
import csv
import random
import sys
from datetime import datetime, timedelta

DOMAINS = {
    "speed": ["mental-math", "multiplication", "addition"],
    "memory": ["memory-sequence", "number-memory", "word-list-recall"],
    "attention": ["focus-count", "odd-symbol", "stroop"],
    "reasoning": ["pattern", "odd-one-out", "equation-fix"],
    "language": ["word-match", "spelling", "analogies", "sentence-fix"],
}
EXERCISE_TYPES = {et for d in DOMAINS.values() for et in d}
SOURCES = ["workout", "train", "coach", "baseline", "benchmark", "puzzle"]
DIFFICULTIES = ["beginner", "easy", "medium", "hard"]
DIFF_RANK = {"beginner": 0, "easy": 1, "medium": 2, "hard": 3}
INTERACTIONS = {
    "mental-math": "numeric-input", "multiplication": "numeric-input", "addition": "numeric-input",
    "memory-sequence": "sequence-recall", "number-memory": "numeric-input",
    "word-list-recall": "multiple-choice",
    "focus-count": "tap-target", "odd-symbol": "multiple-choice", "stroop": "tap-target",
    "pattern": "multiple-choice", "odd-one-out": "multiple-choice", "equation-fix": "numeric-input",
    "word-match": "multiple-choice", "spelling": "numeric-input",
    "analogies": "multiple-choice", "sentence-fix": "multiple-choice",
}


def exercise_domain(et: str) -> str:
    for domain, types in DOMAINS.items():
        if et in types:
            return domain
    return "reasoning"


def simulate_session(
    user_id: str,
    session_index: int,
    start_date: datetime,
    days_back: int,
    rng: random.Random,
) -> list[dict]:
    source = rng.choices(
        ["workout", "train", "coach", "benchmark", "puzzle"],
        weights=[40, 30, 15, 10, 5],
    )[0]

    exercise_type = rng.choice(list(EXERCISE_TYPES))
    domain = exercise_domain(exercise_type)
    interaction = INTERACTIONS[exercise_type]

    started_at = start_date - timedelta(days=days_back, hours=rng.uniform(6, 22))
    n_questions = rng.choices([5, 10, 15, 20], weights=[20, 50, 25, 5])[0]
    completed_at = started_at + timedelta(seconds=n_questions * rng.uniform(3, 12))

    start_difficulty = rng.choice(DIFFICULTIES)
    start_diff_rank = DIFF_RANK[start_difficulty]

    session_id = f"{user_id}-{int(started_at.timestamp())}-{rng.randint(1000, 9999)}"
    date_str = started_at.strftime("%Y-%m-%d")
    hour = started_at.hour
    dow = started_at.weekday()

    is_benchmark = source == "benchmark"
    is_puzzle = source == "puzzle"
    is_baseline = source == "baseline"

    questions = []
    correct_count = 0
    total_points = 0

    for qi in range(n_questions):
        if is_baseline:
            diff_rank = 0
        elif is_benchmark:
            diff_rank = 2
        elif is_puzzle:
            diff_rank = 3
        else:
            trend_bonus = min(session_index * 0.08, 1.5)
            diff_rank = max(0, min(3, int(start_diff_rank + trend_bonus + rng.gauss(0, 0.6))))

        difficulty = DIFFICULTIES[diff_rank]
        base_acc = max(0.5, 0.85 - diff_rank * 0.08 - rng.gauss(0, 0.04))
        if is_puzzle:
            base_acc = rng.uniform(0.25, 0.6)
        elif is_benchmark:
            base_acc = max(0.5, 0.75 + session_index * 0.01 + rng.gauss(0, 0.05))
        is_correct = rng.random() < base_acc

        base_par = [4000, 6000, 9000, 14000][diff_rank]
        if is_baseline:
            rt_ms = int(rng.uniform(3000, 12000))
        elif is_puzzle:
            rt_ms = int(rng.uniform(5000, 25000))
        else:
            speed_gain = session_index * 80
            rt_ms = int(max(800, base_par - speed_gain + rng.gauss(0, 1500)))

        if is_correct:
            correct_count += 1

        points = int((base_par / max(rt_ms, 1)) * 100 * (1 if is_correct else 0.2))
        total_points += points

        questions.append({
            "session_id": session_id,
            "started_at": started_at.isoformat(),
            "completed_at": completed_at.isoformat(),
            "date": date_str,
            "hour_of_day": hour,
            "day_of_week": dow,
            "source": source,
            "exercise_type": exercise_type,
            "domain": domain,
            "interaction": interaction,
            "start_difficulty": start_difficulty,
            "session_accuracy": 0,
            "session_score": 0,
            "q_index": qi,
            "q_difficulty": difficulty,
            "prompt": f"{domain}/{exercise_type}: question {qi + 1}",
            "correct_answer": f"ans_{qi}_correct",
            "user_answer": f"ans_{qi}_correct" if is_correct else f"ans_{qi}_wrong",
            "is_correct": 1 if is_correct else 0,
            "response_time_ms": rt_ms,
            "par_time_ms": base_par,
            "points_earned": points,
        })

    session_acc = correct_count / n_questions if n_questions else 0
    for q in questions:
        q["session_accuracy"] = session_acc
        q["session_score"] = total_points

    return questions


def main() -> None:
    ap = argparse.ArgumentParser(description="Generate synthetic brain-training data")
    ap.add_argument("--sessions", type=int, default=200, help="total sessions to simulate")
    ap.add_argument("--users", type=int, default=1, help="number of distinct users")
    ap.add_argument("--days", type=int, default=90, help="time span in days")
    ap.add_argument("--out", default="export.csv", help="output CSV path")
    ap.add_argument("--seed", type=int, default=42, help="random seed")
    args = ap.parse_args()

    rng = random.Random(args.seed)
    start_date = datetime.now()
    rows: list[dict] = []

    for user_i in range(args.users):
        user_id = f"user_{user_i + 1:03d}"
        n_sessions = max(3, args.sessions // args.users + rng.randint(-5, 5))
        days_spacing = sorted(rng.sample(range(1, max(2, args.days)), min(n_sessions, args.days - 1)))
        for si, db in enumerate(days_spacing):
            rows.extend(simulate_session(user_id, si, start_date, db, rng))

    if not rows:
        print("No sessions simulated — check parameters.")
        sys.exit(1)

    fields = [
        "session_id", "started_at", "completed_at", "date", "hour_of_day",
        "day_of_week", "source", "exercise_type", "domain", "interaction",
        "start_difficulty", "session_accuracy", "session_score", "q_index",
        "q_difficulty", "prompt", "correct_answer", "user_answer", "is_correct",
        "response_time_ms", "par_time_ms", "points_earned",
    ]

    with open(args.out, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)

    n_sessions = len({r["session_id"] for r in rows})
    n_domains = len({r["domain"] for r in rows})
    print(f"Wrote {args.out}: {n_sessions} sessions · {len(rows)} questions · {args.users} user(s) · {n_domains} domains")
    print(f"  Date range: {rows[0]['date']} → {rows[-1]['date']}")


if __name__ == "__main__":
    main()
