#!/usr/bin/env bash
# pre-deploy: private DB + code backup, and a baseline of page status codes. Prints only sizes and codes.
set -u
APP="$HOME/hatmee_app"
B="$APP/storage/app/private/backups"
mkdir -p "$B"; umask 077
TS=$(date +%Y%m%d-%H%M%S)
DB="$B/predeploy-$TS.sql.gz"
set -o pipefail
if MYSQL_PWD="$DB_PASSWORD" mysqldump -h 127.0.0.1 -u "$DB_USERNAME" --single-transaction --quick --no-tablespaces "$DB_DATABASE" | gzip > "$DB" && gzip -t "$DB"; then
  echo "db backup ok: $(du -h "$DB" | cut -f1), tables: $(zcat "$DB" | grep -c '^CREATE TABLE'), complete: $(zcat "$DB" | tail -3 | grep -c 'Dump completed')"
else echo "DB BACKUP FAILED"; fi
CODE="$B/predeploy-$TS-code.tgz"
if tar --exclude=./storage -czf "$CODE" -C "$APP" . && gzip -t "$CODE"; then echo "code backup ok: $(du -h "$CODE" | cut -f1)"; else echo "CODE BACKUP FAILED"; fi
df -h "$HOME" | tail -1 | awk '{print "disk free: "$4}'
for p in "" courses login register admin-login forgot-password blog contact sitemap.xml robots.txt; do
  echo "before /$p $(curl -s -o /dev/null -m 20 -w '%{http_code}' "https://hatmeeitacademy.com/$p")"
done
