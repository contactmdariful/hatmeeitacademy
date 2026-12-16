#!/usr/bin/env bash
# Runs on the cPanel server after each upload. Touches ONLY $DEPLOY_PATH and the document root of $SITE_DOMAIN.
set -euo pipefail
cd "$DEPLOY_PATH"
APP_DIR="$(pwd -P)"
PHP="${PHP_BIN:-/opt/cpanel/ea-php84/root/usr/bin/php}"
: "${SITE_DOMAIN:=hatmeeitacademy.com}"

if [ ! -f .env ]; then
  cp .env.example .env
  sed -i "s|^APP_ENV=.*|APP_ENV=production|; s|^APP_DEBUG=.*|APP_DEBUG=false|; s|^APP_URL=.*|APP_URL=${APP_URL}|" .env
  sed -i "s|^DB_CONNECTION=.*|DB_CONNECTION=mysql|; s|^DB_HOST=.*|DB_HOST=127.0.0.1|" .env
  for kv in "DB_DATABASE=${DB_DATABASE}" "DB_USERNAME=${DB_USERNAME}" "DB_PASSWORD=${DB_PASSWORD}"; do
    key="${kv%%=*}"; val="${kv#*=}"
    if grep -q "^#\? *${key}=" .env; then sed -i "s|^#\? *${key}=.*|${key}=\"${val}\"|" .env; else echo "${key}=\"${val}\"" >> .env; fi
  done
  "$PHP" artisan key:generate --force
fi

# Bangla needs utf8mb4 (database default here is latin1). Ignore failure if privilege is missing.
if command -v mysql >/dev/null 2>&1; then
  MYSQL_PWD="${DB_PASSWORD}" mysql -h 127.0.0.1 -u "${DB_USERNAME}" -e "ALTER DATABASE \`${DB_DATABASE}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci" 2>/dev/null || echo "note: could not alter database charset"
fi
# Runtime tuning (idempotent): file cache is faster than the database cache on this host; quieter logs.
set_env() { if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else echo "$1=$2" >> .env; fi; }
grep -q '^CACHE_STORE=database' .env && set_env CACHE_STORE file
set_env LOG_LEVEL warning
mkdir -p storage/framework/{cache,sessions,views} storage/logs storage/app/private/backups bootstrap/cache
chmod -R u+rwX storage bootstrap/cache
"$PHP" artisan config:clear >/dev/null 2>&1 || true
"$PHP" artisan migrate --force
"$PHP" artisan config:cache
"$PHP" artisan route:cache || true
"$PHP" artisan view:cache || true

# --- publish public/ into the document root of THIS domain only ---
DOCROOT="$("$PHP" -r '
$j = json_decode(shell_exec("uapi --output=json DomainInfo domains_data 2>/dev/null"), true);
$d = $j["result"]["data"] ?? [];
$all = array_merge([$d["main_domain"] ?? []], $d["addon_domains"] ?? [], $d["sub_domains"] ?? [], $d["parked_domains"] ?? []);
foreach ($all as $x) { if (is_array($x) && ($x["domain"] ?? "") === getenv("SITE_DOMAIN")) { echo $x["documentroot"]; exit; } }
' )"
if [ -z "$DOCROOT" ]; then echo "WARNING: domain $SITE_DOMAIN not found in cPanel; app uploaded but not published."; exit 0; fi
case "$DOCROOT" in "$HOME/public_html"|"$HOME/public_html/"|"$HOME"|"$HOME/") echo "REFUSING: docroot of $SITE_DOMAIN is the main site's folder."; exit 1;; esac
mkdir -p "$DOCROOT"
# keep cPanel's own .htaccess / php.ini / .user.ini / cgi-bin / .well-known untouched; merge Laravel rules into .htaccess
for f in "$APP_DIR/public/"* ; do cp -a "$f" "$DOCROOT/"; done
# /favicon.ico is served by the app (follows Site settings); drop the empty placeholder older deploys copied here
[ -s "$DOCROOT/favicon.ico" ] || rm -f "$DOCROOT/favicon.ico"
# (re)write our block every deploy so rule changes reach the server; cPanel's own lines stay as they are
{ sed '/^# BEGIN HATMEE LARAVEL$/,/^# END HATMEE LARAVEL$/d' "$DOCROOT/.htaccess" 2>/dev/null; echo "# BEGIN HATMEE LARAVEL"; cat "$APP_DIR/public/.htaccess"; echo "# END HATMEE LARAVEL"; } > "$DOCROOT/.htaccess.new" && mv "$DOCROOT/.htaccess.new" "$DOCROOT/.htaccess"
# point the front controller at the app folder outside the web root
sed -i "s#__DIR__\.'/\.\./#'${APP_DIR}/#g" "$DOCROOT/index.php"
echo "Published to docroot of $SITE_DOMAIN"
# PHP version for this vhost only
uapi LangPHP php_set_vhost_versions vhost="$SITE_DOMAIN" version=ea-php84 >/dev/null 2>&1 || echo "note: could not set PHP version via uapi (set 8.4 in MultiPHP Manager for $SITE_DOMAIN)"
echo "Deploy finished."
