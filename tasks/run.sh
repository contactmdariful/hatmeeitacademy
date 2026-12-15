#!/usr/bin/env bash
set -uo pipefail
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
APP="$HOME/hatmee_app"
echo "== task start $(date -u +%FT%TZ)"
cd "$APP" || { echo "app folder missing"; exit 1; }
$PHP artisan hatmee:import-supabase --verify-only 2>&1 | grep -E "MISMATCH|DO NOT|ALL TABLES"
$PHP artisan hatmee:smoke 2>&1 | cut -c1-230
echo "== task end"
