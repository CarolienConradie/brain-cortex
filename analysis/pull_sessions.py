#!/usr/bin/env python3
"""
Pull every user's session log from Firestore into one tidy CSV.

This is the *multi-user* counterpart to the in-app export: instead of one
device's data, it reads the whole `sessions` collection with the Firebase Admin
SDK (which bypasses security rules) and flattens it to the SAME per-question
schema `analyze_improvement.py` already understands — plus a `user_id` column,
so you can analyse per user AND across the cohort.

Setup (one time):
    pip install firebase-admin
    # Firebase console → Project settings → Service accounts → Generate new
    # private key. Save the JSON somewhere private. DO NOT commit it.

Usage:
    python pull_sessions.py --key /path/to/serviceAccount.json --out export.csv

Then:
    python analyze_improvement.py export.csv
"""

import argparse
import csv
import sys

# Same columns as the app's CSV export, with user_id added up front.
COLUMNS = [
    "user_id", "session_id", "started_at", "completed_at", "date", "hour_of_day",
    "day_of_week", "source", "exercise_type", "domain", "interaction",
    "start_difficulty", "session_accuracy", "session_score", "q_index",
    "q_difficulty", "prompt", "correct_answer", "user_answer", "is_correct",
    "response_time_ms", "par_time_ms", "points_earned",
]


def rows_from_session(doc: dict):
    """Flatten one session document into one row per question."""
    base = {
        "user_id": doc.get("userId", ""),
        "session_id": doc.get("id", ""),
        "started_at": doc.get("startedAt", ""),
        "completed_at": doc.get("completedAt", ""),
        "date": doc.get("date", ""),
        "hour_of_day": doc.get("hourOfDay", ""),
        "day_of_week": doc.get("dayOfWeek", ""),
        "source": doc.get("source", ""),
        "exercise_type": doc.get("exerciseType", ""),
        "domain": doc.get("domain", ""),
        "interaction": doc.get("interaction", ""),
        "start_difficulty": doc.get("startDifficulty", ""),
        "session_accuracy": doc.get("accuracy", ""),
        "session_score": doc.get("totalScore", ""),
    }
    for q in doc.get("questions", []):
        yield {
            **base,
            "q_index": q.get("index", ""),
            "q_difficulty": q.get("difficulty", ""),
            "prompt": q.get("prompt", ""),
            "correct_answer": q.get("correctAnswer", ""),
            "user_answer": q.get("userAnswer", ""),
            "is_correct": 1 if q.get("isCorrect") else 0,
            "response_time_ms": q.get("responseTimeMs", ""),
            "par_time_ms": q.get("parTimeMs", ""),
            "points_earned": q.get("pointsEarned", ""),
        }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--key", required=True, help="path to a Firebase service-account JSON")
    ap.add_argument("--out", default="export.csv", help="output CSV path")
    args = ap.parse_args()

    try:
        import firebase_admin
        from firebase_admin import credentials, firestore
    except ImportError:
        sys.exit("firebase-admin not installed — run: pip install firebase-admin")

    firebase_admin.initialize_app(credentials.Certificate(args.key))
    db = firestore.client()

    sessions = 0
    questions = 0
    users = set()
    with open(args.out, "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS)
        writer.writeheader()
        for snap in db.collection("sessions").stream():
            doc = snap.to_dict() or {}
            sessions += 1
            users.add(doc.get("userId", ""))
            for row in rows_from_session(doc):
                writer.writerow(row)
                questions += 1

    print(f"Wrote {args.out}: {sessions} sessions · {questions} questions · {len(users)} users")
    if sessions == 0:
        print("No sessions found — check the service account points at the right project,")
        print("and that users have opted in (Profile → Contribute to research).")


if __name__ == "__main__":
    main()
