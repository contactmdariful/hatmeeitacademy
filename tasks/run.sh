#!/usr/bin/env bash
set -u
APP="$HOME/hatmee_app"
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
S="$APP/storage/app/private/backups/verify-course-page.php"
umask 077
cat > "$S" <<'PHPEOF'
<?php
$app = $argv[1];
require $app.'/vendor/autoload.php';
(require $app.'/bootstrap/app.php')->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
App\Support\Cms::bumpRevision();
$c = DB::table('courses')->where('slug', 'all-in-one-practical-business-growth-course')->first();
$p = json_decode((string) $c->page_sections, true);
echo "price ".(float)$c->price." | sale ".(float)$c->sale_price." | duration_ok ".(str_contains((string)$c->duration_text, '১৬') ? 'yes' : 'no')." | enabled ".(!empty($p['enabled']) ? 'yes' : 'no')." | sections ".count($p['sections'] ?? [])." | offer_ends ".($c->offer_ends_at ? (strtotime($c->offer_ends_at) > time() ? 'future' : 'past') : 'none')."\n";
foreach (glob($app.'/storage/app/private/backups/course-before-page-*.json') as $f) {
  $o = json_decode(file_get_contents($f), true);
  echo "old copy: price ".(float)$o['price']." | sale ".(float)$o['sale_price']."\n";
}
PHPEOF
$PHP "$S" "$APP" 2>&1 | tail -6
rm -f "$S"
