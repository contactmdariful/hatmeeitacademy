#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
ROOT="$HOME/hatmeeitacademy.com"
[ "$(realpath "$ROOT")" = "/home/zabelyco/hatmeeitacademy.com" ] || { echo "ABORT: unexpected docroot"; exit 1; }
WPDB="$(grep -oE "DB_NAME'[^']*'[^']*'" "$ROOT/wp-config.php" | head -1 | sed -E "s/.*, '([^']*)'/\1/")"
NEWDB="$(grep -E '^DB_DATABASE=' "$HOME/hatmee_app/.env" | cut -d= -f2- | tr -d '"')"
echo "wp db: $WPDB | app db: $NEWDB"
if [ "$WPDB" = "zabelyco_hatmee" ] && [ "$WPDB" != "$NEWDB" ]; then
  uapi --output=json Mysql delete_database name="$WPDB" 2>&1 | $PHP -r '$j=json_decode(stream_get_contents(STDIN),true);echo "  delete_database status=",$j["result"]["status"]??"?"," ",json_encode($j["result"]["errors"]??null),"\n";'
else echo "ABORT: db names unexpected"; exit 1; fi
echo "remaining DBs with wpbg_ tables check:"
uapi --output=json Mysql list_databases 2>/dev/null | $PHP -r '$j=json_decode(stream_get_contents(STDIN),true);foreach(($j["result"]["data"]??[]) as $d) echo "  ",$d["database"],"\n";' | grep -i hatmee
echo "clearing WordPress files from $ROOT (keeping cgi-bin, .well-known, php.ini, .user.ini)"
find "$ROOT" -mindepth 1 -maxdepth 1 ! -name cgi-bin ! -name .well-known ! -name php.ini ! -name .user.ini -exec rm -rf {} +
echo "left:"; ls -A "$ROOT"
echo "== task end"
