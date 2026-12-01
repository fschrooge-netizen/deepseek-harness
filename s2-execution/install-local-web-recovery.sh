#!/usr/bin/env bash
# Apply the versioned drop-in to the existing local preview service.
set -euo pipefail
repo=$(cd -- "$(dirname -- "$0")/.." && pwd)
unit=s2-deepseek-local-web.service
dir="$HOME/.config/systemd/user/$unit.d"
systemctl --user show "$unit" -p LoadState --value | grep -qx loaded
mkdir -p "$dir"
install -m 644 "$repo/s2-execution/systemd/local-web-recovery.conf" "$dir/10-s2-recovery.conf"
systemctl --user daemon-reload
systemctl --user show "$unit" -p Restart -p RestartUSec -p StartLimitBurst -p StartLimitIntervalUSec -p RestartPreventExitStatus
