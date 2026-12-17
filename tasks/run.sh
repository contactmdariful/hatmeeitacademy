#!/usr/bin/env bash
set -u
APP="$HOME/hatmee_app"
echo "server time: $(date '+%F %T %Z')"
n=0; from=0
for f in "$APP"/storage/logs/*.log; do
  [ -f "$f" ] || continue
  c=$(grep -c 'Handlers\\\\\?Cms. not found\|Handlers\\Cms" not found' "$f"); n=$((n+c))
  grep 'Cms" not found\|Cms\\" not found' "$f" | grep -o '^\[[0-9: -]*\]' | sed 's/^/seen at /'
  a=$(grep -A40 'Cms" not found\|Cms\\" not found' "$f" | grep -c 'apply-course-page.php'); from=$((from+a))
done
echo "log matches: $n | stack lines pointing to my one-time script: $from"
echo "wrong name in app code: $(grep -rlF 'App\Rpc\Handlers\Cms' "$APP/app" "$APP/routes" "$APP/bootstrap/app.php" 2>/dev/null | wc -l) files"
echo "one-time script still on server: $(ls "$APP"/storage/app/private/backups/*.php 2>/dev/null | wc -l)"
for p in / /courses /courses/all-in-one-practical-business-growth-course /checkout/all-in-one-practical-business-growth-course /login /admin; do echo "$p $(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "https://hatmeeitacademy.com$p")"; done
