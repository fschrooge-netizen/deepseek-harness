#!/usr/bin/env bash
# Check the actual local listener and settled loader without disclosing the login token.
set -euo pipefail
log="$HOME/.local/state/s2-deepseek/local-web.log"
deadline=$((SECONDS + 150))
while (( SECONDS < deadline )); do
  if grep -qE '^dsh web: http://127[.]0[.]0[.]1:3080/' "$log" 2>/dev/null; then
    code=$(curl --max-time 2 -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3080/ || true)
    case "$code" in
      200|401|403) echo "S2 Harness local web listener ready (HTTP $code)"; exit 0 ;;
    esac
  fi
  sleep 2
done
echo 'S2 Harness local web readiness timed out' >&2
exit 1
