# DeepSeek Harness performance optimization | 2026-11-30

Owner mandate: optimize the existing native WSL runtime without replacing it. Captain is the control plane; dedicated Hindsight is the memory authority; shared s2-deploy is the deployment authority. No new service, no new subscription, no provider/spend restriction or permission change.

## Baseline and measurement
Owner-supplied actual Ilmun deployment baseline is encoded in s2-execution/performance-evidence.py: 13077 s total, approximately 4740 s waiting for credentials, 348 steps, 356 tools, 232 shell jobs, 33 nonzero exits, 3 cancellations, 11 other errors, 25125980 reported tokens including 23180000 cached input, 132365 output, 4 compactions, successful failover and deployment, credential exposure. Treat these as supplied assessment figures, not independently reconstructed telemetry. No directly comparable post-change full project run exists. Do not claim a speedup or savings from unrelated tests.

## DSH-PERF register
The owner provided phase ranges rather than individual ID definitions; this mapping is the implementation batch's working allocation. READY requires a live verified capability within stated scope, USABLE requires limited tested capability, RESTRICTED indicates missing critical acceptance. New source changes are not production activation.

| ID | Scope | State | Evidence and limitations |
|---|---|---|---|
| DSH-PERF-001 | Runtime credential isolation | RESTRICTED | Existing native credential backend and secret-safe subprocess adapter reused; unrestricted same-user shell/filesystem and inherited launcher environment still allow credential access. Need separate trusted process/credential transport and negative leakage tests. |
| DSH-PERF-002 | Redaction | USABLE (source) | Recognized patterns in model-facing normal tool text, recalled memory, checkpoint inputs and Captain worker final text; fixture next request and durable event test PASS. Raw tool values, error metadata, spills, stream chunks, arguments, images, compaction/export paths and historical journals not fully covered; no guarantee of arbitrary secret detection. |
| DSH-PERF-003 | Native release credentials and infrastructure | USABLE | Shared native s2-deploy exact-commit plan with isolated child DOCKER_CONFIG; machine profiles remain authoritative. Live plan returned BLOCKED in 527 ms on dirty Ilmun repository, no build. Native publish and cold credential unlock not newly tested. |
| DSH-PERF-004 | Actual release evidence and original objective | USABLE | Real f201cc0e receipt verified by adapter, original 2026-11-30T13:09:03.541539+00:00 preserved; checkpoint MCP now delegates to existing immutable supervisor. Deployment != functional/project completion. Automatic universal objective tracking remains incomplete. |
| DSH-PERF-005 | Model routing | USABLE | Existing task classification and route selection retained, focused regressions passed; no change to owner selection or billing configuration. Real comparative performance pending. |
| DSH-PERF-006 | Repeated failures | USABLE (source) | Seven stable failure classes; second occurrence adds bounded advisory rather than denying tools. Classifier tested; live Hindsight recovery not verified. |
| DSH-PERF-007 | Memory recall before investigation | RESTRICTED | Existing scoped recall and new second-failure recall advisory; fresh direct recall timed out, second direct attempt blocked by remote client. No claim of successful new retain/recall. |
| DSH-PERF-008 | Batched independent operations | USABLE | Existing ordered native parallel tool scheduler retained; no new batching policy or measured real-project improvement. |
| DSH-PERF-009 | Efficient directory discovery | USABLE | Existing scoped search and ignore rules retained; no new search optimization in this batch. |
| DSH-PERF-010 | Background job supervision | USABLE | Existing job supervisor and worker recovery tests retained; new MCP checkpoint reuses existing supervisor; notification efficiency not newly measured. |
| DSH-PERF-011 | Deterministic deployment preflight | USABLE | Exact source, machine/production and canary checks delegated to shared engine; no production mutation. Current dirty source correctly blocks plan; clear-path acceptance still required. |
| DSH-PERF-012 | Immutable image/cache reuse | USABLE | Historical actual f201cc0e source receipt records local-reuse; shared engine remains authoritative. No new Docker build/publish. |
| DSH-PERF-013 | Metrics and Captain inspector | USABLE | Existing per-turn metadata and worker metric transport preserved; no new provider cost accounting or Captain UI release. |
| DSH-PERF-014 | Automated regression benchmarks | USABLE | Repeatable local runner records source SHA-256, suite exit and duration; does not claim live tests. |
| DSH-PERF-015 | Independent live acceptance | RESTRICTED | Fresh full provider/compaction/canary/production journey and post-change comparison pending. Actual historical deployment receipt verified independently. |
| DSH-PERF-016 | Cross-machine reproducibility and release | RESTRICTED | Canonical WSL source and existing shared infrastructure preserved; no second-machine or complete build receipt verification. |

## Evidence and operations
- New s2-execution/performance-evidence.py baseline, preflight and receipt subcommands; test-performance-evidence.py 9/9 passed in 0.052 s.
- Real native release source: ~/.local/state/s2tech-release/ilmun-noor-f201cc0e-7hwfv09a/RELEASE-RESULT.json; SHA256 f58e70ac44dc34b8afe800fc7a035286ceb01d5ce19ed0d5db4cf34321c9ca09; deployment euc4lkjt0kokaqhmxicx8q5l; image digest sha256:e00d0c2d376f9c34bc01885297b90f98d81afd041755a4fa87cfec741a0d82fe. Deployment verification is historical; separate signed-in functional verification and objective acceptance not established.
- Initial 11/11 targeted tests; expanded 190/190 routing/compaction/repeat/policy tests (12.45 s); corrected source TypeScript check passed; subsequent 21/21 targeted tests (5.91 s), including new failure classes and durable model history redaction.
- Supervisor negative fixtures (8 assertions), existing recovery smoke and Captain worker 7/7 pass. Scoped TS check initially used invalid incremental flag, then found and repaired union narrowing and unchecked indexing; final corrected scoped typecheck exit 0.
- Read-only native preflight for Ilmun f201cc0e blocked in 527 ms; uncommitted academy plan preserved. No credential values printed, no global Docker config edited.
- Dedicated Hindsight local relay /health HTTP 200; recall timeout; second direct request blocked before execution. No new Hindsight retention claim.
- No production restart, build, deployment, credential rotation, permission or provider config changes. Source remains in pre-existing dirty canonical worktree; no wholesale commit. Before activation, review exact delta and run existing native release/build procedures. Existing sessions preserved.
- Known incident: previously exposed credentials must be assessed for rotation and prior session/export exposure. New redaction cannot retroactively undo disclosure. Do not delete historic evidence indiscriminately.

## Repeatable native commands
From canonical root: python3 s2-execution/performance-evidence.py baseline; python3 s2-execution/performance-evidence.py preflight PROJECT FULL_SHA; python3 s2-execution/performance-evidence.py receipt PROJECT FULL_SHA RECEIPT_PATH; python3 s2-execution/performance-regression.py. The regression runner is local-only and stores private metadata under ~/.local/state/s2-deepseek/performance. Live model and production actions require separate actual receipts; do not present synthetic tests as live deployment proof.

## Consolidated regression and live infrastructure verification

Run 2026-11-30T13:48:54.198555+00:00 to 2026-11-30T13:50:03.698949+00:00; all 9 suites passed, 483 explicitly counted tests plus uncounted checks. Source hashes unchanged during test execution.
Receipt: `/home/faizel/.local/state/s2-deepseek/performance/regression-2hwlaofx.json`; SHA256 `26877f0e2a23674b4fb013cfbe7c18cc51198032b3900473ef14246b9fa171b0`.

| Suite | Status | Count | Duration (ms) |
|---|---|---:|---:|
| native-agent-regression | PASS | 397 | 44898 |
| native-typecheck | PASS | not reported | 19469 |
| release-evidence | PASS | 9 | 287 |
| objective-journal | PASS | not reported | 411 |
| recovery | PASS | not reported | 837 |
| captain-worker | PASS | 7 | 1917 |
| task-routing | PASS | 23 | 372 |
| efficiency-analytics | PASS | 5 | 461 |
| shared-deployment-engine | PASS | 42 | 835 |

Live native deployment doctor exit 0: Docker OK, native pass helper detected, zero runtime guard violations, no doctor blockers, Ilmun Noor production healthy on f201cc0e5606b940871166017a50044647b09b21. Read-only registry inspection exit 0 in 5.54 seconds, digest matched recorded image. This is not a fresh build, publish, cold credential unlock or end-to-end deployment test. Preflight source cleanliness blocker remains distinct from infrastructure health.


## 2026-11-30 | Native local runtime activated
<!-- DSH-LOCAL-ACTIVATION-20261130 -->

Local-ready build dashboard-20261130-local-activation, source and artifact identity matched, actual Web 13/13 and real native headless LSP completed; consolidated 9/9 plus quality/native LSP and desktop/mobile catalog tests passed. 97 existing sessions listed; both previously open historical session hashes preserved. Existing local preview, control centre and worker active, independent release hold retained. [Activation report](LOCAL-RUNTIME-ACTIVATION-2026-11-30.md). No production promotion or credential changes.


## 2026-11-30 | Post-activation real session repair
<!-- DSH-POST-ACTIVATION-20261130 -->

Native journal audit of session-d926c2f6-3696-4dc6-b028-f8f6fc74baa1: completed turn, PARTIAL recorded objective, six unfinished todos, 58 settled shell jobs (53 zero/5 nonzero), 11 failed tool envelopes and no durable goal. Goal revision recovery, todo retention, compaction guidance, exact-edit diagnostics, shell/report semantics and task-specific QA guidance repaired in source. Focused test runs 193/193 and 243/243 (30 overlap), recovery report 6/6, task policy and Chromium fixture 26/26. GitHub gh helper lacks workflow scope; credentials preserved. Existing runtime kept running; new source is not yet activated, no new live performance benchmark. See [defect and implementation register](POST-ACTIVATION-DEFECT-REPAIR-2026-11-30.md). Receipt: /home/faizel/.local/state/s2-deepseek/performance/post-activation-d926c2f6.json.


## 2026-11-30 | Post-repair local runtime activated
<!-- DSH-POST-REPAIR-LOCAL-ACTIVATION-20261130 -->

Native local-ready build dashboard-20261130-post-repair-activation; exact source/artifact identity matched, actual Web 13/13 and actual two-turn goal fixture 9/9. Missing revision safe rejection and correct retry, unfinished todo persistence and original Ilmun checklist preservation verified. Existing sessions byte-identical and local preview/worker restored; release hold retained. [Activation evidence](POST-REPAIR-RUNTIME-ACTIVATION-2026-11-30.md). No credential changes, project deployment or comparable full-project benchmark.
