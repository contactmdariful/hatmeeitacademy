#!/usr/bin/env bash
# Owner-approved: add ONE scheduler cron line for hatmee_app (all other lines must stay identical), then verify the WhatsApp service comes up
set -u
APP="$HOME/hatmee_app"; PHP=/opt/cpanel/ea-php84/root/usr/bin/php
B="$APP/storage/app/private/backups"; umask 077
TS=$(date +%Y%m%d-%H%M%S)
if ! crontab -l > "$B/crontab-before-$TS.txt"; then echo "cannot read crontab, stopping"; exit 0; fi
LINE="* * * * * cd $APP && $PHP artisan schedule:run >> /dev/null 2>&1"
if grep -qF "cd $APP && $PHP artisan schedule:run" "$B/crontab-before-$TS.txt"; then
  echo "line already present"
else
  T=$(mktemp)
  cat "$B/crontab-before-$TS.txt" > "$T"
  [ -s "$T" ] && [ -n "$(tail -c1 "$T")" ] && echo >> "$T"
  printf '%s\n' "$LINE" >> "$T"
  crontab "$T"; rm -f "$T"
  A=$(mktemp); crontab -l | grep -vxF "$LINE" > "$A"
  same=no; cmp -s "$A" "$B/crontab-before-$TS.txt" && same=yes; rm -f "$A"
  if [ "$same" = yes ]; then
    echo "cron added; every previous line unchanged"
  else
    crontab "$B/crontab-before-$TS.txt"; echo "unexpected difference, restored the old crontab"; exit 0
  fi
fi
echo "schedule:run lines now: $(crontab -l | grep -v '^#' | grep -c schedule:run)"
st() { (cd "$APP" && $PHP -r 'require "vendor/autoload.php"; $a=require "bootstrap/app.php"; $a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo App\Support\WhatsApp::status()["state"];'); }
echo "whatsapp switched on: $( (cd "$APP" && $PHP -r 'require "vendor/autoload.php"; $a=require "bootstrap/app.php"; $a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo App\Support\WhatsApp::config()["enabled"] ? "yes" : "no";') )"
for i in $(seq 18); do s=$(st); [ "$s" != offline ] && break; sleep 10; done
echo "service state after cron: $s"
if [ "$s" = idle ] || [ "$s" = logged_out ]; then
  (cd "$APP" && $PHP -r 'require "vendor/autoload.php"; $a=require "bootstrap/app.php"; $a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); App\Support\WhatsApp::requestPairing();')
  for i in $(seq 10); do s=$(st); [ "$s" = qr ] && break; sleep 3; done
  echo "state after asking for QR: $s"
fi
sleep 75
echo "state 75s later (still alive?): $(st)"
echo "connector log, last lines:"; tail -n 8 "$APP/storage/app/private/whatsapp/connector.log" 2>/dev/null | sed -E 's/[0-9]{10,15}/<number>/g' | cut -c1-200
