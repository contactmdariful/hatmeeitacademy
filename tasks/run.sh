#!/usr/bin/env bash
# read-only diagnosis of the bulk sender. Counts, states and timestamps only.
APP="$HOME/hatmee_app"; PHP=/opt/cpanel/ea-php84/root/usr/bin/php
cd "$APP"
cat > /tmp/hatmee-diag.php <<'PHPEOF'
<?php
chdir(getenv('HOME').'/hatmee_app');
require 'vendor/autoload.php'; $a=require 'bootstrap/app.php'; $a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
echo "php now (UTC): ".now('UTC')." | app tz: ".config('app.timezone')." | db now: ".DB::selectOne('select now() n')->n."\n";
echo "whatsapp: ".App\Support\WhatsApp::status()['state']." | switched on: ".(App\Support\WhatsApp::config()['enabled']?'yes':'no')." | daily limit: ".App\Support\WhatsApp::config()['daily_limit']."\n";
foreach (DB::table('whatsapp_campaigns')->orderBy('created_at')->get() as $c) {
  echo "campaign {$c->status} note=".($c->note ?: '-')." gap={$c->gap_seconds} created={$c->created_at} start={$c->start_at} next={$c->next_send_at}\n";
  foreach (DB::table('whatsapp_campaign_recipients')->where('campaign_id',$c->id)->selectRaw('status, count(*) n, max(sent_at) last')->groupBy('status')->get() as $r) echo "   {$r->status}: {$r->n} last_sent=".($r->last ?: '-')."\n";
}
echo "fails counter: ".(Cache::get('whatsapp:bulk-fails') ?? '-')."\n";
foreach (app(Illuminate\Console\Scheduling\Schedule::class)->events() as $e) {
  if (str_contains((string)$e->command.$e->description, 'whatsapp')) echo "event: ".($e->description ?: 'whatsapp-bulk command')." | background=".($e->runInBackground?'yes':'no')." | lock held: ".($e->mutex->exists($e)?'YES':'no')."\n";
}
PHPEOF
$PHP /tmp/hatmee-diag.php; rm -f /tmp/hatmee-diag.php
echo "processes: bulk=$(ps -eo args 2>/dev/null | grep -c '[h]atmee:whatsapp-bulk'), connector=$(ps -eo args 2>/dev/null | grep -c '[h]atmee_app/whatsapp/dist/connector')"
echo "errors in last 90 min (message heads, digits masked):"
since=$(date -u -d '90 minutes ago' '+%Y-%m-%d %H:%M:%S')
cat storage/logs/laravel*.log 2>/dev/null | awk -v s="$since" 'substr($0,1,1)=="[" && substr($0,2,19)>=s && /\.(ERROR|CRITICAL|EMERGENCY):/' | sed -E 's/[[:alnum:]._%+-]+@[[:alnum:].-]+/<email>/g; s/[0-9]{8,}/<n>/g' | cut -c1-260 | tail -8
