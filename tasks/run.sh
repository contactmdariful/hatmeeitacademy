#!/usr/bin/env bash
# read-only post-deploy checks
S=https://hatmeeitacademy.com
for p in "" courses login register admin-login admin/whatsapp; do echo "/$p $(curl -s -o /dev/null -m 20 -w '%{http_code}' "$S/$p")"; done
sleep 70
APP="$HOME/hatmee_app"; PHP=/opt/cpanel/ea-php84/root/usr/bin/php
cd "$APP"
echo "whatsapp now: $($PHP -r 'require "vendor/autoload.php"; $a=require "bootstrap/app.php"; $a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo App\Support\WhatsApp::status()["state"];')"
echo "bulk sender scheduled: $($PHP artisan schedule:list 2>/dev/null | grep -c whatsapp-bulk)"
echo "bulk campaigns (should be 0): $($PHP -r 'require "vendor/autoload.php"; $a=require "bootstrap/app.php"; $a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo DB::table("whatsapp_campaigns")->count();')"
since=$(date -u -d '8 minutes ago' '+%Y-%m-%d %H:%M:%S')
echo "errors logged since deploy: $(cat storage/logs/laravel*.log 2>/dev/null | awk -v s="$since" 'substr($0,1,1)=="[" && substr($0,2,19)>=s && /\.(ERROR|CRITICAL|EMERGENCY):/' | wc -l)"
