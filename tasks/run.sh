#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
ls -d ~/mail/hatmeeitacademy.com/*/ 2>&1
for box in ~/mail/hatmeeitacademy.com/*/ ; do
  echo "## $box"
  for f in $(ls -t $box/cur $box/new 2>/dev/null | head -0); do :; done
  find "$box" -maxdepth 2 -type f \( -path '*/cur/*' -o -path '*/new/*' \) -mmin -240 2>/dev/null | head -8 | while read f; do
    echo "-- $(basename $f)"; grep -m6 -i "^\(subject\|from\|to\|date\):" "$f" | cut -c1-200
    grep -i -m4 "status:\|diagnostic\|550\|reject\|spam\|blocked\|denied\|policy" "$f" | cut -c1-300
  done
done
echo "inbox ~/mail/cur recent:"
find ~/mail/cur ~/mail/new -type f -mmin -240 2>/dev/null | head -5 | while read f; do grep -m3 -i "^\(subject\|from\):" "$f" | cut -c1-200; done
echo "== task end"
