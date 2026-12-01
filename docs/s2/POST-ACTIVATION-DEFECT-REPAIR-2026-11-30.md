# Post-activation real session defects | 2026-11-30

Record DSH-POST-ACTIVATION-20261130. Canonical native WSL checkout only. Source repaired; existing compiled local Web/runtime not restarted or rebuilt. No production changes, provider/credential changes, plugin research or new prerequisite.

## Evidence

Session session-d926c2f6-3696-4dc6-b028-f8f6fc74baa1; archive SHA256 2123726dadc94ba0517a4d6e084b1341670f4a5d3dbeba7531426a5a65eb5419.
Native journal seq 1450; completed turn, 284 calls, 214 steps, 273 successful tool envelopes and 11 failed calls, no unresolved calls, 58 settled bash jobs (53 zero, 5 nonzero: three exit 2 and two exit 1). 97 reads, 82 edit attempts, 14 writes; seven edit error envelopes. Three compactions; final saved todo snapshot seq 765 has 7 complete, 1 in progress and 5 pending. No goal/change event. At seq 1442 update_goal action edit omitted revision; seq 1443 rejected it. At seq 1410 recorded workflow OAuth refusal. Objective classification PARTIAL is checklist evidence, not an independent audit of all product requirements.
Owner baseline 3183.512s, 17,784,300 provider-reported tokens, 15 exact repeated calls, 14 repeated reads, 111.147s compaction and one failover. Journal verifies the event counts above; other owner metrics retained as supplied, not a post-repair benchmark.
Context source counts: 4 each agent-instructions/runtime-context/skill-catalog, 6 time-context, 3 compact checkpoints. Static context may be restored after pruning; do not remove current instructions or time context solely because it repeats.

## Defect register

| ID | Repair | Evidence / state |
|---|---|---|
| POST-01 | Native update_goal missing revision returns current goal state in actionable error; stale CAS rejection gives fresh-state retry guidance. Never invent an id or retry mutation automatically. | Goal tool/domain/driver tests pass. |
| POST-02 | Separate turn outcome from objective state; partial/blocked/unfinished/reported complete/not established in recovery report. | Real session classified partial despite completed turn; 6 Python tests pass. |
| POST-03 | Todo projection retains unfinished plan across turn/start and replay; completed plans clear, explicit writes replace. Native durable goals remain authoritative. | Projection 6/6; goal driver 62/62. No automatic rearming or retroactive session mutation. |
| POST-04 | Summarizer retains inspected files, confirmed architecture, completed mutations, goal revision and unresolved acceptance; explicit user text retention preserved. | 135 existing compaction tests pass; actual model summary quality not yet benchmarked. |
| POST-05 | Literal no-match/ambiguous edit diagnostics guide targeted source refresh and unique exact anchors; no blind repeated edit. | FS diagnostics 6/6. |
| POST-06 | todo_write exact fields/status and whole-list semantics clarified; update_goal read/create/revision guidance tightened. | Goal/todo tool suites pass. |
| POST-07 | Native shell description clarifies exit semantics; recovery report separately counts exit zero and nonzero. | 109 shell tests; actual report 53/5. |
| POST-08 | GitHub HTTPS selects global gh auth git-credential; active gh scope gist/read:org/repo, no workflow. GHCR pass helper is separate and not Git credential selection. | Native config plus journal refusal seq 1410; no credential values inspected or changed. Scope-aware credential enrollment/selection remains a separate owner decision if future workflow pushes need it. |
| POST-09 | Task-specific Playwright guidance requires requested route, real interactions, desktop/390px mobile, errors and overflow; isolated fixture for writes. | Task policy plus real local Chromium fixture: 26/26. No Ilmun browser acceptance claimed. |
| POST-10 | Source guidance reduces repeated discovery and narration; compaction retains inspected findings. | No post-repair real-task performance or injection-reduction measurement. Existing context mechanisms preserved. |

## Focused test evidence

First run 193/193 (30 goal tool, 135 compaction, 6 FS, 22 todo). Second run 243/243 (62 goal driver, 36 goal domain, 30 goal tool, 6 todo projection, 109 bash). Both exit 0; 30 goal tests overlap. Recovery report 6/6. Node emitted MaxListenersExceededWarning during second suite but all passed; monitor separately. Source-only tests do not establish compiled runtime or production acceptance. Receipt: /home/faizel/.local/state/s2-deepseek/performance/post-activation-d926c2f6.json.

## Safe continuation

Use existing canonical build and local preview activation workflow when ready; do not create another installation or demand external plugin/Captain/full historical acceptance. Reconcile saved incomplete checklist against current Ilmun source and actual verification before resuming; do not replay committed actions or claim deployment complete. No token rotation, Git history rewriting, or production release.

Additional final regression: task policy and actual Chromium local fixture, 26/26, exit 0. Total 468 passing test executions, 438 distinct tests (30 goal tests repeated). Real browser fixture detects mobile overflow and accepts healthy local page. No new Ilmun live browser or inference acceptance.


## 2026-11-30 | Post-repair local runtime activated
<!-- DSH-POST-REPAIR-LOCAL-ACTIVATION-20261130 -->

Native local-ready build dashboard-20261130-post-repair-activation; exact source/artifact identity matched, actual Web 13/13 and actual two-turn goal fixture 9/9. Missing revision safe rejection and correct retry, unfinished todo persistence and original Ilmun checklist preservation verified. Existing sessions byte-identical and local preview/worker restored; release hold retained. [Activation evidence](POST-REPAIR-RUNTIME-ACTIVATION-2026-11-30.md). No credential changes, project deployment or comparable full-project benchmark.
