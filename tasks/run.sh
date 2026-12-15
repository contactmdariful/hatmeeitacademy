#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
echo "cron lines with hatmee-scheduler: $(crontab -l 2>/dev/null | grep -c hatmee-scheduler)"
cd "$HOME/hatmee_app" || exit 1
/opt/cpanel/ea-php84/root/usr/bin/php -r '
require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Illuminate\Support\Facades\DB;
echo "last integration tests:\n";
foreach (DB::table("audit_logs")->where("action","integration.test")->orderByDesc("created_at")->limit(5)->get(["entity_id","details","created_at"]) as $a) echo "  ", $a->created_at, " ", $a->entity_id, " ", mb_substr((string)$a->details,0,260), "\n";
echo "recent outbox errors:\n";
foreach (DB::table("message_outbox")->orderByDesc("created_at")->limit(6)->get(["channel","status","attempts","last_error","created_at"]) as $o) echo "  ", $o->created_at, " ", $o->channel, " ", $o->status, " ", $o->attempts, " ", mb_substr((string)$o->last_error,0,160), "\n";
App\Support\Creds::load(true);
$html = App\Support\MailLayout::wrap("Test subject", "Hello,\n\nBody text.\n\n[[Open|https://hatmeeitacademy.com]]");
echo "html bytes: ", strlen($html), "\n";
try {
  $id = App\Rpc\Comms::sendEmail("hatmeeitacademy@gmail.com", "Hatmee IT Academy — audit test", "Hello,\n\nThis is an audit test of the branded email.\n\n[[Open the Website|https://hatmeeitacademy.com]]");
  echo "SEND OK id=", $id, "\n";
} catch (Throwable $e) { echo "SEND FAILED: ", get_class($e), ": ", mb_substr(preg_replace("/\\s+/"," ",$e->getMessage()),0,500), "\n"; }
'
echo "== task end"
