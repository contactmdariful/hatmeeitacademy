#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
cd "$HOME/hatmee_app" || exit 1
/opt/cpanel/ea-php84/root/usr/bin/php -r '
require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
App\Support\Creds::load(true);
try { echo "sent: ", App\Rpc\Comms::sendEmail("info@hatmeeitacademy.com","Audit local delivery","Hello,\n\nAudit body.\n\n[[Open the Website|https://hatmeeitacademy.com]]"), "\n"; } catch (Throwable $e) { echo "FAIL ", $e->getMessage(), "\n"; }
'
sleep 8
f=$(find ~/mail/hatmeeitacademy.com/info -type f \( -path '*/new/*' -o -path '*/cur/*' \) -mmin -3 | head -1)
echo "file: $f"
if [ -n "$f" ]; then
  echo "size: $(stat -c %s "$f")"
  sed -n '1,60p' "$f" | grep -v "^[A-Za-z0-9+/=]\{60,\}$" | cut -c1-200
fi
echo "== task end"
