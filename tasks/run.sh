#!/usr/bin/env bash
set -uo pipefail
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
APP="$HOME/hatmee_app"
echo "== task start $(date -u +%FT%TZ)"
cd "$APP" || { echo "app folder missing"; exit 1; }
$PHP artisan hatmee:import-supabase --verify-only 2>&1 | grep -E "MISMATCH|row |DO NOT|ALL TABLES"
echo "== task end"
