#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
echo "new app DB name:"; grep -E '^DB_DATABASE=' "$HOME/hatmee_app/.env" | sed 's/DB_DATABASE=/  /'
echo "WP DB name:"; grep -oE "DB_NAME'[^']*'[^']*'" "$HOME/hatmeeitacademy.com/wp-config.php" | head -1
echo "cPanel domains and docroots:"
uapi --output=json DomainInfo domains_data 2>/dev/null | $PHP -r '$j=json_decode(stream_get_contents(STDIN),true);$d=$j["result"]["data"]??[];foreach(array_merge([$d["main_domain"]??[]],$d["addon_domains"]??[],$d["sub_domains"]??[],$d["parked_domains"]??[]) as $x) if(is_array($x)) echo "  ",$x["domain"]," -> ",$x["documentroot"],"\n";'
echo "WP docroot top-level (names only):"; ls -A "$HOME/hatmeeitacademy.com" | head -40
echo "size: $(du -sh "$HOME/hatmeeitacademy.com" 2>/dev/null | cut -f1)"
echo "any nested docroot inside WP dir? (dirs with index.php/.htaccess one level down):"
for d in "$HOME"/hatmeeitacademy.com/*/; do [ -f "$d/index.php" ] && echo "  $d"; done | head
echo "ssl certs for main domain:"; uapi --output=json SSL list_certs 2>/dev/null | $PHP -r '$j=json_decode(stream_get_contents(STDIN),true);foreach(($j["result"]["data"]??[]) as $c){ $d=$c["domains"]??[]; if(in_array("hatmeeitacademy.com",$d)) echo "  hatmeeitacademy.com cert ok, not_after=",$c["not_after"]??"?","\n";}'
echo "== task end"
