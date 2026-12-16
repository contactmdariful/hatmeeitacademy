#!/usr/bin/env bash
# Owner-approved earlier tonight: ONE scheduler cron line for hatmee_app. It has disappeared; put the same line back. All other lines must stay identical.
set -u
APP="$HOME/hatmee_app"; PHP=/opt/cpanel/ea-php84/root/usr/bin/php
B="$APP/storage/app/private/backups"; umask 077
TS=$(date +%Y%m%d-%H%M%S)
if ! crontab -l > "$B/crontab-before-$TS.txt"; then echo "cannot read crontab, stopping"; exit 0; fi
LINE="* * * * * cd $APP && $PHP artisan schedule:run >> /dev/null 2>&1"
if grep -qxF "$LINE" "$B/crontab-before-$TS.txt"; then
  echo "line already present"
else
  T=$(mktemp)
  cat "$B/crontab-before-$TS.txt" > "$T"
  [ -s "$T" ] && [ -n "$(tail -c1 "$T")" ] && echo >> "$T"
  printf '%s\n' "$LINE" >> "$T"
  crontab "$T"; rm -f "$T"
  A=$(mktemp); crontab -l | grep -vxF "$LINE" > "$A"
  same=no; cmp -s "$A" "$B/crontab-before-$TS.txt" && same=yes; rm -f "$A"
  if [ "$same" = yes ]; then echo "cron line restored; every other line unchanged"
  else crontab "$B/crontab-before-$TS.txt"; echo "unexpected difference, put crontab back as it was"; exit 0; fi
fi
counts() { (cd "$APP" && $PHP -r 'require "vendor/autoload.php"; $a=require "bootstrap/app.php"; $a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); $c=DB::table("whatsapp_campaigns")->whereIn("status",["scheduled","running","paused","done"])->orderByDesc("created_at")->first(); $n=DB::table("whatsapp_campaign_recipients")->where("campaign_id",$c->id)->selectRaw("status, count(*) n")->groupBy("status")->pluck("n","status"); echo now("UTC")->format("H:i:s")." campaign={$c->status} note=".($c->note?:"-")." ".$n->map(fn($v,$k)=>"$k=$v")->implode(" ")."\n";'); }
counts
for i in 1 2 3 4; do sleep 55; counts; done
echo "hatmee cron lines at end: $(crontab -l 2>/dev/null | grep -cxF "$LINE")"
