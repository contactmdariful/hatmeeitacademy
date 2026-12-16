#!/usr/bin/env bash
# Read the result of the Node.js survival probe (timings only).
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
D="$HOME/hatmee_app/storage/app/private/wa-probe"
cat "$D/beat.log" 2>/dev/null || echo "no log"
pgrep -u "$(id -u)" -f "wa-probe/probe.cjs" >/dev/null && echo "process: still running" || echo "process: not running"
echo "== task end"
