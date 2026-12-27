#!/usr/bin/env bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
# Distilled dialogue model (Qwen3-4B q4_K_M, "dorf-dialog") served by llama-server on 127.0.0.1:8016.
# Restarts if it crashes; waits while less than 8 GB of memory is available.
cd $ROOT/ai
while true; do
  avail=$(awk '/MemAvailable/ {print int($2/1048576)}' /proc/meminfo)
  if [ "$avail" -lt 8 ]; then echo "$(date '+%F %T') only ${avail} GB free – waiting" >> dorf.log; sleep 60; continue; fi
  echo "$(date '+%F %T') starting dorf-dialog" >> dorf.log
  $ROOT/ai/distill/scripts/llama-serve.sh $ROOT/ai/distill/gguf/dorf-4b-q4_k_m.gguf 8016 >> dorf.log 2>&1
  echo "$(date '+%F %T') exited (code $?)" >> dorf.log
  sleep 10
done
