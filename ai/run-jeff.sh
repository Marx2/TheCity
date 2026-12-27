#!/usr/bin/env bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
# Starts the Jeff decision server (open JEV) for TheCity on 127.0.0.1:8013.
# Needs ~10 GB of free (unified) memory – stop ComfyUI first if necessary.
cd $ROOT/ai || exit 1
source jeff-venv/bin/activate
export HF_HUB_OFFLINE=1
echo "[$(date -Is)] Jeff starting" >> jeff.log
exec jeff-serve $ROOT/ai/models/Jeff-1.1-Qwen-4B --host 127.0.0.1 --port 8013 --commit off --compile \
  --ready-file $ROOT/ai/jeff.ready ${JEFF_EXTRA_ARGS:-} >> jeff.log 2>&1
