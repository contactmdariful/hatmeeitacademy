#!/usr/bin/env bash
set -uo pipefail
cd "$HOME/hatmee_app" || exit 1
echo "== task start $(date -u +%FT%TZ)"
ls -la storage/logs 2>&1 | tail -5
for f in storage/logs/*.log; do echo "--- $f"; grep -nE "ERROR|Exception" "$f" | tail -6 | cut -c1-380; done
echo "== task end"
