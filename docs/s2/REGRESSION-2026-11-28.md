# Native regression continuation — 2026-11-28

- Canonical WSL repository; baseline revision 4b399c39a6d1479cd84ca591b4d7c88e24d38a96. Existing customizations preserved.
- Changed pnpm-lock.yaml (missing reasoning-recovery importer only) and added s2-execution/run-unit-regression.py. Updated living master plan and history.
- Frozen offline lockfile-only check exit 0; 423 workspace projects. Dependency peer and cycle warnings remain. No full reinstall.
- Focused ACP fixture result: 4 passed, 0 failed, 63 not selected, 15.01 s, exit 0. Receipt: ~/.local/state/s2-deepseek/regression/20261128-acp-focused/result.json.
- Actual complete unit regression initiated: run ID 20261128-full-01, native PID 456257; native addon build exit 0, 9 process-bound files discovered. Final acceptance requires both lanes to finish, exact inventory reconciliation, nonzero tests, zero failures, stable source fingerprint and independent review of skips. Broader build/typecheck/browser acceptance remains distinct.
- No changes to test assertions, deadlines, billing, normal runtime release marker or production.
- Previous ACP aggregate failures are not yet conclusively repaired; serial process-bound lane reduces contention and records evidence without skipping them.
- Provider investigation: last persisted Gemini/Cerebras failures were upstream HTTP 400 and Groq rate limited. No new compatibility fix or live verification yet. Existing eligible routes retained.
- Follow-up: inspect receipt and failure logs, repair actual failures rather than raising timeouts, then rerun affected lanes with final complete acceptance.


## Live checkpoint
Native addon build exit 0; process-bound lane passed 651/651 tests across 9/9 files, zero failures or skips, 201.45s. Thread-safe lane remains running with inventory 2978 files; PID 456257. No duplicate run or changes to monitored DSH paths. DSH-032 PARTIAL until both lanes accepted.


## 2026-11-30 | DSH-PERF performance and reliability batch
<!-- DSH-PERF-20261130 -->

Owner baseline 13077 s / 356 tool calls / 25125980 reported tokens. Source-level redaction, scoped repeated-failure advisory, native deployment preflight/receipt adapter, existing objective-journal reuse and repeatable regression runner implemented. Evidence, current READY/USABLE/RESTRICTED scope and outstanding acceptance: [performance optimization register](PERFORMANCE-OPTIMIZATION-2026-11-30.md). No new runtime/service, provider policy, production deployment or global Docker config changes. Hindsight live recall/retention and full post-change project benchmark remain outstanding. Existing source changes preserved.
