#!/usr/bin/env bash
# One-off: does the bundled WhatsApp connector start on this host and reach the QR stage? Runs in a temp folder, pairs nothing.
# Output is published: state names only, never the QR itself.
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
NODE=/opt/alt/alt-nodejs22/root/usr/bin/node
[ -x "$NODE" ] || { echo "node 22 missing"; exit 0; }
D="$(mktemp -d "$HOME/.hatmee_tasks/wa.XXXXXX")"
printf 'probe-token-probe-token-probe-token-1234' > "$D/token"
T=$(cat "$D/token")
"$NODE" tasks/wa/connector.mjs "$D" probe > "$D/log" 2>&1 & PID=$!
call() { curl -s -m 5 --unix-socket "$D/wa.sock" -H "X-Token: $T" "$@"; }
sleep 6
echo "after start: $(call http://x/status | grep -o '"state":"[a-z_]*"' || echo no-answer)"
call -X POST http://x/connect > /dev/null
for i in 1 2 3 4 5 6 7 8; do
  sleep 5
  s="$(call http://x/status | grep -o '"state":"[a-z_]*"')"
  echo "t+$((i*5))s: ${s:-no-answer}"
  [ "$s" = '"state":"qr"' ] && { echo "RESULT: QR ready on this server"; break; }
done
echo "rss MB: $(awk '/VmRSS/{print int($2/1024)}' /proc/$PID/status 2>/dev/null)"
grep -E "closed|failed|rror" "$D/log" | grep -vi qr | sed "s|$HOME|~|g" | cut -c1-200 | head -5
kill $PID 2>/dev/null; sleep 1; rm -rf "$D"
echo "== task end"
