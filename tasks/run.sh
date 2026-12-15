#!/usr/bin/env bash
set -uo pipefail
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
cd "$(dirname "$0")/.."
echo "== task start $(date -u +%FT%TZ)"
$PHP -r '
$j = json_decode(shell_exec("uapi --output=json DomainInfo domains_data 2>/dev/null"), true);
$d = $j["result"]["data"] ?? [];
$all = array_merge($d["addon_domains"] ?? [], $d["sub_domains"] ?? []);
foreach ($all as $x) if (stripos($x["domain"] ?? "", "hatmeeitacademy") !== false) {
  echo "domain=".$x["domain"]." docroot=".str_replace(getenv("HOME"), "~", $x["documentroot"])."\n";
  $dir = $x["documentroot"];
  if (is_dir($dir)) { foreach (scandir($dir) as $f) if ($f !== "." && $f !== "..") echo "   - $f\n"; } else echo "   (folder does not exist)\n";
}
'
echo "== task end"
