#!/usr/bin/env bash
# read-only live check
for u in / /login /dashboard /courses; do echo "$u $(curl -s -o /dev/null -w '%{http_code}' --max-time 20 https://hatmeeitacademy.com$u)"; done
T=$(mktemp)
echo "apk: $(curl -s -o "$T" -w '%{http_code} %{content_type}' --max-time 30 https://hatmeeitacademy.com/download/app)"
cmp -s "$T" "$HOME/hatmee_app/resources/app-download/hatmee-it-academy.apk" && echo "apk identical" || echo "apk DIFFERS"
rm -f "$T"
echo "scheduler cron lines: $(crontab -l 2>/dev/null | grep -c hatmee_app)"
