#!/usr/bin/env bash
set -u
cd "$HOME/hatmee_app" || exit 1
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
cat > /tmp/ct.php <<'P'
<?php
require 'vendor/autoload.php'; $app = require 'bootstrap/app.php'; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Illuminate\Support\Facades\DB;
$n = DB::table('tracking_settings')->where('id',1)->update(['meta_test_event_code'=>null]);
try { App\Support\Boot::bump(); } catch (\Throwable $e) {}
$s = DB::table('tracking_settings')->where('id',1)->first();
echo "updated=$n test_code_set=".(int)!empty($s->meta_test_event_code)." pixel=".$s->meta_pixel_id."\n";
P
$PHP /tmp/ct.php 2>&1 | head -5; rm -f /tmp/ct.php
