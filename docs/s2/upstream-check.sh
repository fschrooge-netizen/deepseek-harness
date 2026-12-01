#!/usr/bin/env bash
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
[[ "$PWD" == "$HOME/dev/deepseek-harness" ]] || { echo 'Not canonical WSL checkout'; exit 2; }
ref=refs/s2/upstream/master
case "${1:-}" in
 --fetch) git fetch --no-tags https://github.com/deepseek-ai/deepseek-harness.git "refs/heads/master:$ref" ;;
 "") ;;
 *) echo 'Usage: upstream-check.sh [--fetch]'; exit 2 ;;
esac
printf 'Branch: '; git branch --show-current
printf 'Local HEAD: '; git rev-parse HEAD
printf 'Local changes (never overwritten):\n'; git status --short
if ! git show-ref --verify --quiet "$ref"; then echo 'No fetched upstream ref; use --fetch'; exit 0; fi
printf 'Upstream HEAD: '; git rev-parse "$ref"
printf 'Local-only / upstream-only commits: '; git rev-list --left-right --count "HEAD...$ref"
base=$(git merge-base HEAD "$ref")
printf 'Upstream changed paths (first 100):\n'; git diff --name-only "$base" "$ref" | sed -n '1,100p'
printf 'Overlapping upstream and local tracked paths:\n'
comm -12 <({ git diff --name-only "$base" HEAD; git diff --name-only HEAD; } | sort -u) <(git diff --name-only "$base" "$ref" | sort -u)
if [[ -n "$(git status --porcelain)" ]]; then echo 'INTEGRATION BLOCKED: dirty checkout; review and commit custom changes first.'; else echo 'Clean checkout; use documented merge preview and verification gates.'; fi
