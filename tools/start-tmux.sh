#!/usr/bin/env bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
# Starts the server in the tmux session "thecity-sim" unless it is already running.
tmux has-session -t thecity-sim 2>/dev/null || tmux new-session -d -s thecity-sim $ROOT/tools/run-server.sh
# [Village dialogue] distilled dialogue model
tmux has-session -t thecity-dorf 2>/dev/null || tmux new-session -d -s thecity-dorf $ROOT/ai/run-dorf.sh
