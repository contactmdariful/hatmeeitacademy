#!/usr/bin/env bash
# read-only diagnosis; counts and states only
set -u
APP="$HOME/hatmee_app"; PHP=/opt/cpanel/ea-php84/root/usr/bin/php
LINE="* * * * * cd $APP && $PHP artisan schedule:run >> /dev/null 2>&1"
snap() { (cd "$APP" && $PHP -r 'require "vendor/autoload.php"; $a=require "bootstrap/app.php"; $a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); $c=DB::table("whatsapp_campaigns")->orderByDesc("created_at")->first(); $n=DB::table("whatsapp_campaign_recipients")->where("campaign_id",$c->id)->selectRaw("status, count(*) n")->groupBy("status")->pluck("n","status"); echo now("UTC")->format("H:i:s")."Z campaign={$c->status} note=".($c->note?:"-")." wa=".App\Support\WhatsApp::status()["state"]." ".$n->map(fn($v,$k)=>"$k=$v")->implode(" ");'); echo " cron=$(crontab -l 2>/dev/null | grep -cxF "$LINE")"; }
snap
for i in 1 2 3; do sleep 60; snap; done
echo "--- headers of /admin"
curl -sI --max-time 20 https://hatmeeitacademy.com/admin | grep -iE '^(HTTP|cache-control|expires|etag|last-modified|x-litespeed|age)'
