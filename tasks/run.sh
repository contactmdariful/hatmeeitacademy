#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
find ~/mail/cur ~/mail/new -type f -mmin -300 2>/dev/null | while read f; do
  if grep -q "Mailer-Daemon" "$f" 2>/dev/null; then
    echo "-- bounce $(basename $f)"
    grep -m3 -i "^\(date\|to\):" "$f" | cut -c1-160
    sed -n '1,120p' "$f" | grep -v "^\(Received\|X-\|Message-Id\|Content\|MIME\)" | grep -i -B1 -A6 "failed\|rejected\|550\|554\|421\|spam\|policy\|reason\|SMTP error" | cut -c1-300 | head -40
  fi
done
echo "== task end"
