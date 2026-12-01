# Real session export audit | 2026-11-27
Source: owner-provided session.v4.jsonl archives session-40b9d191-42e7-45ce-a09d-65d3ad3f0e11 and session-4962a592-ca40-490a-b769-d6d98f1a7000. Offline analysis of 1729 and 457 events respectively. Raw logs may contain secrets/private project data; do not commit them or transmit them to inference providers.
Both Standard, s2-freellm/auto, 131072 advertised context, maxTokens 4096, danger-full-access and approval never. Each request header exposed 32 tools. Underlying upstream model and actual spend not established. Wall duration includes idle and tool execution; not inference-only latency.

| Metric | 40b9 | 4962 |
|---|---:|---:|
| Wall minutes | 49.1994 | 68.7081 |
| Assistant messages | 258 | 65 |
| Usage-bearing messages | 258 | 64 |
| Tool calls | 258 | 65 |
| Bash calls | 171 | 43 |
| Reads | 59 | 11 |
| Exact repeated calls beyond first | 86 | 0 |
| Repeat reminders | 12 | 0 |
| Compactions completed | 2 | 0 |
| LLM retry events | 0 | 2 |
| Input tokens | 2405986 | 1664308 |
| Cache-read tokens | 16640496 | 2585232 |
| Output tokens | 44778 | 8998 |
| Total reported assistant tokens | 19091260 | 4258538 |
| First assistant input tokens | 27960 | 26975 |
| Outcome | completed turn | aborted by user; goal paused |

Assistant totals across both 23349798 reported tokens, including 19225728 cache-read tokens; not a billing statement. Additional compaction usage in 40b9: 86459 + 78945 total tokens; 2 successful summaries, 9 prune events. 4962 had no compaction. No claim of live cost.
40b9: exact same bash descriptions Get more content from test file 17, Get first 20 lines of test file 15, Get test content 13; repeated reads 9, 6, 4. Duplicate frequency alone is not proof of no progress, but repeated-tool warnings and unchanged read-only calls indicate severe loops. Final focused test output at seq 1714 shows 13 pass, 0 fail. Full suite output seq 1657 includes stale Windows PowerShell contract failure. Final build pipeline seq 1718 pipes pnpm build through tail; seq 1721 contains Next route output but no independently captured underlying build exit status. Do not certify full suite/build success from assistant summary or pipeline status. Review studio glob ran 0 tests at seq 1617. Browser/user-flow acceptance not established by these records.
4962: FreeLLM 502 retries at steps 46 and 52; two routed attempts failed, fallback budget exceeded at 45s and 135s respectively. SSH failures exit 255 also appear; distinguish tool/infrastructure failure from model failure. Goal created active then paused, user-aborted turn. No completed Phase 1 claim.
## Required fixes and regression tests
A. Read-only duplicate detection keyed by normalized tool + arguments + project + relevant state fingerprint; reuse cached results while state unchanged; after second redundant no-progress call return structured alternative; third no-progress attempt forces recovery/checkpoint rather than another reminder. Never suppress legitimate polling, changed files, or bounded retries. Do not automatically replay side-effecting tools. Benchmark against recorded patterns; target zero unbounded repeats.
B. Verification receipts: use pipefail or capture PIPESTATUS, log full output to file, record actual child exit, count tests, reject zero-test success, distinguish pre-existing failures; independent browser test before claiming UX complete. No false completion.
C. Context: first calls ~27-28k input; compare Minimal/PTC/Standard using equivalent tasks. Audit 32 tool definitions, global instructions, skill injection; use progressive context, preserve cache locality. Separate compaction usage and provider-reported cache counters.
D. Gateway: record route attempts, concrete provider/model and quota scope; bounded retries, failover to independent upstreams, checkpoint before switching and preserve tool-call validity. No retry amplification. Test injected 502, 429 and expired/unknown quota; no paid fallback.
E. Goal ledger: user abort pauses job, never reports complete. Resume from durable evidence and rerun outstanding acceptance gates.
