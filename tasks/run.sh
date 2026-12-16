#!/usr/bin/env bash
# Probe: can this host run a long-lived Node.js process that reaches WhatsApp? Touches only ~/hatmee_app/storage/app/private/wa-probe.
# Output is published: print versions and yes/no results only, no paths or account details.
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
APP="$HOME/hatmee_app"
[ -d "$APP/storage/app/private" ] || { echo "app folder missing"; exit 1; }
NODE=""; best=0
for n in "$(command -v node 2>/dev/null)" /opt/alt/alt-nodejs*/root/usr/bin/node /opt/cpanel/ea-nodejs*/bin/node; do
  [ -n "$n" ] && [ -x "$n" ] || continue
  v="$("$n" -v 2>/dev/null)" || continue
  echo "found node $v"
  m="${v#v}"; m="${m%%.*}"
  [ "$m" -gt "$best" ] 2>/dev/null && { best=$m; NODE="$n"; }
done
[ -n "$NODE" ] || { echo "RESULT: no node binary"; exit 0; }
echo "using node major $best"
D="$APP/storage/app/private/wa-probe"
rm -rf "$D"; mkdir -p "$D"
cat > "$D/probe.cjs" <<'JS'
const https = require('https'), fs = require('fs'), crypto = require('crypto');
const log = __dirname + '/beat.log', once = process.argv[2] === 'once', t0 = Date.now();
function shake(cb) {
  let done = false; const fin = (m) => { if (!done) { done = true; cb(m); } };
  const r = https.request({ host: 'web.whatsapp.com', path: '/ws/chat', timeout: 15000, headers: {
    Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13',
    'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'), Origin: 'https://web.whatsapp.com' } });
  r.on('upgrade', (res, sock) => { sock.destroy(); fin('websocket ok ' + res.statusCode); });
  r.on('response', (res) => { res.destroy(); fin('http ' + res.statusCode); });
  r.on('timeout', () => { r.destroy(); fin('timeout'); });
  r.on('error', (e) => fin('error ' + (e.code || 'unknown')));
  r.end();
}
if (once) shake((m) => console.log('whatsapp from server: ' + m));
else {
  const beat = () => shake((m) => {
    const min = Math.round((Date.now() - t0) / 60000);
    fs.appendFileSync(log, min + 'min rss=' + Math.round(process.memoryUsage().rss / 1048576) + 'MB ' + m + '\n');
    if (min >= 20) process.exit(0);
  });
  beat(); setInterval(beat, 60000);
  setTimeout(() => process.exit(0), 22 * 60000);
}
JS
echo "limits: vmem=$(ulimit -v) procs=$(ulimit -u)"
ok=""
for flags in "" "--jitless" "--max-old-space-size=256" "--jitless --max-old-space-size=256"; do
  out="$(timeout 30 "$NODE" $flags "$D/probe.cjs" once 2>&1)"; rc=$?
  echo "try [${flags:-default}] rc=$rc: $(printf '%s' "$out" | sed "s|$HOME|~|g" | grep -iE "whatsapp from|error|memory|fatal|killed" | head -4)"
  if printf '%s' "$out" | grep -q "websocket ok"; then ok=1; FL="$flags"; break; fi
done
if [ -n "$ok" ]; then
  setsid nohup "$NODE" $FL "$D/probe.cjs" > /dev/null 2>&1 < /dev/null &
  sleep 5
  echo "background probe first line: $(head -1 "$D/beat.log" 2>/dev/null || echo none)"
fi
echo "== task end"
