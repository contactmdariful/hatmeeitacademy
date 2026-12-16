#!/usr/bin/env bash
# Owner-approved: put back the ONE scheduler cron line for hatmee_app; all other lines must stay identical. Then live checks. Output: counts/states only.
set -u
APP="$HOME/hatmee_app"; PHP=/opt/cpanel/ea-php84/root/usr/bin/php
B="$APP/storage/app/private/backups"; umask 077
TS=$(date +%Y%m%d-%H%M%S)
if ! crontab -l > "$B/crontab-before-$TS.txt"; then echo "cannot read crontab, stopping"; exit 0; fi
LINE="* * * * * cd $APP && $PHP artisan schedule:run >> /dev/null 2>&1"
if grep -qxF "$LINE" "$B/crontab-before-$TS.txt"; then
  echo "cron line already present"
else
  T=$(mktemp)
  cat "$B/crontab-before-$TS.txt" > "$T"
  [ -s "$T" ] && [ -n "$(tail -c1 "$T")" ] && echo >> "$T"
  printf '%s\n' "$LINE" >> "$T"
  crontab "$T"; rm -f "$T"
  A=$(mktemp); crontab -l | grep -vxF "$LINE" > "$A"
  if cmp -s "$A" "$B/crontab-before-$TS.txt"; then echo "cron line restored; every other line unchanged"
  else crontab "$B/crontab-before-$TS.txt"; echo "unexpected difference, put crontab back as it was"; fi
  rm -f "$A"
fi
echo "hatmee scheduler lines now: $(crontab -l 2>/dev/null | grep -cxF "$LINE")"
echo "earlier crontab snapshots with the line / without:"
w=0; o=0; for f in "$B"/crontab-before-*.txt; do if grep -qxF "$LINE" "$f"; then w=$((w+1)); else o=$((o+1)); fi; done; echo "$w / $o"
for u in / /login /admin; do echo "$u $(curl -s -o /dev/null -w '%{http_code}' --max-time 20 https://hatmeeitacademy.com$u)"; done
css=$(curl -s --max-time 20 https://hatmeeitacademy.com/admin | grep -oE '/build/assets/[^"]+\.css' | sort -u)
n=0; for c in $css; do n=$((n + $(curl -s --max-time 20 "https://hatmeeitacademy.com$c" | grep -c 'adm-link'))); done
echo "new menu css on live: $([ $n -gt 0 ] && echo yes || echo not-found-in-html-css)"
grep -rlq 'adm-link' "$APP/public/build/assets" "$HOME/hatmeeitacademy.com/build/assets" 2>/dev/null && echo "new menu css on disk: yes"
