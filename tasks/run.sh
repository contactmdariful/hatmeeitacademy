#!/usr/bin/env bash
set -uo pipefail
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
APP="$HOME/hatmee_app"
echo "== task start $(date -u +%FT%TZ)"
cd "$APP" || { echo "app folder missing"; exit 1; }
# 1) Encryption key: generated on the server, stored only in ~/hatmee_app/.env, never printed.
if grep -q '^CREDENTIALS_ENCRYPTION_KEY=.\+' .env; then echo "encryption key already present"; else
  printf '\nCREDENTIALS_ENCRYPTION_KEY="%s"\n' "$(openssl rand -hex 32)" >> .env && echo "encryption key created"
fi
$PHP artisan config:cache 2>&1 | tail -1
# 2) Scheduler cron line (idempotent; existing lines are kept unchanged).
LINE="* * * * * cd $APP && $PHP artisan schedule:run >> /dev/null 2>&1 # hatmee-scheduler"
CUR="$(crontab -l 2>/dev/null || true)"
echo "crontab lines before: $(printf '%s' "$CUR" | grep -c .)"
if printf '%s\n' "$CUR" | grep -q "hatmee-scheduler"; then echo "scheduler line already present"; else
  { [ -n "$CUR" ] && printf '%s\n' "$CUR"; printf '%s\n' "$LINE"; } | crontab - && echo "scheduler line added"
fi
echo "crontab lines after: $(crontab -l 2>/dev/null | grep -c .)"
echo "hatmee lines: $(crontab -l 2>/dev/null | grep -c hatmee-scheduler)"
$PHP artisan schedule:list 2>&1 | cut -c1-160
# 3) Check the key works (round trip through the app's own encrypt/decrypt, nothing stored).
$PHP artisan tinker --execute='$k=hash("sha256",config("hatmee.env.CREDENTIALS_ENCRYPTION_KEY"),true);$e=App\Support\Creds::encrypt($k,"x");echo App\Support\Creds::decrypt($k,$e["ciphertext"],$e["iv"])==="x"?"key roundtrip OK":"key roundtrip FAIL";' 2>&1 | tail -1
$PHP artisan hatmee:smoke 2>&1 | grep -v "^OK" | cut -c1-200
echo "== task end"
