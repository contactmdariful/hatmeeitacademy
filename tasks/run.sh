#!/usr/bin/env bash
# read-only: which app does the existing scheduler cron line belong to?
line=$(crontab -l 2>/dev/null | grep -v '^#' | grep schedule:run)
echo "schedule: $(printf '%s' "$line" | awk '{print $1,$2,$3,$4,$5}')"
printf '%s\n' "$line" | grep -oE '(/|~)[A-Za-z0-9._/-]+' | sed -E "s#$HOME#~#g" | sed 's/^/path in line: /'
dir=$(printf '%s' "$line" | grep -oE 'cd +[^ ;&]+' | awk '{print $2}')
art=$(printf '%s' "$line" | grep -oE '[^ ]*artisan' | head -1)
t="${dir:-$(dirname "$art")}"; t="${t/#\~/$HOME}"
[ -d "$t" ] && { [ "$(cd "$t" && pwd -P)" = "$(cd "$HOME/hatmee_app" && pwd -P)" ] && echo "cron target IS hatmee_app" || echo "cron target is NOT hatmee_app"; }
APP="$HOME/hatmee_app"
echo "newest session/cache activity and outbox:"
cd "$APP" && /opt/cpanel/ea-php84/root/usr/bin/php -r '
require "vendor/autoload.php"; $a=require "bootstrap/app.php"; $a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
echo "queued outbox older than 10 min: ".DB::table("message_outbox")->where("status","queued")->where("next_attempt_at","<",now()->subMinutes(10))->count()."\n";
echo "last outbox sent_at: ".(DB::table("message_outbox")->max("sent_at") ?: "never")."\n";
'
ls -la --time-style=full-iso "$APP"/storage/framework/schedule-* 2>/dev/null | awk '{print "schedule mutex file:", $6, $7}' | tail -3
