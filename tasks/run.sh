#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
cd "$HOME/hatmee_app" || exit 1
/opt/cpanel/ea-php84/root/usr/bin/php -r '
require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Illuminate\Support\Facades\DB;
echo "lessons body with wp-content: ", DB::table("lessons")->where("body","like","%wp-content%")->count(), "\n";
echo "courses cover with wp-content: ", DB::table("courses")->where("cover_url","like","%wp-content%")->count(), "\n";
$n = DB::table("courses")->where("cover_url","like","%wp-content%")->update(["cover_url"=>null]);
echo "cleared broken covers: $n\n";
App\Support\Cms::bumpRevision();
echo "sched cron: "; echo shell_exec("crontab -l 2>/dev/null | grep -c hatmee-scheduler"), "";
echo "outbox: ", json_encode(DB::table("message_outbox")->selectRaw("status,count(*) n")->groupBy("status")->get()), "\n";
echo "students: ", DB::table("user_roles")->join("roles","roles.id","=","user_roles.role_id")->where("roles.key","student")->count(), " | enrollments active: ", DB::table("enrollments")->where("status","active")->count(), "\n";
'
echo "== task end"
