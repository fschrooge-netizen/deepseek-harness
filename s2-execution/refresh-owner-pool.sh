#!/usr/bin/env bash
set -u
cd "$HOME/dev/deepseek-harness"
status=0
# Renew the direct fallback first, before potentially slow relay checks.
python3 s2-execution/probe-owner-routes.py --nvidia-only || status=1
python3 s2-execution/probe-nvidia-vision.py || status=1
python3 s2-execution/probe-owner-routes.py --direct-only || status=1
python3 s2-execution/refresh-free-routes.py || status=1
python3 s2-execution/probe-owner-routes.py || status=1
exit "$status"
