#!/usr/bin/env bash
# Runs on the cPanel server after each upload. Creates .env once (never overwrites it).
set -euo pipefail
cd "$DEPLOY_PATH"
PHP="${PHP_BIN:-php}"

if [ ! -f .env ]; then
  cp .env.example .env
  sed -i "s|^APP_ENV=.*|APP_ENV=production|; s|^APP_DEBUG=.*|APP_DEBUG=false|; s|^APP_URL=.*|APP_URL=${APP_URL}|" .env
  sed -i "s|^DB_CONNECTION=.*|DB_CONNECTION=mysql|; s|^# *DB_HOST=.*|DB_HOST=127.0.0.1|; s|^DB_HOST=.*|DB_HOST=127.0.0.1|" .env
  for kv in "DB_DATABASE=${DB_DATABASE}" "DB_USERNAME=${DB_USERNAME}" "DB_PASSWORD=${DB_PASSWORD}"; do
    key="${kv%%=*}"; val="${kv#*=}"
    if grep -q "^#\? *${key}=" .env; then
      sed -i "s|^#\? *${key}=.*|${key}=\"${val}\"|" .env
    else
      echo "${key}=\"${val}\"" >> .env
    fi
  done
  "$PHP" artisan key:generate --force
fi

# Bangla needs utf8mb4 (database default here is latin1). Ignore failure if privilege is missing.
if command -v mysql >/dev/null 2>&1; then
  MYSQL_PWD="${DB_PASSWORD}" mysql -h 127.0.0.1 -u "${DB_USERNAME}" -e "ALTER DATABASE \`${DB_DATABASE}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci" 2>/dev/null || echo "note: could not alter database charset"
fi
mkdir -p storage/framework/{cache,sessions,views} storage/logs bootstrap/cache
chmod -R u+rwX storage bootstrap/cache
"$PHP" artisan storage:link || true
"$PHP" artisan migrate --force
"$PHP" artisan config:cache
"$PHP" artisan route:cache
"$PHP" artisan view:cache
echo "Deploy finished."
