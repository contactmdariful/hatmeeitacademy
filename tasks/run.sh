#!/usr/bin/env bash
set -u
cd "$HOME/hatmee_app" || exit 1
PHP=$(command -v php || echo /usr/local/bin/php)
cat > /tmp/mc.php <<'P'
<?php
require 'vendor/autoload.php'; $app = require 'bootstrap/app.php'; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Illuminate\Support\Facades\DB;
$s = DB::table('tracking_settings')->where('id',1)->first();
echo "enabled=".(int)$s->enabled." meta_pixel=".$s->meta_pixel_id." tiktok_set=".(int)!empty($s->tiktok_pixel_id)." ga4_set=".(int)!empty($s->ga4_id)." test_code_set=".(int)!empty($s->meta_test_event_code)."\n";
App\Support\Creds::load(); $t = App\Support\Creds::get('META_CAPI_TOKEN');
echo "capi_token_set=".(int)!empty($t)." len=".strlen((string)$t)." starts_EAA=".(int)(str_starts_with((string)$t,'EAA'))."\n";
foreach (DB::table('tracking_events')->selectRaw('destination,event_name,status,count(*) n,max(created_at) last')->groupBy('destination','event_name','status')->orderBy('destination')->get() as $r) echo "$r->destination $r->event_name $r->status n=$r->n last=$r->last\n";
foreach (DB::table('tracking_events')->where('status','failed')->orderByDesc('created_at')->limit(3)->get(['destination','event_name','detail']) as $r) echo "FAIL $r->destination $r->event_name ".preg_replace('/(access_token|EAA)[A-Za-z0-9_=-]*/','[x]',substr((string)$r->detail,0,200))."\n";
if ($s->meta_pixel_id && $t) { $res = Illuminate\Support\Facades\Http::timeout(10)->get("https://graph.facebook.com/v26.0/{$s->meta_pixel_id}", ['fields'=>'name,id','access_token'=>$t]); echo "graph_status=".$res->status()." body=".preg_replace('/EAA[A-Za-z0-9]+/','[x]',substr($res->body(),0,220))."\n"; }
P
$PHP /tmp/mc.php 2>&1 | head -30; rm -f /tmp/mc.php
