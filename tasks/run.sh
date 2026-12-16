#!/usr/bin/env bash
# post-deploy checks, read-only. Prints only codes and counts.
S=https://hatmeeitacademy.com
for p in "" courses login register admin-login forgot-password blog contact sitemap.xml robots.txt favicon.ico admin/whatsapp; do
  echo "after /$p $(curl -s -o /dev/null -m 20 -w '%{http_code}' "$S/$p")"
done
html=$(curl -s -m 20 "$S/")
bad=0; n=0
for a in $(printf '%s' "$html" | grep -oE '/build/assets/[^"'"'"' ]+\.(js|css)' | sort -u); do
  n=$((n+1)); [ "$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$S$a")" = 200 ] || bad=$((bad+1))
done
echo "homepage js/css files: $n, broken: $bad"
APP="$HOME/hatmee_app"; PHP=/opt/cpanel/ea-php84/root/usr/bin/php
[ -s "$APP/whatsapp/dist/connector.mjs" ] && [ -d "$APP/whatsapp/dist/wasm" ] && echo "whatsapp bundle: present" || echo "whatsapp bundle: MISSING"
echo "scheduled whatsapp jobs: $(cd "$APP" && $PHP artisan schedule:list 2>/dev/null | grep -c whatsapp)"
echo "cron schedule:run lines for hatmee_app: $(crontab -l 2>/dev/null | grep -v '^#' | grep hatmee_app | grep -c schedule:run)"
since=$(date -u -d '8 minutes ago' '+%Y-%m-%d %H:%M:%S')
echo "errors logged since deploy: $(cat "$APP"/storage/logs/laravel*.log 2>/dev/null | awk -v s="$since" 'substr($0,1,1)=="[" && substr($0,2,19)>=s && /\.(ERROR|CRITICAL|EMERGENCY):/' | wc -l)"
ok=0; other=0
for d in $(uapi --output=json DomainInfo list_domains 2>/dev/null | $PHP -r '$j=json_decode(stream_get_contents(STDIN),true)["result"]["data"]??[]; foreach(array_merge([$j["main_domain"]??""],$j["addon_domains"]??[]) as $x) if($x && $x!=="hatmeeitacademy.com") echo $x."\n";'); do
  c=$(curl -s -o /dev/null -L -m 15 -w '%{http_code}' "https://$d/")
  [ "$c" = 200 ] && ok=$((ok+1)) || other=$((other+1))
done
echo "other sites on the account: $ok answering 200, $other other"
