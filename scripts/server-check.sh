#!/usr/bin/env bash
# Read-only diagnostics. Prints no secrets, no usernames, no IP addresses.
H="$HOME"; U="$(whoami)"
mask() { sed "s|$H|~|g; s|$U|USER|g"; }
echo "HOME=~  SHELL=$SHELL"
echo "--- OS/disk"; (grep PRETTY_NAME /etc/os-release 2>/dev/null; df -h "$H" | tail -1) | mask
echo "--- PHP versions installed"; ls /opt/cpanel 2>/dev/null | grep -E '^ea-php' | tr '\n' ' '; echo
PHP=""; for c in /opt/cpanel/ea-php84/root/usr/bin/php /opt/cpanel/ea-php83/root/usr/bin/php php; do command -v "$c" >/dev/null 2>&1 && { PHP="$c"; "$c" -r 'exit(PHP_VERSION_ID>=80300?0:1);' && break; }; done
echo "PHP picked: ${PHP:-none}"; [ -n "$PHP" ] && "$PHP" -v | head -1
echo "--- PHP extensions (needed: pdo_mysql mbstring intl gd zip fileinfo bcmath openssl curl pdo_pgsql)"
[ -n "$PHP" ] && for e in pdo_mysql mbstring intl gd zip fileinfo bcmath openssl curl pdo_pgsql pgsql exif; do "$PHP" -m | grep -qix "$e" && echo "  $e: yes" || echo "  $e: NO"; done
[ -n "$PHP" ] && "$PHP" -r 'echo "memory_limit=".ini_get("memory_limit")." max_exec=".ini_get("max_execution_time")." upload=".ini_get("upload_max_filesize")." post=".ini_get("post_max_size")."\n";'
echo "--- tools"; for t in composer git rsync psql pg_dump mysql mysqldump node npm unzip curl uapi crontab; do command -v $t >/dev/null 2>&1 && echo "  $t: yes" || echo "  $t: no"; done
echo "--- MySQL login test (127.0.0.1)"
if [ -n "$PHP" ]; then "$PHP" -r '
try { $p=new PDO("mysql:host=127.0.0.1;dbname=".getenv("DB_DATABASE").";charset=utf8mb4",getenv("DB_USERNAME"),getenv("DB_PASSWORD"),[PDO::ATTR_TIMEOUT=>8]);
 echo "  MYSQL=OK version=".$p->query("select version()")->fetchColumn()." tables=".$p->query("show tables")->rowCount()."\n";
 echo "  charset=".$p->query("select @@character_set_database")->fetchColumn()."\n"; }
catch (Throwable $e) { echo "  MYSQL=FAILED code=".$e->getCode()."\n"; }'; fi
echo "--- domains / document roots (cPanel)"
if command -v uapi >/dev/null 2>&1; then uapi --output=jsonpretty DomainInfo domains_data 2>/dev/null | grep -E '"(domain|documentroot|servername|type)"|main_domain|addon|parked|sub_domains' | mask | head -40; else echo "  uapi not available"; ls -ld "$H/public_html" 2>/dev/null | mask; fi
echo "--- cron"; crontab -l 2>/dev/null | wc -l | xargs echo "  existing cron lines:"
echo "--- outbound to Supabase"
if [ -n "$SUPABASE_URL" ]; then echo "  REST http=$(curl -sS -m 10 -o /dev/null -w '%{http_code}' "$SUPABASE_URL/rest/v1/" 2>&1 | tail -c 20)"; fi
if [ -n "$SUPABASE_DB_URL" ]; then
  hp="$(echo "$SUPABASE_DB_URL" | sed -E 's|^[a-z]+://[^@]*@||; s|[/?].*$||')"; host="${hp%%:*}"; port="${hp##*:}"; [ "$port" = "$hp" ] && port=5432
  echo "  db host kind: $(echo "$host" | sed -E 's/^[^.]+\./<ref>./') port=$port"
  echo "  IPv4 record: $(getent ahostsv4 "$host" >/dev/null 2>&1 && echo yes || echo NO)   IPv6 record: $(getent ahostsv6 "$host" >/dev/null 2>&1 && echo yes || echo no)"
  (timeout 8 bash -c "exec 3<>/dev/tcp/$host/$port" 2>/dev/null && echo "  TCP connect: OK") || echo "  TCP connect: FAILED"
fi
echo "--- app folder"; ls -d "$H/hatmee_app" 2>/dev/null | mask || echo "  ~/hatmee_app not created yet"
echo "DONE"
