#!/usr/bin/env bash
set -uo pipefail
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
APP="$HOME/hatmee_app"
echo "== task start $(date -u +%FT%TZ)"
cd "$APP" || { echo "app folder missing"; exit 1; }
echo "-- schema state"; $PHP artisan migrate:status 2>&1 | tail -6
echo "-- import data (read-only on Supabase)"
$PHP artisan hatmee:import-supabase --fresh 2>&1 | tail -150
echo "-- import storage"
$PHP artisan hatmee:import-storage 2>&1 | tail -40
echo "== task end"
