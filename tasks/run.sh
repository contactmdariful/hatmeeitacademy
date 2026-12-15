#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
cd "$HOME/hatmee_app" || exit 1
P=/opt/cpanel/ea-php84/root/usr/bin/php
echo "cli opcache: $($P -r 'echo ini_get("opcache.enable"),"/",ini_get("opcache.enable_cli");')"
grep -h "opcache\|memory_limit\|realpath_cache" ~/hatmeeitacademy.com/.user.ini ~/hatmeeitacademy.com/php.ini 2>/dev/null | head
grep -i "lsapi\|handler\|litespeed\|cache" ~/hatmeeitacademy.com/.htaccess 2>/dev/null | head -8
echo "env drivers: $(grep -E '^(CACHE_STORE|SESSION_DRIVER|QUEUE_CONNECTION|APP_DEBUG|LOG_LEVEL)=' .env | tr '\n' ' ')"
echo "redis ext: $($P -m | grep -ci redis)  apcu: $($P -m | grep -ci apcu)  memcached: $($P -m | grep -ci memcache)"
$P -r '
$t=microtime(true);require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo "bootstrap ms: ", round((microtime(true)-$t)*1000), "\n";
use Illuminate\Support\Facades\DB;
foreach (["sessions","cache","tracking_events","audit_logs","lesson_progress","message_outbox","enrollments","profiles","support_presence","visitor_consent"] as $tb) { try { echo $tb,": ",DB::table($tb)->count(),"\n"; } catch (Throwable $e) {} }
$rows = DB::select("SELECT table_name t, ROUND((data_length+index_length)/1048576,1) mb FROM information_schema.tables WHERE table_schema=DATABASE() ORDER BY (data_length+index_length) DESC LIMIT 6");
foreach ($rows as $r) echo "size ",$r->t," ",$r->mb,"MB\n";
$reg = App\Rpc\Registry::handlers();
foreach (["lib/public.functions:getPublicCourses","lib/site.functions:getSiteSettings","lib/app-settings.functions:getAppSettings"] as $id) { if (!isset($reg[$id])) { echo "missing $id\n"; continue; } $t=microtime(true); try { $reg[$id](new App\Rpc\Ctx(null), []); } catch (Throwable $e) { echo "err ",get_class($e)," "; } echo $id," ms: ",round((microtime(true)-$t)*1000),"\n"; }
echo "rpc ids (public): "; echo implode(" ", array_slice(array_filter(array_keys($reg), fn($k)=>str_contains($k,"public")||str_contains($k,"site.")||str_contains($k,"app-settings")),0,40)), "\n";
'
echo "== task end"
