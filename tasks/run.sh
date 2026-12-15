#!/usr/bin/env bash
set -uo pipefail
cd "$HOME/hatmee_app" || exit 1
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
echo "== task start $(date -u +%FT%TZ)"
$PHP artisan tinker --execute='
foreach (["lib/payments.functions:getGateways","lib/public.functions:getCourse"] as $id) {
  try { $r = App\Rpc\Registry::handlers()[$id](new App\Rpc\Ctx(null), $id==="lib/public.functions:getCourse" ? ["slug"=>"ai-business-launch-mastery"] : []); echo $id," OK ",substr(json_encode($r),0,150),"\n"; }
  catch (Throwable $e) { echo $id," ERR ",get_class($e),": ",$e->getMessage()," @",basename($e->getFile()),":",$e->getLine(),"\n"; }
}' 2>&1 | cut -c1-400
echo "logging: $(grep -E '^(LOG_|APP_DEBUG)' .env | tr '\n' ' ')"
echo "== task end"
