#!/usr/bin/env bash
# read-only health check after enabling the scheduler
S=https://hatmeeitacademy.com
for p in "" courses login admin/whatsapp; do echo "/$p $(curl -s -o /dev/null -m 20 -w '%{http_code}' "$S/$p")"; done
since=$(date -u -d '12 minutes ago' '+%Y-%m-%d %H:%M:%S')
echo "errors logged in last 12 min: $(cat "$HOME"/hatmee_app/storage/logs/laravel*.log 2>/dev/null | awk -v s="$since" 'substr($0,1,1)=="[" && substr($0,2,19)>=s && /\.(ERROR|CRITICAL|EMERGENCY):/' | wc -l)"
