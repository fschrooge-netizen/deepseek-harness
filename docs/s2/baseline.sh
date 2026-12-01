#!/usr/bin/env bash
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
printf 'Date: '; date -Iseconds
printf 'Source: '; git rev-parse HEAD
printf 'Node: '; node --version
printf 'pnpm: '; pnpm --version
free -m; df -h .
printf 'Syntax and synthetic recovery tests:\n'
node --check s2-execution/server.mjs
time node s2-execution/test-recovery.mjs
printf 'Bubblewrap smoke:\n'
bwrap --ro-bind / / --dev /dev --proc /proc --unshare-pid --die-with-parent /bin/true
echo 'PASS: bwrap launch only; not proof of full Harness confinement'
printf 'Native wrappers:\n'
for f in s2-dsh s2-dsh-job; do test -x "$HOME/.local/bin/$f" && echo "$f executable" || echo "$f missing"; done
echo 'Live model usage, cost, context, browser and Captain tests require separate evidence.'
