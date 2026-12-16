#!/usr/bin/env bash
# read-only probe: can PHP CLI start a background program and talk over a unix socket?
/opt/cpanel/ea-php84/root/usr/bin/php -r '
echo "php ".PHP_VERSION."\n";
foreach (["exec","shell_exec","proc_open"] as $f) echo $f.": ".(function_exists($f)?"ok":"disabled")."\n";
echo "curl unix socket: ".(defined("CURLOPT_UNIX_SOCKET_PATH")?"ok":"no")."\n";
'
command -v setsid >/dev/null && echo "setsid: ok" || echo "setsid: no"
