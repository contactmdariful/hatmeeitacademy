#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
cd "$HOME/hatmee_app" || exit 1
$PHP artisan hatmee:import-wp-course --wp-config="$HOME/hatmeeitacademy.com/wp-config.php" 2>&1 | cut -c1-400
echo "== audit"
$PHP -r '
require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Illuminate\Support\Facades\DB;
$cid = DB::table("courses")->where("slug","landing-page-development-mastery-course")->value("id");
echo "course: ", DB::table("courses")->where("id",$cid)->value("title"), " | status ", DB::table("courses")->where("id",$cid)->value("status"), "\n";
echo "sections ", DB::table("course_sections")->where("course_id",$cid)->count(), " lessons ", DB::table("lessons")->where("course_id",$cid)->count(), " video ", DB::table("lessons")->where("course_id",$cid)->where("lesson_type","video")->whereNotNull("video_url")->count(), "\n";
echo "enrollments ", DB::table("enrollments")->where("course_id",$cid)->where("status","active")->count(), "\n";
$ids = DB::table("enrollments")->where("course_id",$cid)->where("source","import")->pluck("user_id");
$ok = ["phone"=>0,"email"=>0,"bad"=>0,"nophone"=>0];
foreach (DB::table("users")->join("profiles","profiles.id","=","users.id")->whereIn("users.id",$ids)->get(["users.email","users.password","users.alt_password","profiles.phone"]) as $u) {
  if ($u->phone) { password_verify($u->phone,$u->password) ? $ok["phone"]++ : $ok["bad"]++; password_verify($u->email,$u->alt_password) ? $ok["email"]++ : $ok["bad"]++; }
  else { $ok["nophone"]++; password_verify($u->email,$u->password) ?: $ok["bad"]++; }
}
echo "login check: ", json_encode($ok), "\n";
echo "lessons without video: ", json_encode(DB::table("lessons")->where("course_id",$cid)->whereNull("video_url")->pluck("title"), JSON_UNESCAPED_UNICODE), "\n";
'
echo "== task end"
