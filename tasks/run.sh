#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
cpapi2 --output=json SubDomain delsubdomain domain="demo.hatmeeitacademy.com" 2>&1 | head -c 400; echo
uapi --output=json DomainInfo domains_data 2>/dev/null | /opt/cpanel/ea-php84/root/usr/bin/php -r '$j=json_decode(stream_get_contents(STDIN),true);$d=$j["result"]["data"]??[];foreach(array_merge([$d["main_domain"]??[]],$d["addon_domains"]??[],$d["sub_domains"]??[]) as $x) if(is_array($x)) echo "  ",$x["domain"],"\n";' | grep -i hatmee
echo "== task end"
