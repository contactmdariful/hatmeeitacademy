#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
ROOT="$HOME/demo.hatmeeitacademy.com"
[ "$(realpath "$ROOT")" = "/home/zabelyco/demo.hatmeeitacademy.com" ] || { echo "ABORT: unexpected docroot"; exit 1; }
echo "before:"; ls -A "$ROOT" | head -30
find "$ROOT" -mindepth 1 -maxdepth 1 ! -name cgi-bin ! -name .well-known -exec rm -rf {} +
echo "after:"; ls -A "$ROOT"
echo "delete subdomain record:"
uapi --output=json SubDomain delsubdomain domain="demo.hatmeeitacademy.com" 2>&1 | $PHP -r '$j=json_decode(stream_get_contents(STDIN),true);echo "  status=",$j["result"]["status"]??"?"," ",json_encode($j["result"]["errors"]??null),"\n";'
uapi --output=json DomainInfo domains_data 2>/dev/null | $PHP -r '$j=json_decode(stream_get_contents(STDIN),true);$d=$j["result"]["data"]??[];foreach(array_merge([$d["main_domain"]??[]],$d["addon_domains"]??[],$d["sub_domains"]??[]) as $x) if(is_array($x)) echo "  ",$x["domain"],"\n";' | grep -i hatmee
echo "main site check:"; ls -A "$HOME/hatmeeitacademy.com" | head -12
echo "== task end"
