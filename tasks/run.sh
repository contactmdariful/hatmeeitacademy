#!/usr/bin/env bash
# Clean up the Node.js probe: stop it and delete its folder.
set -uo pipefail
pkill -u "$(id -u)" -f "hatmee_app/storage/app/private/wa-probe/probe.cjs"
sleep 1
rm -rf "$HOME/hatmee_app/storage/app/private/wa-probe"
pgrep -u "$(id -u)" -f "wa-probe/probe.cjs" >/dev/null && echo "process: still running" || echo "process: stopped"
[ -e "$HOME/hatmee_app/storage/app/private/wa-probe" ] && echo "folder: still there" || echo "folder: removed"
