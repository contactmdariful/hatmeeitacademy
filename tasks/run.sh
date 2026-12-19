#!/usr/bin/env bash
cd "$HOME/hatmee_app" || exit 1
cat > /tmp/oc.php <<'P'
<?php
require 'vendor/autoload.php'; $app = require 'bootstrap/app.php'; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Illuminate\Support\Facades\DB;
$o = DB::table('orders')->where('order_number','HIA-261219-2FTCHV')->first(['id','status','amount','gateway','course_id','user_id','paid_at']);
if(!$o){echo "order not found\n";exit;}
echo "status=$o->status amount=$o->amount gateway=$o->gateway paid_at=".($o->paid_at?'set':'null')."\n";
echo "enrolled=".(int)DB::table('enrollments')->where('user_id',$o->user_id)->where('course_id',$o->course_id)->exists()."\n";
foreach(DB::table('tracking_events')->where('event_id','purchase_'.$o->id)->get(['destination','status']) as $t) echo "track $t->destination $t->status\n";
P
/opt/cpanel/ea-php84/root/usr/bin/php /tmp/oc.php 2>&1 | head -8; rm -f /tmp/oc.php
