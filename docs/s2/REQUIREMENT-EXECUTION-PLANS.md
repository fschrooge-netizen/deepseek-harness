# S2 DeepSeek Harness | Requirement execution plans

Created 2026-11-28. This is the execution companion to MASTER-PLAN.md, not a second status register. Status and evidence quoted below are the snapshot at plan creation; the living master register owns current status. All 43 IDs are covered, including maintenance/reverification of accepted items.

## Shared execution contract

For every item: inspect current implementation and governing S2 skills; confirm prerequisites; implement the complete scoped change; run targeted positive and negative checks; fix defects; run relevant integrated acceptance; record exact commands, source fingerprint, actual results, blockers and rollback. Use existing native WSL tools, one canonical checkout, shared pnpm store, free-first verified routes and private receipts. No source edits or artifact rebuild while active regression holds its lock. No unattended paid use, production writes, deploys, release-marker creation or destructive cleanup. Completed items are maintenance plans, not instructions to redo work. No PASS without direct evidence. Dependencies listed below are acceptance relationships; interdependent items are executed as a coherent batch rather than circular waits.

## DSH-001 · Canonical WSL repository and inventory

**Status at creation:** PASS. Canonical WSL path and revision verified; native Bash access verified

**Dependencies:** None.

**Implementation:** Verify physical canonical root, branch, revision, dirty/untracked ownership and native Linux toolchain; reconcile inventory and forbid new clones/worktrees.

**Acceptance and automated evidence:** Physical path and Git identity match the register; one active checkout; native Bash/Node/pnpm verified. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Stop on mismatch; restore only reviewed path/launcher configuration.

## DSH-002 · Single runtime and launcher

**Status at creation:** PASS. Single native WSL runtime and desktop launcher verified from Windows (-Check exit 0, version 0.2.3-alpha.2); old executable/source, four Windows dependency trees and obsolete launcher entries absent; release hold preserved.

**Dependencies:** 001.

**Implementation:** Preserve single desktop shortcut and native WSL launcher; check for regenerated Windows executables, packages or alternate launch paths; preserve historical data.

**Acceptance and automated evidence:** Windows -Check returns native version and correct gate; zero obsolete runtime trees or launch paths; repeat 14 retirement checks. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable conflicting shortcut/runtime only; restore previous verified native launcher if necessary.

## DSH-003 · Separate launch from build

**Status at creation:** PARTIAL. Source-loaded launcher avoids frontend rebuild; native addon and TypeScript prerequisites verified (1.632s and 5.857s); cold/warm timing pending

**Dependencies:** 001,002,032,036.

**Implementation:** Follow the [detailed DSH-003 implementation plan](#dsh-003-detailed-implementation-and-test-matrix); separate explicit maintenance build from daily launch, bind build validity to source and artifact evidence, measure cold and warm startup.

**Acceptance and automated evidence:** No implicit build/install/pull; complete build receipt valid; three service starts and five warm opens verified, negative stale/missing/busy checks; release gate unchanged. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Invalidate failed candidate, stop affected service, restore only proven compatible artifact/config state or remain on hold.

**Current practical acceptance (2026-11-28): PARTIAL.** Adaptive local build 20261128-adaptive-local-01 completed all 8 artifact steps and source/artifact checkpoint; preview active, authenticated Web checks pass. Launch separated from build. Full aggregate build and startup target benchmarks remain pending. See DAILY-CODING-ACCEPTANCE-2026-11-28.md.

**Audit 05 activation reconciliation (003, 2026-11-28):** PARTIAL/READY. Full local build adaptive-local-01 was verified previously. Audit 05 scoped host activation subsequently typechecked/bundled three changed packages, verified their hashes and restarted local Web successfully. Full-build fingerprint is historical; aggregate acceptance and startup targets outstanding. Remaining: Full build fingerprint historical; aggregate acceptance and startup targets outstanding. Evidence: SESSION-AUDIT-05-2026-11-28.md and private session-audit/20261128-moneyprinter/scoped-host-activation.json.

## DSH-004 · Plugin inventory and compatibility

**Status:** PARTIAL. 398 manifest packages and 224 unique referenced package names inventoried; ten patch files; actual enabled mounts and compatibility pending.

**Dependencies:** 001 (PASS); coordinate with 026 and 007; 032 consumes scoped results for final release, not a circular prerequisite.

**Implementation:** See [detailed seven-batch execution plan](DSH-004-PLUGIN-COMPATIBILITY-PLAN.md). Classify manifests, resolve actual profile graph, validate compatibility, repair plugin-specific regressions, exercise isolated lifecycle/permissions, publish catalog, build latest for owner testing.

**Acceptance and automated evidence:** Every manifest classified; every enabled mount accounted for; no unexplained missing enabled references; applicable focused lifecycle and approval tests pass; catalog linked; rollback demonstrated; actual local preview tested. Record source-bound private receipts. Full regression and production promotion remain independent downstream gates.

**Rollback:** Disable only affected incompatible optional plugin; restore reviewed profile; preserve owner sessions and required dependencies.

**Current practical acceptance (2026-11-28): PARTIAL.** 398/398 manifests statically compatible; 429 composed rows resolve; prior 787 distinct focused tests and 424 config checks. Actual rebuilt Web inventory: 219 entries, 189 enabled and active, zero failed/pending, 25 bundles with zero enabled broken, 4 healthy presets. Catalog now maps 183 host-mounted packages. Per-feature/optional plugin lifecycle and external ecosystem coverage remain incomplete. See DAILY-CODING-ACCEPTANCE-2026-11-28.md.

## DSH-005 · FreeLLM/9Router availability

**Status at creation:** PARTIAL. FreeLLM live native tool PASS; 9Router two timeouts; gateway typed upstream errors 43/43 and restarted HTTP 200; live provider reprobes pending

**Dependencies:** 015,039,040.

**Implementation:** Check existing FreeLLM/9Router route eligibility, model capability and zero-charge policy; diagnose timeouts and unsupported payloads; probe actual tool calls and streaming through existing gateway.

**Acceptance and automated evidence:** Each enabled route passes tool/stream probe or is explicitly unavailable with reason; no paid routes; quota recorded honestly. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Remove unverified route from eligible pool; retain working free route.

## DSH-006 · Native tool/model execution

**Status at creation:** PASS. Real native R0 recall/read completion and exit 0; FreeLLM read fixture passed

**Dependencies:** 001,005,007.

**Implementation:** Maintain native CLI/headless tests with real free inference, file read and tool completion; capture actual model and durable events.

**Acceptance and automated evidence:** Completed exit 0, expected result, matched tool calls/results and actual provider; no unauthorized mutation. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Stop job and retain receipt; revert only offending runtime configuration.

**Current practical acceptance (2026-11-28): PASS.** Prior real native recall/read and FreeLLM pass. Rebuilt runtime real free-lead coding and same-session continuation completed exit 0; native read/edit/bash; independently failing-to-passing tests, original tests preserved, zero repeated calls in two turns. See DAILY-CODING-ACCEPTANCE-2026-11-28.md.

## DSH-007 · Permission automation and owner access policy

**Status:** PASS for the revised owner-approved default. Earlier mandatory containment was superseded by the owner.

**Implementation:** Ordinary interactive and headless work uses danger-full-access and approval never regardless of workspace. Automatic model/task classification must not narrow permissions. Explicit Read-only:, Confined: and exact-file review remain optional. OS permissions, authentication, cost policy and production release approval are independent. Do not introduce artificial owner tool/workspace restrictions to compensate for incomplete acceptance.

**Evidence:** Six effective profile compositions; native filesystem and shell fixture verified cross-workspace read/write; previous owner full-access final integrated 28/28; current adaptive execution/worker tests 28/28. General host confidentiality is not the purpose of this owner-selected mode.

**Remaining:** Verify actual expanded live job/resume behavior as part of DSH-019/023/030, not as mandatory permission confinement. Retain independent receipt/cancellation checks.

**Rollback:** Explicit restricted presets are still available. Preserve owner-selected default unless explicitly changed.

## DSH-008 · Compaction and retry recovery

**Status at creation:** PARTIAL. Compaction targeted tests passed; forced live overflow pending

**Dependencies:** 006,043.

**Implementation:** Exercise native compaction under controlled overflow; preserve tool pairs, user intent and goals; enforce bounded retry and cancellation.

**Acceptance and automated evidence:** Forced overflow and compaction recover once within budget, no infinite loops or duplicate side effects; focused regression passes. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable new retry hook; use prior bounded compaction policy.

**Owner adaptive execution policy (2026-11-28):** Progress-aware overflow policy requires strictly smaller durable context; retain latest explicit instruction and do not commit after cancellation. Adaptive headroom/summary sizing from route capacity and measured history implemented; focused source checks and rebuilt-runtime acceptance tracked in adaptive policy receipt. Real provider overflow and goal lifecycle pending. Do not restore superseded artificial S2 caps. See docs/s2/ADAPTIVE-EXECUTION-POLICY-2026-11-28.md for exact controls, evidence and outstanding acceptance.

## DSH-009 · Context overhead audit

**Status at creation:** PARTIAL. Controlled repeatable benchmark runner implemented; actual review 53.65s with model and token receipt; inspection vs standard comparison pending

**Dependencies:** 011,018,025.

**Implementation:** Measure context by source (skills, memory, tools, history), compare narrow vs standard modes with controlled repeated tasks; remove redundant injections.

**Acceptance and automated evidence:** Three matched runs per case, actual input/cache/output tokens and quality evidence; report variance and no unsupported savings claims. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Restore previous context policy if quality or correctness degrades.

## DSH-010 · Hindsight

**Status at creation:** PARTIAL. Native project retain, completed ingestion status and matching recall PASS; full cross-project negative isolation acceptance pending

**Dependencies:** 001,007,018.

**Implementation:** Verify canonical bank mapping for all registered projects; test retain/status/recall and cross-project negatives with synthetic markers; check tunnel failure behavior.

**Acceptance and automated evidence:** Correct-bank recall succeeds, cross-bank/unknown-root and model-selected bank attempts denied; no credentials exposed. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable memory injection/tools on mismatch; retain dedicated service and existing banks.

## DSH-011 · Baseline and benchmark harness

**Status at creation:** PARTIAL. Repeatable native benchmark runner and independent workflow verifier; actual review proof PASS, comparative matrix pending

**Dependencies:** 006,025,038.

**Implementation:** Run repeatable inspection, standard and review benchmark matrix on same fixture and recorded route; capture actual model, latency, tool calls, tokens and success.

**Acceptance and automated evidence:** Three repeats per case; raw and summary receipts reconcile; compare only comparable successful tasks; no guessed costs. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Keep failed runs; revert benchmark harness defect, not results.

## DSH-012 · Automatic task classification

**Status at creation:** PARTIAL. Native inspection/standard/PTC and bounded review classification implemented; 21/21 integrated tests; broader automatic selection pending

**Dependencies:** 007,011,016,020.

**Implementation:** Define task classes and escalation rules for read-only, standard, PTC and review; test representative and ambiguous requests, including no-write constraints.

**Acceptance and automated evidence:** All declared classification fixtures route correctly; actual native execution proves strategy; no permission expansion on fallback. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Fall back to conservative tested policy, not unrestricted execution.

**Owner adaptive execution policy (2026-11-28):** Ordinary reads/development and PTC retain full access, lightweight routing does not narrow tools. Explicit optional restricted strategies only. Removed local objective and wall-clock ceilings. Broader automatic classification and actual multi-job acceptance pending. Do not restore superseded artificial S2 caps. See docs/s2/ADAPTIVE-EXECUTION-POLICY-2026-11-28.md for exact controls, evidence and outstanding acceptance.

## DSH-013 · Reasoning selection

**Status at creation:** PARTIAL. Verified lightweight route for narrow inspection, actual requested/returned models and native fallback; effort policy and benchmark pending

**Dependencies:** 005,011,012.

**Implementation:** Map model capabilities and reasoning-effort support; choose lightest verified route for task class; benchmark escalation on difficult tasks.

**Acceptance and automated evidence:** Same correctness target with recorded actual model/effort; unsupported effort not sent; fallback preserves policy and cost eligibility. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Restore verified default selection; quarantine invalid combinations.

## DSH-014 · Cross-provider fallback

**Status at creation:** PASS. Controlled lead 503 to actual FreeLLM, native read and completed exit 0

**Dependencies:** 005,039,040.

**Implementation:** Maintain controlled real lead-failure to free fallback fixture; cover same-account quota vs different account and no-paid behavior.

**Acceptance and automated evidence:** Real fallback returns completed native tool receipt and no duplicate side effect; no chargeable fallback. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable failing route; restore known verified free route.

## DSH-015 · Health and cost registry

**Status at creation:** PARTIAL. Gateway typed upstream statuses and no upstream body leakage, 43/43 tests; restarted health HTTP 200; provider coverage and actual cost reporting pending

**Dependencies:** 005,025,039.

**Implementation:** Record provider health, actual HTTP status, latency, quota source, eligibility and usage/cost provenance; avoid raw response/credential logging.

**Acceptance and automated evidence:** Healthy and failure probes reconcile with gateway; unknown cost/quota represented as unknown; no secret leakage. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable incorrect route/metric; retain previous verified registry values.

## DSH-016 · Tool selection

**Status at creation:** PARTIAL. Narrow read/PTC and fixed review tool selection verified; generalized dynamic selection pending

**Dependencies:** 007,012.

**Implementation:** Map task class to necessary native tools and skills; test dynamic selection, unknown tools and attempts to invoke disallowed tools.

**Acceptance and automated evidence:** Required capabilities available; unrelated write/exec/retain absent in read-only mode; negative calls denied. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Restore smaller tested allowlist.

**Owner adaptive execution policy (2026-11-28):** Ordinary native tools and PTC use full owner access, restored native workflow capacity and CPU-aware concurrency/depth. Explicit review and restricted scopes remain optional. General automatic tool selection and live extended delegation pending. Do not restore superseded artificial S2 caps. See docs/s2/ADAPTIVE-EXECUTION-POLICY-2026-11-28.md for exact controls, evidence and outstanding acceptance.

**Audit 05 activation reconciliation (016, 2026-11-28):** PARTIAL/USABLE. Native tools, PTC and adaptive execution remain full-access. Audit 05 uses step-local committed tool events instead of full-history rescans; targeted search advice without command blocking. Scoped host activation and 150/150 focused tests passed. General intelligent tool selection and vision routing pending. Remaining: General automatic tool selection and compatible verified vision routing pending. Evidence: SESSION-AUDIT-05-2026-11-28.md and private session-audit/20261128-moneyprinter/scoped-host-activation.json.

## DSH-017 · Skills loading

**Status at creation:** PARTIAL. Native custom skill root wired for headless tasks; 12 skill names inventoried; live Captain fixture requested skill; unique legacy skills and interactive integration pending

**Dependencies:** 001,004,007.

**Implementation:** Inventory native and legacy skills by hash; review unique skills and portable paths; integrate approved skills in headless and interactive modes without duplicating roots.

**Acceptance and automated evidence:** Each approved skill loads from one canonical source; no stale Windows paths; real native load and denial fixtures pass. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Revert skill mapping; preserve unique source until verified.

**Current practical acceptance (2026-11-28): PASS.** 174 migrated native skills plus s2-autonomous-delivery = 175/175 discovered and loaded in interactive/headless registry; project overrides and unknown-skill rejection pass. 113/113 focused suite, 897 shared files/122 references verified. Authenticated Web slash selector passes four representative skills including user-only marker behavior; native alias resolves within WSL. See DAILY-CODING-ACCEPTANCE-2026-11-28.md.

## DSH-018 · Memory efficiency

**Status at creation:** PARTIAL. Scoped native retain/status/recall completed and compact stable fact returned; controlled relevance/latency and retention efficiency pending

**Dependencies:** 010,011.

**Implementation:** Measure recall latency, relevance and tokens for focused vs broad queries; optimize existing Hindsight bank policies and compact retained facts.

**Acceptance and automated evidence:** Three repeat trials per query; exact expected facts returned, cross-bank negatives pass, latency/token measurements recorded. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Restore previous bank-specific recall settings; no global reset.

**Audit 05 activation reconciliation (018, 2026-11-28):** PARTIAL/USABLE. Canonical bank mapping now includes exact MoneyPrinterTurbo bank; physical root/sibling isolation fixture passes. Native retain/status/recall previously verified; latest mapping activated in scoped host build. Measured relevance and latency acceptance pending. Remaining: Actual post-activation recall for this workspace and full relevance/latency measurements pending. Evidence: SESSION-AUDIT-05-2026-11-28.md and private session-audit/20261128-moneyprinter/scoped-host-activation.json.

## DSH-019 · Native goals

**Status at creation:** PARTIAL. Exact owner/project-bound native session resume, preserved permissions and no replay branch; fixture tests and Captain typecheck PASS; real resumed session and goal lifecycle pending

**Dependencies:** 007,023,024,030.

**Implementation:** Exercise actual native session continuation in same project; prove goal persistence, progress, interruption and recovery, no duplicate replay.

**Acceptance and automated evidence:** Same native session ID, increasing turn, previous context retained, no cross-owner/project resume or branch; interrupted goal resumes once. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Cancel failed job; preserve original session; disable resume route until repaired.

**Owner adaptive execution policy (2026-11-28):** Resume policy preserves standard, minimal-read, PTC and confined modes; owner/project-bound worker fixture and actual session argument preserved. Real resumed-session and goal lifecycle pending; exact one-shot review not replayed. Do not restore superseded artificial S2 caps. See docs/s2/ADAPTIVE-EXECUTION-POLICY-2026-11-28.md for exact controls, evidence and outstanding acceptance.

**Current practical acceptance (2026-11-28): PARTIAL.** Real native resume on exact same session after initial coding job now PASS: two completed turns, regression test added, existing tests preserved, no repeated tool calls. Native goal lifecycle, interruption/recovery and remote resume acceptance remain pending. See DAILY-CODING-ACCEPTANCE-2026-11-28.md.

**Batch A current evidence (2026-11-28):** 142/142 focused goal tests pass. Compiled native goal driver/JSONL fixture passed graceful runtime teardown mid-round, same-session and same-goal identity, original objective, disarmed rehydration, explicit resume, exactly two admitted rounds and no repeated committed effect. Previous actual free-route coding/resume independently passed. Actual model goal recovery, hard crash, automatic scheduling and authenticated Captain resume remain pending. See docs/s2/GOAL-RECOVERY-2026-11-28.md. No historical session auto-arming.

**Batch A checkpoint 02 (2026-11-28): PARTIAL.** Real free-route model created native goal and checkpoint, isolated headless process SIGKILL, same session and goal reopened disarmed, explicitly rearmed and completed with exact-once fixture file effects and completed todos. 142 focused goal tests and compiled graceful-round fixture also pass. Autonomous positive model rounds, ambiguous pre-commit crash and remote/scheduled recovery remain pending. See GOAL-RECOVERY-2026-11-28.md and private goal-acceptance/20261128-02/receipt.json.

## DSH-020 · Bounded delegation

**Status at creation:** PASS. Actual native bounded review workflow: two child starts and two completed child ends, approved reads verified, zero unauthorized successful calls; one reviewed workflow scope

**Dependencies:** 007,016,028.

**Implementation:** Maintain bounded native review/delegation workflow and extend approved scopes only; independently verify child start/end and approved files.

**Acceptance and automated evidence:** Two real specialist children complete; zero unauthorized successes; parent/child receipts reconcile; limits honored. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Cancel bounded workflow; return to single-agent mode.

**Owner adaptive execution policy (2026-11-28):** Actual verified two-child review remains available explicitly. Ordinary tasks now restore native workflow capacity, CPU-aware delegation and child interruption; source tests pass for policy, wider live delegation not yet independently verified. Do not restore superseded artificial S2 caps. See docs/s2/ADAPTIVE-EXECUTION-POLICY-2026-11-28.md for exact controls, evidence and outstanding acceptance.

## DSH-021 · Verification contract

**Status at creation:** PARTIAL. Independent native child/browser fixture verification; actual Ilmun manifest/script/media integrity 297/297 and focused 22/22; authenticated end-to-end project acceptance pending

**Dependencies:** 011,022,038.

**Implementation:** Define verification contract for code, tests, actual app behavior and deliverable; separate process success from project acceptance.

**Acceptance and automated evidence:** Positive/negative fixtures, real output and independent acceptance receipt; no false pass for missing evidence. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Mark unverified result partial; retain failed receipt; restore tested verifier.

**Current practical acceptance (2026-11-28): PARTIAL.** Actual coding fixture baseline failed, model corrected implementation, original test file hash unchanged, independent test execution passes; resumed regression addition independently passes. Prior Ilmun 297 asset and 22 focused checks pass. Authenticated project-specific live verification pending. See DAILY-CODING-ACCEPTANCE-2026-11-28.md.

## DSH-022 · Mobile/browser QA

**Status at creation:** PARTIAL. Actual installed Chromium mobile 390x844 and desktop 1440x900 positive/negative fixture tests pass; actual app route and visual acceptance pending

**Dependencies:** 003,021,030,033.

**Implementation:** Use existing Playwright and installed Chromium against actual authorized preview routes; check mobile 390x844 and desktop 1440x900, auth, layout and interaction.

**Acceptance and automated evidence:** No horizontal overflow, unexpected console errors or failed essential requests; real screenshots and interaction evidence for both viewports. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Stop preview test only; revert scoped UI change; preserve auth and data.

## DSH-023 · Headless execution

**Status at creation:** PASS. Native headless wrapper real DeepSeek and Captain read-only jobs passed

**Dependencies:** 001,006,007.

**Implementation:** Exercise canonical wrapper across approved projects with real native inference; validate stdin, timeouts, cancellation and single-job locking.

**Acceptance and automated evidence:** Exit 0 and durable complete event on approved fixtures; invalid project and conflicting job rejected. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Cancel affected process; preserve session and lock; restore wrapper.

**Owner adaptive execution policy (2026-11-28):** Prior native headless jobs passed. Local wrapper now accepts existing workspace paths, no S2 wall-clock/prompt ceiling; shared maintenance locks plus per-workspace write coordination allow independent work. Policy/parallel-worker fixtures pass; actual concurrent provider jobs pending. Do not restore superseded artificial S2 caps. See docs/s2/ADAPTIVE-EXECUTION-POLICY-2026-11-28.md for exact controls, evidence and outstanding acceptance.

## DSH-024 · Recovery and journals

**Status at creation:** PASS. Synthetic journal recovery, revision, concurrency and completion-gate tests passed

**Dependencies:** 019,023.

**Implementation:** Test durable journals for interrupted jobs, concurrent access, idempotent resume and cleanup after crashes.

**Acceptance and automated evidence:** Interrupted record preserved, no automatic replay, owner-bound resume, atomic receipt and no duplicate work. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Restore last valid journal reader; retain incomplete evidence.

**Batch A checkpoint 02 (2026-11-28): PASS.** Journal and compiled graceful goal recovery verified; actual model checkpoint then SIGKILL and exact resume passed, no replay of first file effect. Native shared task dependency graph and task completion/revisions restored across JSONL restart; 153 team/todo tests pass. See GOAL-RECOVERY-2026-11-28.md and private goal-acceptance/20261128-02/receipt.json.

## DSH-025 · Execution metrics

**Status at creation:** PARTIAL. Actual strategy/model/token/time/tool metrics now exposed via worker and Captain integration UI source; cost unknown, broader coverage/browser pending

**Dependencies:** 006,011,038,041.

**Implementation:** Aggregate actual metadata-only per-turn and child usage, elapsed time, errors, repeated calls and provider; expose provenance.

**Acceptance and automated evidence:** Reconcile native event counts with UI/export; child vs parent totals explicit; unknown cost not invented. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable faulty aggregation only; preserve raw private metadata receipts.

**Current practical acceptance (2026-11-28): PARTIAL.** Rebuilt live coding and resumed turns both have actual route, token, timing and call receipts; zero repeat calls. Captain metrics UI source exists; actual billing and broader live UI coverage pending. See DAILY-CODING-ACCEPTANCE-2026-11-28.md.

**Audit 05 activation reconciliation (025, 2026-11-28):** PARTIAL/USABLE. Live turn receipts and audit 05 archive analysis: 529 events, 71 calls, zero exact repeats, 20 retries, 4,476,086 reported tokens including cache. Focused fix receipt 150/150. Post-fix comparative performance not yet measured. Remaining: Actual cost unknown; no measured post-fix speedup yet. Evidence: SESSION-AUDIT-05-2026-11-28.md and private session-audit/20261128-moneyprinter/scoped-host-activation.json.

## DSH-026 · Approved plugin catalog

**Status at creation:** PARTIAL. 398 manifest packages/224 profile references inventoried; empty retired directory removed; approval and compatibility catalog pending

**Dependencies:** 004,007.

**Implementation:** Create approved plugin catalog from actual shipped manifests and profile references; classify compatibility, permissions, version and review status.

**Acceptance and automated evidence:** Every plugin has status and provenance; unapproved plugins not activated; enable/disable tests pass. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Revoke approval/disable affected plugin; restore known-good profile.

**Current practical acceptance (2026-11-28): PASS.** Canonical 398-package catalog with manifest provenance, version, static compatibility, selection classification and separately timestamped live host/preset mount evidence. 183 mapped active host packages; 189 active entries, 4 healthy presets, no enabled experimental or broken bundles. Existing lifecycle tests pass. Desktop/mobile catalog filters verified. External candidate review separate. See DAILY-CODING-ACCEPTANCE-2026-11-28.md.

## DSH-027 · Performance UI

**Status at creation:** PARTIAL. Captain history/metrics/verification plus resume controls; TypeScript exit 0; authenticated actual mobile/desktop UI pending

**Dependencies:** 025,030,041.

**Implementation:** Wire Captain performance panel to durable metrics and history, accurate completion state and resume; test authenticated responsive UI.

**Acceptance and automated evidence:** Real native receipt displayed with correct model, timing, usage and state; mobile and desktop interaction verified. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable new panel feature flag; retain underlying receipt API.

## DSH-028 · Reusable workflows

**Status at creation:** PARTIAL. One reusable fixed native bounded review workflow, two actual children and independent durable proof PASS; additional workflow families and scheduler integration pending

**Dependencies:** 007,012,020,024.

**Implementation:** Extend existing native workflow templates for inspection, review and bounded implementation; validate permissions, limits and cancellation.

**Acceptance and automated evidence:** Each workflow exercised with positive and negative fixture, durable events and no unauthorized mutation. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable only failed workflow; fall back to single-agent mode.

**Current practical acceptance (2026-11-28): PARTIAL.** Existing native two-child review verified. Added reusable native s2-autonomous-delivery skill with coding/debugging/audit/resume/browser QA variants, load verified in both configurations. Actual direct coding and same-session repair/test cycle passes. Automatic skill invocation and full specialist multi-agent/scheduled workflow lifecycle remain pending. See DAILY-CODING-ACCEPTANCE-2026-11-28.md.

**Batch A checkpoint 02 (2026-11-28): PARTIAL.** Native two-child review, delivery skill and actual coding/resume verified; 153 native team/todo tests including dependent task restart and no prerequisite replay. Explicit Autonomous: or Goal: headless mode enables native board while preserving full access; 29 wrapper tests and effective composition pass. Actual model-driven shared team and scheduler lifecycle pending. See GOAL-RECOVERY-2026-11-28.md and private goal-acceptance/20261128-02/receipt.json.

## DSH-029 · Scheduled/event jobs

**Status at creation:** PARTIAL. Gated route refresh systemd timer installed; full scheduler/event lifecycle pending

**Dependencies:** 023,024,028.

**Implementation:** Use existing host scheduler/systemd for scoped schedule/event workflows; implement idempotence, concurrency, failure reporting and cancellation.

**Acceptance and automated evidence:** One scheduled and one event-driven synthetic job execute once, recover and cancel correctly; no uncontrolled paid/deploy actions. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable affected timer/event trigger and retain receipts.

**Owner adaptive execution policy (2026-11-28):** Existing twice-daily R0 gateway refresh timer no longer depends on production approval; native readiness required. Unit reloaded, no immediate inference. General scheduling/event lifecycle and scheduled refresh execution pending. Do not restore superseded artificial S2 caps. See docs/s2/ADAPTIVE-EXECUTION-POLICY-2026-11-28.md for exact controls, evidence and outstanding acceptance.

**Session audit 05 (2026-11-28):** Model turn failure and native completed background render are distinct. Use job-settled receipts and durable registered recovery; staged unattended component not integrated. See SESSION-AUDIT-05-2026-11-28.md.

**Audit 05 activation reconciliation (029, 2026-11-28):** PARTIAL/USABLE. Existing R0 route refresh and native job settlement verified. Audit 05 completed background operations despite failed inference. Registered unattended recovery component staged, not installed; automatic recovery pending. Remaining: Automatic unattended recovery and full scheduler lifecycle pending. Evidence: SESSION-AUDIT-05-2026-11-28.md and private session-audit/20261128-moneyprinter/scoped-host-activation.json.

## DSH-030 · Captain integration

**Status at creation:** PARTIAL. Owner-bound resume worker/API/UI, integrated 21/21 and Captain typecheck PASS; worker restarted active with unauthenticated HTTP 401; live resume/private production transport/browser pending

**Dependencies:** 002,007,019,022,023,025,027.

**Implementation:** Retarget existing private Captain transport to native worker; preserve scoped auth, owner isolation, history, exact resume and cancellation; verify actual preview and approved live release.

**Acceptance and automated evidence:** Authenticated native job and resume through real Captain transport, unauthorized access rejected, correct UI on mobile/desktop, no duplicate Windows execution. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable integration flag; revert transport config; retain native worker and release hold.

**Owner adaptive execution policy (2026-11-28):** Private worker supports parallel independent projects with host resource admission and long objectives; owner authentication/idempotency/cancellation preserved. Captain API/UI source aligned; live production transport and deployed interface remain unverified. Production hold separate from local use. Do not restore superseded artificial S2 caps. See docs/s2/ADAPTIVE-EXECUTION-POLICY-2026-11-28.md for exact controls, evidence and outstanding acceptance.

**Unified Control Centre (2026-11-28):** Unified existing local Control Centre, Captain tab: authenticated read-only /api/captain; 12 fixed endpoint checks, 49 canonical Captain capability ledger entries, 10 copyable CT-01–10 signed-in test prompts with prerequisites/expected results and cross-linked DSH IDs. Browser desktop 1440x900 and mobile 390x844 PASS; clipboard exact, no overflow or errors, unauthorized API 401. Public Captain /captain/api/health HTTP 200 v0.2.0 revision f48057fea5a32e393b52705cbe59f8f060cbdca2; readiness HTTP 200, integrations unauthenticated HTTP 401, local preview HTTP 503. Native authenticated worker 200, freeOnly/eligible true, ready false, release marker absent, 0 active jobs. Hindsight, S2 Gateway, 9Router, MoneyPrinterTurbo API/WebUI and Ollama reachable at snapshot; DeepSeek Web protected 401. No signed-in Captain job, quota consumption or production deployment. Do not treat health or historical ledger as end-to-end acceptance. Next test CT-01, then verified R0 routing and memory, then CT-04/05 only when separately approved native bridge execution is ready; compare actual receipts. No second control plane or duplicate master plan. Dashboard restart only; DeepSeek and Captain worker PIDs unchanged. Private receipts: ~/.local/state/s2-deepseek/control-centre/captain-acceptance/.

## DSH-031 · Controlled self-optimization

**Status at creation:** PARTIAL. Source-fingerprinted acceptance and benchmark runners; exact failed-file repair runner implemented and executing; automated safe promotion pending

**Dependencies:** 011,021,032,038.

**Implementation:** Automate evidence-driven optimization candidates, controlled benchmark and targeted/full regression; only promote reviewed verified changes.

**Acceptance and automated evidence:** Negative candidate rejected, accepted candidate meets correctness and performance criteria, source/receipt binding preserved. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Revert candidate through reviewed change; retain baseline and failed evidence.

## DSH-032 · Full regression suite

**Status at creation:** PARTIAL. Full run 2987 files, 61152 reported passed, 262 failed, 261 skipped, 43 failed files, 3 unhandled errors; scoped Git 2.56.1, fixture umask, catalog residue and doc corrected; repair-01 running exact 43 files, native addon/TS build PASS; final rerun and full regression pending

**Dependencies:** 001,004,007,008,043.

**Implementation:** Finish current exact 43-file repair lane; group remaining failures, fix root causes, rerun affected suites, then full inventory with native prerequisites and fixed source fingerprint.

**Acceptance and automated evidence:** Every discovered file reported; zero unexpected failures/unhandled errors; all skips justified, source unchanged; independent receipt exit 0. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Keep gate closed; retain failed receipts; restore reviewed change only when needed.

## DSH-033 · Real Ilmun Noor deliverable

**Status at creation:** PARTIAL. Actual native Ilmun job exit 0, 92 calls/results; consolidated production source, exact version and realpath/SHA checks; independent 22/22 tests, TypeScript exit 0, actual 144 manifests/144 scripts/9 media verified, zero failures; authenticated live DB/browser acceptance pending

**Dependencies:** 007,021,022,023.

**Implementation:** Finish Ilmun Review Studio real deliverable using live DB through existing authorized tunnel, no migration/write without approval; verify actual asset range/auth behavior and approved browser workflow.

**Acceptance and automated evidence:** 22 focused checks, TypeScript and 297 integrity proofs retained; authenticated list/detail/media and version/role checks pass; no unauthorized DB mutation. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Revert scoped app change or disable affected review route; preserve originals and database.

## DSH-034 · Remove superseded Windows runtime

**Status at creation:** PASS. Owner-authorized Windows runtime retirement: vendor executable and old D/H source absent; four generated dependency trees and stale scripts/shortcuts removed. Historical data/shared skills preserved; Captain transport replacement and web release remain separate acceptance gates.

**Dependencies:** 001,002.

**Implementation:** Maintain runtime retirement checks, protect historical profile data and shared skills; do not delete remaining private transport until DSH-030 verifies replacement.

**Acceptance and automated evidence:** No superseded Windows runtime, old launcher or generated dependency trees; historical data intact; transport status recorded separately. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Restore only the native launch path; never reintroduce an unverified vendor runtime.

## DSH-035 · Operational documentation

**Status at creation:** PASS. Living master plan, dated consolidated repair evidence/history and deterministic 43-row reporting maintained

**Dependencies:** All.

**Implementation:** Maintain master register, per-item plans, history, evidence and blockers; update after every work batch and validate exact IDs.

**Acceptance and automated evidence:** All 43 IDs and plans present once; evidence and next steps for every item; historical failures retained. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Restore missing document from Git/history and reconcile status against evidence.

## DSH-036 · Safe upstream synchronization

**Status at creation:** PARTIAL. Read-only upstream fetch/check script; reviewed custom commits and merge acceptance pending

**Dependencies:** 001,003,032.

**Implementation:** Use existing read-only upstream fetch/check, review dirty changes, preserve custom source and private profiles; merge in idle window only with recovery ref.

**Acceptance and automated evidence:** Reviewed diff/merge, pinned dependencies, build and acceptance pass; no auto-pull at startup; rollback rehearsed. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Abort uncommitted merge or reviewed revert; restore compatible runtime artifacts.

## DSH-037 · Duplicate loop prevention

**Status at creation:** PARTIAL. Scoped read/search hard guard tested; general commands and global budgets pending

**Dependencies:** 007,012,024,025.

**Implementation:** Extend duplicate detection from read/search to safe operation-aware command and tool budgets; distinguish intentional retries and changing results.

**Acceptance and automated evidence:** Repeated identical no-progress fixture stops; legitimate retries and changing state continue; bounded cancellation and no duplicate writes. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable new rule only; keep existing tested read/search protection.

**Owner adaptive execution policy (2026-11-28):** Preserve six identical read/search-result circuit breaker with changed-results/user reset; no general shell/write/polling ceiling. Progress recovery renews output allowance after distinct structured tool results. General no-progress recovery and live acceptance pending. Do not restore superseded artificial S2 caps. See docs/s2/ADAPTIVE-EXECUTION-POLICY-2026-11-28.md for exact controls, evidence and outstanding acceptance.

**Session audit 05 (2026-11-28):** Add targeted discovery/pruning, reusable asset index and semantic no-progress acceptance; 0 exact duplicate calls in this export, so do not lower the exact-repeat limit. See SESSION-AUDIT-05-2026-11-28.md.

**Audit 05 activation reconciliation (037, 2026-11-28):** PARTIAL/USABLE. Exact identical-result circuit breaker unchanged. Audit 05 had zero exact repeats but overlapping broad discovery; targeted search advisory and step-local event processing activated, 150/150 focused tests. General semantic detection and measured live improvement pending. Remaining: Advisory is not semantic deduplication; performance benefit not yet measured. Evidence: SESSION-AUDIT-05-2026-11-28.md and private session-audit/20261128-moneyprinter/scoped-host-activation.json.

## DSH-038 · Trustworthy verification receipts

**Status at creation:** PARTIAL. Native durable child proof, source-fingerprinted acceptance, exact failed-file receipt verification and real asset integrity 297/297; live project/browser acceptance pending

**Dependencies:** 011,021,025,032.

**Implementation:** Bind receipts to source, test inventory, command exits, actual tool events and output; reject stale, empty or mismatched evidence.

**Acceptance and automated evidence:** Positive receipt independently verified; tampered/empty/nonzero/missing-file receipts rejected; private data excluded. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Reject suspect receipt; restore verifier; do not mark work complete.

**Current practical acceptance (2026-11-28): PARTIAL.** Live coding and exact resume verified independently against actual files and tests; original test hash preserved, two completed turns with no repeated calls; source/artifact-bound consolidated evidence and existing Ilmun 297 asset checks. Full authenticated production/project flow remains pending. See DAILY-CODING-ACCEPTANCE-2026-11-28.md.

**Audit 05 activation reconciliation (038, 2026-11-28):** PARTIAL/USABLE. Prior real coding and exact resume independently verified. Audit 05 confirms completed disposable test operations despite failed inference; compiled host evidence hashes verified, 150 focused tests. Output quality excluded by owner. General unattended completion and production acceptance pending. Remaining: No automatic recovery for every job or commercial output evaluation. Evidence: SESSION-AUDIT-05-2026-11-28.md and private session-audit/20261128-moneyprinter/scoped-host-activation.json.

## DSH-039 · Shared provider quota federation

**Status at creation:** PARTIAL. Artificial caps removed; four direct accounts eligible; relay usage remains outside central ledger

**Dependencies:** 005,015,040.

**Implementation:** Federate existing free provider/relay quotas through gateway ledger; account scope, concurrency and upstream limits; unknown limits not fabricated.

**Acceptance and automated evidence:** Each eligible account and relay usage reconciles; natural 429 and cross-account routing fixtures; no automatic paid request. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Exclude unmetered/unknown-cost route from automatic selection.

## DSH-040 · Real provider failover

**Status at creation:** PARTIAL. Controlled actual fallback PASS; gateway typed upstream status and redacted body (43/43), restarted health 200; real provider reprobes/natural quota/whole-turn deadline pending

**Dependencies:** 005,014,015,039.

**Implementation:** Probe existing providers with representative structured calls, verify typed errors and bounded whole-turn failover; natural or controlled quota failure.

**Acceptance and automated evidence:** Actual fallback success or explicit exhaustion within one deadline; no unauthorized paid fallback, duplicate writes or raw error leaks. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Open circuit for offending route; retain verified free route and receipts.

**Owner adaptive execution policy (2026-11-28):** Removed two-switch cap; distinct compatible R0 routes exhausted without cycling. Synthetic multi-route acceptance plus earlier actual FreeLLM fallback. Live complete provider pool/metadata verification pending; no paid fallback. Do not restore superseded artificial S2 caps. See docs/s2/ADAPTIVE-EXECUTION-POLICY-2026-11-28.md for exact controls, evidence and outstanding acceptance.

**Session audit 05 (2026-11-28):** 43/43 source regression; explicit gateway preflight skip with structured evidence. Rebuild and verify actual runtime when safe. Vision capability selection and provider-pool recovery pending. See SESSION-AUDIT-05-2026-11-28.md.

**Audit 05 activation reconciliation (040, 2026-11-28):** PARTIAL/USABLE. Existing distinct verified R0 fallback retained. Audit 05 explicit structured gateway circuit/ledger preflight bypass activated after 150/150 focused tests, three scoped host packages and Web restart. Normal transient retries preserved. Actual post-fix failover and verified vision routing pending. Remaining: Live provider pool availability, vision capability, post-fix live failover unverified. Evidence: SESSION-AUDIT-05-2026-11-28.md and private session-audit/20261128-moneyprinter/scoped-host-activation.json.

## DSH-041 · Automatic session analytics

**Status at creation:** PASS. Native live metadata-only per-turn receipt and prior exported-session audits verified

**Dependencies:** 025,038.

**Implementation:** Maintain automatic metadata-only durable per-turn analytics; validate on native and resumed sessions, missing usage and child events.

**Acceptance and automated evidence:** Actual session/turn IDs reconcile, counters accurate, missing usage unknown, no prompt/result secrets persisted. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable faulty collector; retain existing private receipts.

**Current practical acceptance (2026-11-28): PASS.** Rebuilt live coding and same-session resume metadata receipts include actual requested/reported model, tool counts, input/output/cache usage and repeated calls; both completed with zero repeated calls. Cost remains unknown, not fabricated. See DAILY-CODING-ACCEPTANCE-2026-11-28.md.

## DSH-042 · English research translation

**Status at creation:** PASS. Chinese research translated and documented

**Dependencies:** 035.

**Implementation:** Maintain English research translation with provenance, separate translated source from implementation claims and update when reviewed research changes.

**Acceptance and automated evidence:** Source/translation coverage reconciled and limitations cited; no unsupported feature claims. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Correct translation with dated note; preserve original research.

## DSH-043 · Output-limit recovery

**Status at creation:** PARTIAL. Native bounded continuation and tests passed; recovery documentation corrected; live truncation acceptance pending

**Dependencies:** 007,008,024.

**Implementation:** Force native output-limit termination with controlled fixture and real free route when eligible; ensure structured tool fragments never execute without validation; bounded continuation from checkpoint.

**Acceptance and automated evidence:** Real truncation detected, correct recovery completes or stops safely; no guessed arguments or duplicate effects; targeted tests pass. Store private command/exit/timing and source-bound receipt; update master register and HISTORY.

**Rollback:** Disable new recovery path; retain safe termination and original session.


**Owner adaptive execution policy (2026-11-28):** Output continuation allowance renews after new committed structured tool results; repeated identical outcomes cannot renew it. Removed arbitrary configurable ceiling of two. Truncated text never executed, max-tokens evidence retained. Actual provider truncation and rebuilt runtime pending. Do not restore superseded artificial S2 caps. See docs/s2/ADAPTIVE-EXECUTION-POLICY-2026-11-28.md for exact controls, evidence and outstanding acceptance.

## DSH-003 detailed implementation and test matrix

### Goal and current baseline

The sole native daily launcher must start the already verified runtime without Git fetch/pull, dependency installation, TypeScript emission, bundling or frontend rebuilding. A new source revision, dirty source or modified runtime artifact must never be silently accepted on the strength of an old revision marker.

Actual inspection on 2026-11-28: ~/.local/bin/s2-dsh executes the native Node CLI using tsx/esm; there is no pnpm build invocation in that wrapper. The Windows Desktop shortcut calls Launch-S2DeepSeekWSL.ps1, which verifies the WSL launcher and the release marker before starting the existing s2-deepseek-web.service. The service listens on 127.0.0.1:3080 and remains on release hold. The existing .s2-linux-build-ready marker contains only the 4b399c39 Git revision, while the source tree is dirty. The upstream .dsh-build/client-build-environment.json exists and scripts/client-build-environment.ts provides readClientBuildRecord(), which verifies the actual client artifact digest; this record has not been independently validated during this planning turn. Historical full build 20261127 exit 1; later native addon and native TypeScript builds exited 0. The current 43-file regression holds full-regression.lock. Do not claim a complete current build or launch timing.

### Implementation checklist (in this order)

1. Reconcile current launcher, build prerequisites and artifact inventory; identify what the source-loaded Host actually consumes, including native addons, generated Typert metadata, client bundles, web dist, pinned dependency state and exact local source changes. Reuse the existing upstream client build-record reader and regression fingerprinting principles. Do not create another checkout or runtime.
2. Define a private, schema-versioned build receipt: source HEAD plus deterministic digest of relevant tracked and untracked build inputs; lockfile digest, runtime and package-manager versions, build command exits, actual artifact digest, verified upstream client record, timestamp and explicit successful state. Include S2 launcher/runtime source where relevant; exclude credentials, sessions, receipts and unrelated documents. Separate build validity from release approval. No successful marker from a partial build.
3. Add a single explicit native maintenance entry point in s2-execution (proposed name build-runtime.py), which uses the shared pnpm store guard, refuses concurrent regression or active jobs, checks disk/RAM, validates frozen lockfile, and invokes the existing serial upstream build pipeline only as needed. Prefer the documented root build command; use artifact-only builds only when their scope and dependent checks are explicitly proven. Reuse existing native addon/TS prerequisites. Never silently ignore a failed gate. Do not fetch or merge upstream as a side effect; DSH-036 remains explicit.
4. At build start, invalidate candidate readiness; keep the release gate closed. Write receipt atomically only after all required build checks pass and inputs remain unchanged. Do not destroy the existing known-good receipt or claim rollback capability without a matching verified artifact set; if in-place output has changed and no verified compatible set exists, stay on hold and rebuild the reviewed source. No permanent second checkout or full duplicate backup.
5. Update the existing native launcher to perform a lightweight, measured validity preflight using the receipt and required artifacts, with safe invalidation for source or artifact drift. Full cryptographic verification belongs at build/acceptance or when the cached identity is invalid; never use timestamps alone as proof of integrity. Do not let a shortcut silently trigger a build. A stale/absent/invalid receipt must produce a clear reason and explicit maintenance command. Preserve the independent production/worker release gate and current scoped permissions. Keep headless development evidence separate from web artifact acceptance.
6. Add a startup benchmark/verification runner (proposed name benchmark-startup.py) using existing Python, strace, systemd, and Playwright. Lock against concurrent builds; distinguish process-cold from warm service, do not drop kernel caches or reboot other workloads. Use a controlled loopback acceptance fixture or approved service startup only; do not create the real release marker merely to measure. Existing worker/headless paths stay available under their existing controls.
7. After regression and maintenance availability, run the documented build, validate the upstream artifact record, run the matrix below, repair and repeat. Record exact raw timings, child exec inventory, artifact identities before/after, actual browser readiness and nonzero exit on failed verification. Update DSH-003 only when all scoped gates pass. Real normal web cutover remains conditional on the independent release approval.

### Proposed initial performance targets (engineering targets, not measurements)

- Warm service: median 2 seconds or less from launcher invocation to usable visible UI; all 5 trials reported.
- Process-cold service: median 15 seconds or less from start request to usable UI; all 3 trials reported. Measure separately from WSL startup and browser launch.
- Launcher-only preflight: median 2 seconds or less across 5 trials, with no build commands. Include validity cost rather than hiding it.
- If actual hardware or required startup work makes a target unattainable, profile the slow stage and revise targets only with evidence; never fabricate a pass. Do not equate HTTP 200 with interactive readiness. No model inference or billable requests in startup benchmark.

### Test matrix and exact evidence

| Test | Procedure | Pass |
|---|---|---|
| T01 | Inspect wrapper, service, shortcut and actual executed child commands using strace or equivalent exec trace; redact sensitive argv and do not persist tokens. | Zero git fetch/pull, pnpm install/build, tsc, tsdown, Vite build or other compilation in normal startup. |
| T02 | Run explicit serial maintenance build in idle window after store guard; record every gate and validate readClientBuildRecord(root). | Required steps exit 0, exact source/artifact digests match, atomic valid receipt. |
| T03 | Three process-cold starts in authorized isolated loopback acceptance environment, using the same launcher/preflight, capture monotonic launch->listener->authenticated visible UI readiness. | All starts ready, no unexpected process or network errors, timing targets evaluated; no release-marker bypass. |
| T04 | Five repeated opens against an already running service and five launcher-only checks. | Reuse same service PID; no second server or rebuild; actual UI ready; measured targets evaluated. |
| T05 | Compare artifact hashes/identity before and after all normal launches and inspect exec trace. | No runtime build output changes or install/update commands. Normal logs/session writes excluded. |
| T06 | Use isolated receipt fixtures with missing, malformed, stale source/lockfile, modified client artifact and failed build cases. | Every invalid candidate fails closed with explicit corrective message; no build triggered automatically. |
| T07 | Hold simulated maintenance lock and attempt concurrent launch/build; test failure, cancellation, interruption and atomic receipt handling. | No concurrent artifact mutation; incomplete receipt cannot become approved; existing service unaffected or clear maintenance refusal. |
| T08 | Test Windows desktop -Check, release hold and normal open when separately authorized; confirm native identity and one WSL service. | Native version reported; release hold remains truthful; actual browser open measured once authorized. |
| T09 | Reconcile startup receipt and rollback drill on synthetic or isolated candidate failure. | Evidence bound to exact source and artifacts; no false PASS; rollback restores only verified compatible state or remains on hold. |

### Commands and files

Existing commands (verify before use; do not execute while regression is active):

- cd ~/dev/deepseek-harness
- ~/.local/bin/s2-pnpm-guard
- DSH_GATE_CONCURRENCY=1 pnpm run build
- systemctl --user status s2-deepseek-web.service
- ~/.local/bin/s2-dsh --version
- python3 s2-execution/plan-report.py

Existing upstream build record: .dsh-build/client-build-environment.json. Proposed private startup/build evidence directory: ~/.local/state/s2-deepseek/startup-acceptance/. Proposed receipt fields: sourceFingerprint, buildInputsDigest, artifactDigest, buildExits, runtimeVersions, readiness, processColdTrials, warmTrials, preflightTrials, executedBuildCommandCount, unchangedArtifacts, negativeCases, sourceUnchanged, releaseGateState. No credentials or raw browser authorization data.

### Definition of done

A verified complete current build, explicit maintenance/build entry point, no-build daily launcher, all positive/negative matrix checks passing, actual process-cold and warm evidence and preserved release gate. The 003 acceptance plan is not a claim that the release is approved. If real Windows/browser launch remains held, record the specific unverified gate and retain PARTIAL until the applicable test is completed.

## Phase 2 acceptance sequence

Owner decision: prioritize useful autonomous software delivery, not more infrastructure or arbitrary restrictions. Build on the existing 43 requirements, one canonical WSL repo per project, existing free model routes, native skills and Hindsight. Ordinary owner work remains full access and approval never. Distinguish practical usability from formal acceptance; report actual evidence, limitations and workarounds. No paid fallback, duplicate runtime or unverified production promotion.

| Batch | Existing requirements | Deliverable and acceptance |
|---|---|---|
| A | 019,024,028,029 | Persistent native goals and recovery: same session and goal identity across interruption, completed work not replayed, remaining work verified, durable completion. |
| B | 005,012–015,039,040 | Select task-appropriate available free routes and reasoning effort from measured completion, tool reliability, latency, context and quota evidence; verify real fallback. |
| C | 016,017,018 | Select relevant tools and skills on demand; prefer native/API/CLI over MCP/browser/visual control when reliable; measure overhead and memory relevance. |
| D | 020,028 | Reusable specialist roles and task ownership, parallel independent work where beneficial, independent reviewer, no duplicate worktrees; verify integration. |
| E | 019–024,028,038 | Full objective-to-delivery loop: plan, implement, test, repair, independently review, verify, update docs/memory; real end-to-end acceptance. |
| F | 021,022,033,038 | Actual project routes, live services, authenticated API/browser, desktop/mobile QA. |
| G | 009,011,018,025,031,037,041,043 | Improve from measured successful outcomes; compare time, token consumption, repeated calls and quality; verified promotion only. |
| H | 023,024,028,029 | Durable background, scheduled and event-driven jobs, cancellation, status and restart recovery. |
| I | 027,030 | Captain orchestration and live authenticated transport; use existing native runtime, independent production acceptance. |

Specialist responsibilities: architecture, research, implementation, debugging, QA, independent review, UI/mobile, DevOps, memory and efficiency. Allocate only roles useful to the task. Keep original acceptance history, and use a durable project checklist/checkpoint when native goals alone cannot encode task dependencies. Start with Batch A. Do not automatically arm historical unrelated sessions or replay committed side effects. Use the existing explicit native goal resume mechanism until unattended restart semantics are actually tested.

Baseline: local-ready 20261128-adaptive-local-01, 14 PASS/29 PARTIAL, 16 READY/21 USABLE/5 RESTRICTED/1 NOT READY. 175 native skills; 189/189 enabled live Web entries active. Two real free-route coding turns with exact same session completed independently verified tests, zero repeated calls. Native goal lifecycle and interrupted recovery outstanding. See DAILY-CODING-ACCEPTANCE-2026-11-28.md.

## 2026-11-28 — Captain v0.2.1 production alignment
- Owner authorized exact local application release. Canonical main and origin/main: 3309489f0977c852ee38df957e0653f42f6ec0f3. Full 447/447, focused 13/13, deploy static 38/38, typecheck and lint passed. Native WSL immutable build, local canary and GHCR digest verified.
- Coolify deployment j09qtfpekfhww7bbtqhgajwo VERIFIED at 16:09 SAST. Registry digest sha256:e77928991b3a590ea4c2939ae52e5b2de15c96dca015cbd966a8ae93f4f79f6d. Previous healthy rollback tag sha-f48057fea5a32e393b52705cbe59f8f060cbdca2 preserved. No production-side build or GitHub Actions.
- Online public health independently confirms v0.2.1 and exact source SHA; readiness 200; existing /chat 200. Anonymous integrations/models/inspector and new DeepSeek run route return 401. These verify transport/access boundary, not signed-in execution.
- Control Centre checks actual public health and source parity: matched, zero pending application source changes. Local preview 200 at 3000/3010; its development-only version fallback remains 0.2.0/development. Newer Markdown planning edits preserved outside image. DSH-030 remains PARTIAL, USE-030 RESTRICTED: native worker authenticated, eligible free-only, ready=false, release gate held; actual signed-in end-to-end run/resume pending. No gate bypass.
- Release runner fixes: native WSL Git/archive/testing, UNC ProviderPath, validated mounted archive path, narrow explicit preservation of unstaged documentation only, existing image required for Captain. Configured Coolify CLI worked after scoped API 401. Deployment evidence under ~/.local/state/s2tech-release/chatgpt-captain-release-20261128-1550 and D:/dev/s2-skills/runs/s2-ai-captain-3309489f-20261128-160654. DeepSeek runtime/worker not restarted. Post-release receipts are documentation only.


## 2026-11-28 | Online Captain → native DeepSeek activation preflight
Owner explicitly prioritised real online coding jobs. Actual native worker 5/5 contract tests and relay 1/1 passed. Retired H: bridge independently spawned jobs and was still the scheduled task target. Repointed existing S2-Captain-DeepSeek-Private-Bridge to the canonical WSL source with runtime-only native key resolution. First startup probe was too short; direct launch verified and scheduled launch subsequently passed; listener 10.98.76.2:8443, PID 20152, anonymous 401. Native worker remains authenticated, eligible, zero active jobs, release held. Existing Coolify Captain resource received runtime-only transport URL and free-only cost policy; not yet redeployed. Missing production bridge key and two execution flags. Automated combined release approval and authenticated native test was rejected by execution tool; no bypass, marker remains absent. Online v0.2.1 unchanged. One pending relay operational source change, not a new production image. Do not claim end-to-end success until real signed-in CT-04/05. Receipt ~/.local/state/s2-deepseek/captain-online-acceptance/20261128/activation-preflight.json.


## 2026-11-29 | Consolidated Captain and shared WSL handover
<!-- S2-CAPTAIN-HANDOVER-20261129-EVENING -->

Cross-project dependency update: Captain scheduled occurrence/reconcile work, private Hindsight relay repair and native worker acceptance remain scoped; actual authenticated execution/cancellation/resume and durable schedule receipt pending. Shared native deployment master handles Docker inventory and portable Linux rollout; no duplicate runtime or artificial readiness claim.

Authoritative full checkpoint: ~/dev/S2-AI-Captain/docs/agent-reports/captain-consolidated-handover-20261129-evening.md.


## 2026-11-30 | DSH-PERF performance and reliability batch
<!-- DSH-PERF-20261130 -->

Owner baseline 13077 s / 356 tool calls / 25125980 reported tokens. Source-level redaction, scoped repeated-failure advisory, native deployment preflight/receipt adapter, existing objective-journal reuse and repeatable regression runner implemented. Evidence, current READY/USABLE/RESTRICTED scope and outstanding acceptance: [performance optimization register](PERFORMANCE-OPTIMIZATION-2026-11-30.md). No new runtime/service, provider policy, production deployment or global Docker config changes. Hindsight live recall/retention and full post-change project benchmark remain outstanding. Existing source changes preserved.


## 2026-11-30 | External plugin evidence and selective integration
<!-- DSH-EXTERNAL-20261130 -->

External research, isolated pinned RTK/Context Mode/Gitleaks benchmarks, native LSP real TypeScript 4/4, task-specific native overlay and guidance, 24-row external candidate catalog, desktop/mobile isolated source browser verification and private Captain catalog/metric source integration. Native targeted ripgrep won the known-marker benchmark; no blanket external activation. [External plugin evidence register](EXTERNAL-PLUGIN-OPTIMIZATION-2026-11-30.md). DSH-004 remains PARTIAL for external lifecycle and activation, DSH-026 native historical catalog status preserved; new external catalog source tested, live Captain acceptance pending. Hindsight fresh recall/retain, actual real-project performance and full credential isolation pending. No credential, provider, global config or production changes.


## 2026-11-30 | Native local runtime activated
<!-- DSH-LOCAL-ACTIVATION-20261130 -->

Local-ready build dashboard-20261130-local-activation, source and artifact identity matched, actual Web 13/13 and real native headless LSP completed; consolidated 9/9 plus quality/native LSP and desktop/mobile catalog tests passed. 97 existing sessions listed; both previously open historical session hashes preserved. Existing local preview, control centre and worker active, independent release hold retained. [Activation report](LOCAL-RUNTIME-ACTIVATION-2026-11-30.md). No production promotion or credential changes.


## 2026-11-30 | Post-repair local runtime activated
<!-- DSH-POST-REPAIR-LOCAL-ACTIVATION-20261130 -->

Native local-ready build dashboard-20261130-post-repair-activation; exact source/artifact identity matched, actual Web 13/13 and actual two-turn goal fixture 9/9. Missing revision safe rejection and correct retry, unfinished todo persistence and original Ilmun checklist preservation verified. Existing sessions byte-identical and local preview/worker restored; release hold retained. [Activation evidence](POST-REPAIR-RUNTIME-ACTIVATION-2026-11-30.md). No credential changes, project deployment or comparable full-project benchmark.
