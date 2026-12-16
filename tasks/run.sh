#!/usr/bin/env bash
# read-only: what would run if the scheduler were switched on? counts only
cd "$HOME/hatmee_app" && /opt/cpanel/ea-php84/root/usr/bin/php -r '
require "vendor/autoload.php"; $a=require "bootstrap/app.php"; $a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use App\Rpc\Handlers\CommerceHandlers as C;
echo "courses that would auto-publish now: ".DB::table("courses")->where("status","scheduled")->where("scheduled_at","<=",now())->count()."\n";
echo "messages waiting in outbox: ".DB::table("message_outbox")->whereIn("status",["queued","sending","retry"])->count()."\n";
foreach (DB::table("message_outbox")->select("status",DB::raw("count(*) n"))->groupBy("status")->get() as $r) echo "  outbox {$r->status}: {$r->n}\n";
$s=C::abandonedSettings();
echo "unfinished-order reminders: ".($s["enabled"]?"ON":"off").", unpaid orders in last 3 days: ".DB::table("orders")->where("status","pending")->whereNull("reminder_sent_at")->where("created_at",">=",now()->subDays(3))->count()."\n";
$c=json_decode((string)DB::table("app_settings")->where("section","like","%study%")->value("config"),true);
echo "study reminders: ".(!empty($c["enabled"])?"ON":"off")."\n";
echo "paystation pending payments to re-check: ".DB::table("payment_attempts")->where("gateway","paystation")->where("status","pending")->where("created_at",">=",now()->subHours(48))->count()."\n";
'
