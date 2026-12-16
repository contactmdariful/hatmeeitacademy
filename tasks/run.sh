#!/usr/bin/env bash
# read-only follow-up checks
APP="$HOME/hatmee_app"; PHP=/opt/cpanel/ea-php84/root/usr/bin/php
echo "crontab lines total: $(crontab -l 2>/dev/null | grep -v '^#' | grep -c .), with schedule:run: $(crontab -l 2>/dev/null | grep -v '^#' | grep -c schedule:run), mentioning hatmee: $(crontab -l 2>/dev/null | grep -v '^#' | grep -ic hatmee)"
crontab -l 2>/dev/null | grep -v '^#' | grep -i hatmee | sed -E "s#$HOME#~#g; s#(key|token|secret)=[^ ]+#\1=***#Ig" | cut -c1-200
ls "$APP/storage/app/private/whatsapp" 2>/dev/null | sed 's/^/whatsapp dir: /'
cd "$APP" && $PHP -r '
require "vendor/autoload.php"; $a=require "bootstrap/app.php"; $a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$s=DB::table("site_settings")->where("id",1)->first();
echo "favicon set in settings: ".(!empty($s->favicon_url)?"yes, ext ".pathinfo(parse_url($s->favicon_url,PHP_URL_PATH),PATHINFO_EXTENSION):"no")."\n";
echo "logo set: ".(!empty($s->logo_url)?"yes":"no")."\n";
'
html=$(curl -s -m 20 https://hatmeeitacademy.com/)
printf '%s' "$html" | grep -oE '<link[^>]+rel="[^"]*icon[^"]*"[^>]*>' | head -5
curl -sI -m 20 https://hatmeeitacademy.com/favicon.ico | head -8
i=0
for d in $(uapi --output=json DomainInfo list_domains 2>/dev/null | $PHP -r '$j=json_decode(stream_get_contents(STDIN),true)["result"]["data"]??[]; foreach(array_merge([$j["main_domain"]??""],$j["addon_domains"]??[]) as $x) if($x && $x!=="hatmeeitacademy.com") echo $x."\n";'); do
  i=$((i+1)); echo "other site $i: $(curl -s -o /dev/null -L -m 15 -w '%{http_code}' "https://$d/") (without cert check: $(curl -sk -o /dev/null -L -m 15 -w '%{http_code}' "http://$d/"))"
done
