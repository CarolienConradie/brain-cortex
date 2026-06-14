#!/usr/bin/env bash
# Brain Cortex — analysis runner.
# Activates the local venv (creating it on first run), optionally pulls every
# user's sessions from Firestore, then runs the improvement analysis. No need to
# remember the activate/deactivate dance.
#
#   ./run.sh                      analyse ./export.csv (your in-app export)
#   ./run.sh data.csv             analyse a specific CSV
#   ./run.sh --key sa.json        pull cloud sessions -> export.csv, then analyse
#   ./run.sh --key sa.json all.csv   ...writing to a named file
#
set -euo pipefail
cd "$(dirname "$0")"

VENV=".venv"
PY="$VENV/bin/python"

# First run: create the isolated env and install deps (keeps your base env clean).
if [ ! -x "$PY" ]; then
  echo "First run — setting up the analysis venv..."
  python3 -m venv "$VENV"
  "$VENV/bin/pip" install -q --upgrade pip
  "$VENV/bin/pip" install -q firebase-admin pandas numpy matplotlib
fi

CSV="export.csv"

if [ "${1:-}" = "--key" ]; then
  KEY="${2:?Usage: ./run.sh --key <serviceAccount.json> [out.csv]}"
  CSV="${3:-export.csv}"
  echo "Pulling sessions from Firestore -> $CSV"
  "$PY" pull_sessions.py --key "$KEY" --out "$CSV"
elif [ -n "${1:-}" ]; then
  CSV="$1"
fi

if [ ! -f "$CSV" ]; then
  echo "No '$CSV' found."
  echo "  • Export from the app (Profile -> Training Data -> Export CSV), or"
  echo "  • pull from the cloud:  ./run.sh --key <serviceAccount.json>"
  exit 1
fi

echo "Analysing $CSV ..."
"$PY" analyze_improvement.py "$CSV"
