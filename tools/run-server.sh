#!/usr/bin/env bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
# Starts the TheCity server and restarts it after a crash.
cd $ROOT || exit 1
while true; do
  echo "[$(date -Is)] server starting" >> server.log
  "$HOME/.bun/bin/bun" run server/main.ts >> server.log 2>&1
  echo "[$(date -Is)] server exited (code $?), restarting in 5 s" >> server.log
  sleep 5
done
