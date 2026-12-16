#!/usr/bin/env bash
# read-only: does cron fire schedule:run for hatmee_app, and does the background bulk command ever appear?
APP="$HOME/hatmee_app"; PHP=/opt/cpanel/ea-php84/root/usr/bin/php
echo "crontab: schedule:run lines=$(crontab -l 2>/dev/null | grep -v '^#' | grep -c schedule:run), for hatmee_app=$(crontab -l 2>/dev/null | grep -v '^#' | grep schedule:run | grep -c hatmee_app)"
cd "$APP"
$PHP -r 'require "vendor/autoload.php"; echo "sapi=".PHP_SAPI." binary=".PHP_BINARY." finder=".var_export((new Symfony\Component\Process\PhpExecutableFinder)->find(false),true)."\n";'
: > /tmp/hatmee-seen
end=$(( $(date +%s) + 140 ))
while [ $(date +%s) -lt $end ]; do
  for p in /proc/[0-9]*; do
    c=$(tr '\0' ' ' < "$p/cmdline" 2>/dev/null) || continue
    case "$c" in *schedule:run*|*whatsapp-bulk*|*schedule:finish*)
      d=$(readlink "$p/cwd" 2>/dev/null)
      case "$d" in "$APP"|"$APP"/*) printf '%s\n' "$(printf '%s' "$c" | sed -E "s#$HOME#~#g" | cut -c1-260)" >> /tmp/hatmee-seen;; esac;;
    esac
  done
  sleep 0.3
done
echo "processes seen from hatmee_app in 140s:"
sort /tmp/hatmee-seen | uniq -c | sort -rn | head -15
rm -f /tmp/hatmee-seen
