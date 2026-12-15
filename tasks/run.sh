#!/usr/bin/env bash
set -uo pipefail
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
APP="$HOME/hatmee_app"
echo "== task start $(date -u +%FT%TZ)"
cd "$APP" || { echo "app folder missing"; exit 1; }
get() { grep "^$1=" .env | head -1 | cut -d= -f2- | sed 's/^"//; s/"$//'; }
# 1) Safety copy of the database before the big update (kept outside the web root).
mkdir -p storage/app/private/backups
F="storage/app/private/backups/pre-update-$(date +%Y%m%d-%H%M).sql.gz"
if command -v mysqldump >/dev/null 2>&1; then
  MYSQL_PWD="$(get DB_PASSWORD)" mysqldump -h 127.0.0.1 -u "$(get DB_USERNAME)" --single-transaction --routines "$(get DB_DATABASE)" 2>/tmp/dump.err | gzip > "$F"
  echo "backup size bytes: $(stat -c %s "$F")  (gzip test: $(gzip -t "$F" 2>&1 && echo ok))"; head -c 200 /tmp/dump.err
else echo "mysqldump not available"; fi
# 2) Scheduler cron present? (idempotent add)
LINE="* * * * * cd $APP && $PHP artisan schedule:run >> /dev/null 2>&1 # hatmee-scheduler"
CUR="$(crontab -l 2>/dev/null || true)"
echo "crontab total lines: $(printf '%s' "$CUR" | grep -c .)"
if printf '%s\n' "$CUR" | grep -q "hatmee-scheduler"; then echo "scheduler line already present"; else
  { [ -n "$CUR" ] && printf '%s\n' "$CUR"; printf '%s\n' "$LINE"; } | crontab - && echo "scheduler line added"
fi
echo "hatmee scheduler lines now: $(crontab -l 2>/dev/null | grep -c hatmee-scheduler)"
# 3) Counts before the update (numbers only)
$PHP artisan tinker --execute='echo "students=".DB::table("profiles")->count()." enrollments=".DB::table("enrollments")->count()." orders=".DB::table("orders")->count()." migrations=".DB::table("migrations")->count();' 2>&1 | tail -1
echo "== task end"
