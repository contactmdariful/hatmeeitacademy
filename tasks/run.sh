#!/usr/bin/env bash
# Entry point executed on the server. Only touches ~/.hatmee_tasks, ~/hatmee_app and the demo subdomain folder.
set -uo pipefail
PHP=/opt/cpanel/ea-php84/root/usr/bin/php
cd "$(dirname "$0")/.."
echo "== task start $(date -u +%FT%TZ)"
$PHP tasks/schema_export.php
echo "== task end"
