#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
cd "$HOME/hatmee_app" || exit 1
/opt/cpanel/ea-php84/root/usr/bin/php -r '
require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Illuminate\Support\Facades\DB;
$s = DB::table("site_settings")->where("id",1)->first(["site_name","logo_url","contact_email","contact_phone","social_links"]);
echo "logo_url: ", $s->logo_url, "\nsocial: ", $s->social_links, "\ncontact: ", $s->contact_email, " | ", $s->contact_phone, "\n";
echo "campaign table: ", DB::getSchemaBuilder()->hasTable("message_campaigns") ? "yes" : "no", "\n";
echo "audiences: imported_all=", DB::table("enrollments")->where("source","import")->distinct()->count("user_id"), "\n";
'
echo "== task end"
