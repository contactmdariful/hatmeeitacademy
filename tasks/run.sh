#!/usr/bin/env bash
set -uo pipefail
cd "$HOME/hatmee_app" || exit 1
echo "== task start $(date -u +%FT%TZ)"
grep -E "^\[20[0-9-]+ [0-9:]+\] production.ERROR" storage/logs/laravel*.log 2>/dev/null | tail -8 | cut -c1-420
echo "== task end"
