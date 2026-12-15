#!/usr/bin/env bash
set -uo pipefail
echo "== task start $(date -u +%FT%TZ)"
cd "$HOME/hatmee_app" && /opt/cpanel/ea-php84/root/usr/bin/php artisan hatmee:import-wp-course --wp-config="$HOME/hatmeeitacademy.com/wp-config.php" --dry-run 2>&1 | cut -c1-400
echo "== task end"
