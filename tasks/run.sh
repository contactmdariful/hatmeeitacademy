#!/usr/bin/env bash
# pre-deploy: private DB + code backup. Prints only sizes and states.
set -u
APP="$HOME/hatmee_app"
B="$APP/storage/app/private/backups"
mkdir -p "$B"; umask 077
TS=$(date +%Y%m%d-%H%M%S)
DB="$B/predeploy-$TS.sql.gz"
set -o pipefail
if MYSQL_PWD="$DB_PASSWORD" mysqldump -h 127.0.0.1 -u "$DB_USERNAME" --single-transaction --quick --no-tablespaces "$DB_DATABASE" 2>/dev/null | gzip > "$DB" && gzip -t "$DB" && [ "$(zcat "$DB" | tail -3 | grep -c 'Dump completed')" = 1 ]; then
  echo "db backup ok: $(du -h "$DB" | cut -f1)"
else echo "DB BACKUP FAILED"; fi
CODE="$B/predeploy-$TS-code.tgz"
if tar --exclude=./storage -czf "$CODE" -C "$APP" . && gzip -t "$CODE"; then echo "code backup ok: $(du -h "$CODE" | cut -f1)"; else echo "CODE BACKUP FAILED"; fi
echo "whatsapp before: $( (cd "$APP" && /opt/cpanel/ea-php84/root/usr/bin/php -r 'require "vendor/autoload.php"; $a=require "bootstrap/app.php"; $a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo App\Support\WhatsApp::status()["state"];') )"
