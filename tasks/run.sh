#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
cd "$HOME/hatmee_app" || exit 1
/opt/cpanel/ea-php84/root/usr/bin/php -r '
require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
App\Support\Creds::load(true);
echo "from=", App\Support\Creds::get("EMAIL_FROM"), " name=", App\Support\Creds::get("EMAIL_FROM_NAME"), " reply=", App\Support\Creds::get("EMAIL_REPLY_TO"), " host=", App\Support\Creds::get("SMTP_HOST"), " port=", App\Support\Creds::get("SMTP_PORT"), " enc=", App\Support\Creds::get("SMTP_ENCRYPTION"), " user=", App\Support\Creds::get("SMTP_USERNAME"), "\n";
'
for d in hatmeeitacademy.com; do
 echo "SPF: $(dig +short TXT $d 2>/dev/null | grep -i spf)"
 echo "DKIM: $(dig +short TXT default._domainkey.$d 2>/dev/null | cut -c1-60)"
 echo "DMARC: $(dig +short TXT _dmarc.$d 2>/dev/null)"
 echo "MX: $(dig +short MX $d 2>/dev/null)"
done
echo "--- exim queue count: $(exim -bpc 2>&1 | head -1)"
echo "--- exim log (own user)"
ls -la /var/log/exim_mainlog 2>&1 | head -1
grep -i "contact.mdariful\|hatmeeitacademy" /var/log/exim_mainlog 2>&1 | tail -15 | cut -c1-300
ls ~/mail 2>&1 | head; ls ~/logs 2>&1 | head
echo "== task end"
