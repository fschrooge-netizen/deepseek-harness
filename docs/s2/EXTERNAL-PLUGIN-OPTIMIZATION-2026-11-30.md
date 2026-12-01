# External plugin research and measured integration | 2026-11-30

## Scope and architecture
Preserve native WSL, Cordis, Captain central orchestration, existing dedicated Hindsight and project banks, owner model selection and existing credentials. No global hook installation, provider changes, new paid services, production restart or release. Existing dirty source preserved. Selected architecture sections, master plan, compatibility and adaptive policy, history and native code inspected; not an exhaustive reread of all archived documents. Prior Hindsight recall timed out; fresh native s2-hindsight-mcp initialize/list exited 1 without usable response. Do not claim fresh memory read/retention.

## Source and licensing
Reviewed official upstream repositories/docs and pinned release metadata. RTK v1.3.0 Apache-only release SHA-256 e24a74d05cc66fe7e4eaa31421198314bbb68ad434570141808c58ee2bf4035a; Gitleaks v8.30.1 SHA-256 551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb; Context Mode v2.2.4 npm SHA-512 integrity verified. Isolated package/binary extraction; no setup hooks, no real credentials or project content in external benchmark. RTK full edition contains BUSL component; Context Mode ELv2 restricts third-party hosted service use. Serena application GPL-3.0-or-later and SolidLSP MIT. Do not integrate external code into distributed or hosted products without applicable license review.

## Candidate register
Runtime inventory: 24 candidates; 13 installed or isolated evaluation packages, not 13 enabled Cordis plugins. Existing ripgrep, fd, ShellCheck, Hadolint, actionlint, Trivy, jq, Python yq, Playwright, and repository dependency Playwright MCP already available. Native LSP exists; TypeScript server 5.3.0 found in canonical workspace. No duplicate packages installed into production.

| Candidate | Version | Compatibility | Activation | Decision |
|---|---|---|---|---|
| RTK | 1.3.0 OSS | USABLE | isolated-evaluation | Optional isolated log filter; native rg wins targeted search |
| Superpowers | Not established | RESTRICTED | disabled | Existing native skills, task board, TDD and review; adapt selected skills, no foreign hooks |
| Context Mode | 2.2.4 | USABLE | isolated-evaluation | Isolated local MCP test only; native spill/pruner/Hindsight overlap; do not host for third parties |
| Context7 | Not established | RESTRICTED | disabled | Useful version-specific docs; external query disclosure and quota/auth unverified |
| Serena | Not established | RESTRICTED | disabled | Native TypeScript LSP all four real operations passed; defer duplicate runtime |
| Playwright MCP | 0.0.80 | USABLE | available-on-demand | Existing package present; prefer native Playwright for deterministic checks; MCP handshake pending |
| Playwright | Version 1.65.2 | USABLE | available-on-demand | Existing browser QA and isolated contexts; no second browser install |
| GitHub MCP | Not established | RESTRICTED | disabled | Native git/gh and existing connector; optional read-only toolsets only after proof |
| Gitleaks | 8.30.1 | USABLE | isolated-evaluation | Pinned isolated binary, synthetic secret detection and redaction tested; does not isolate credentials |
| Langfuse | Not established | RESTRICTED | disabled | Native metadata receipts and OTEL available; avoid duplicate Postgres/ClickHouse/Redis stack |
| Docker MCP Gateway | Not established | RESTRICTED | disabled | Native MCP manager and Captain control plane; extra container/runtime overhead not justified |
| Coolify MCP | Not established | RESTRICTED | disabled | Existing s2-deploy remains authority; read-only token scope and installed endpoint need verification |
| Hindsight agent plugin | Not established | RESTRICTED | disabled | Reuse existing dedicated project banks; no duplicate store; fresh recall/retain pending |
| ripgrep | ripgrep 15.0.0 (rev 3a612f88b8) | USABLE | available-on-demand | Prefer targeted native search; fixture benchmark passed |
| fd | fd 8.3.1 | USABLE | available-on-demand | Existing fast file discovery, respects ignore rules |
| ast-grep | Not established | RESTRICTED | disabled | Structural matching may supplement LSP; sg is Linux group command, not ast-grep |
| ShellCheck | ShellCheck - shell script analysis tool | USABLE | available-on-demand | Existing shell lint, selective use |
| Hadolint | Haskell Dockerfile Linter 2.15.1 | USABLE | available-on-demand | Existing Dockerfile lint, selective use |
| actionlint | 1.7.12 | USABLE | available-on-demand | Existing workflow lint, selective use |
| Hyperfine | Not established | RESTRICTED | disabled | Python monotonic repeated benchmark sufficient for initial comparison |
| Semgrep | Not established | RESTRICTED | disabled | Additional SAST useful but rules, runtime and licensing need review |
| Trivy | Version: 0.76.2 | USABLE | available-on-demand | Existing binary; actual database and offline scan acceptance pending |
| jq | jq-1.6 | USABLE | available-on-demand | Existing JSON extraction; preferable to large model-visible output |
| yq | yq 4.4.5 | USABLE | available-on-demand | Existing Python yq; do not assume Go yq syntax |

## Benchmarks
Three runs per configuration, synthetic repeated 372,064-byte build log, unique failure marker retained in every run. Byte count not token count, no provider cost/latency measured. RTK/Context Mode combined does not win targeted search. Context Mode MCP initialized and advertised tools; local index/search succeeded, full shutdown transport cleanup emitted Python asyncio destructor warnings; recorded as remaining benchmark runner defect. No global adoption.

| Mode | Median bytes | Median ms | Correct | RSS KiB (where measured) |
|---|---:|---:|---|---:|
| context-mode | 825 | 1625.33 | True | 59624 |
| native-rg | 69 | 3.2 | True | None |
| raw | 372064 | 9.75 | True | None |
| rtk | 182 | 93.62 | True | None |
| rtk+context-mode | 184 | 1343.06 | True | 59584 |

Gitleaks synthetic fixture: {'exit': 1, 'detected': 1, 'elapsedMs': 1038.35, 'redacted': True, 'passed': True}; no real credential scanned or disclosed.

## Implemented and tested
- New external-plugin-benchmark.py, external-plugin-catalog.py, quality-check.py and tests. Quality helper copies one scoped file to disposable private fixture, rejects traversal and designated sensitive paths, uses fixed lint/secret checks, returns counts and timing rather than raw findings. ShellCheck positive/negative and Gitleaks positive synthetic plus invalid scope tests 3/3 PASS. This is not full credential isolation or a full-repository scan.
- Existing task policy adds relevant infrastructure, security, browser and navigation guidance; ordinary quick reads unchanged. Native TypeScript LSP headless overlay selected only for suitable standard full-access tasks and installed executable, lazy server, no Serena. 25/25 task-policy tests passed; native real TypeScript LSP end-to-end 4/4 passed. Live inference with task-selected overlay remains to verify.
- Local control centre adds searchable separate 24-row external catalog with source, version, category, license, activation, configuration, dependencies, resource/benchmark evidence, update and rollback guidance. Actual source HTTP handler/browser in isolated synthetic authentication: desktop 1440x900 and mobile 390x844 passed, no overflow/page errors; anonymous access rejected. Existing live control-centre process not restarted.
- Captain existing private worker adds authenticated read-only /plugins, existing owner-only integrations API forwards catalog; IntegrationPanel adds searchable catalog and existing metrics display extended to steps, registered jobs, compaction starts, model selection changes, retry starts, reported tokens. Actual provider latency, user-delay-adjusted time and cost remain explicitly unknown. Existing worker regression 7/7 PASS; initial Captain TypeScript check exit 0 before metrics enhancement; final check pending at time of writing. No worker restart or Captain deployment. Private relay route compatibility and signed-in production browser acceptance outstanding.
- No fresh real-project deployment or provider benchmark. Earlier Ilmun baseline receipt confirmed 348 steps, 356 tool calls, 232 registered jobs, four compaction starts, one model selection change. Provider usage and costs remain separate from synthetic byte measurements. Existing redaction coverage not full secret isolation.

## Evidence locations
- /home/faizel/.local/state/s2-deepseek/external-plugin-evaluation/20261130/benchmark.json SHA256 edf3259f69357a975c445929544463f97465fd467e5a9f85da3eadbdc178d5ac
- /home/faizel/.local/state/s2-deepseek/external-plugin-evaluation/20261130/catalog.json SHA256 1e2b623bbdb3fb76b8aa79a5a94333cd4ab32da7b74fec7b3bface9adf4e2024
- /home/faizel/.local/state/s2-deepseek/external-plugin-evaluation/20261130/browser-receipt.json SHA256 f53558fadc91b624d8dd4891ed25d78807e50ba6c7ffa830d0262b628d4962c0

## Remaining acceptance
Finish benchmark runner cleanup and wider representative tasks, native LSP task overlay runtime acceptance, Gitleaks/Hadolint/actionlint live file fixtures, optional read-only GitHub/Context7/Coolify adapter authorization and schema measurement, Superpowers selected skill adaptation after duplicate audit, full credential isolation/redaction including streams/exports, Hindsight retain/recall, signed-in Captain catalog/inspector, actual comparable Ilmun benchmark, optional tools only when evidence shows value. Native LSP makes Serena a deferred optional candidate. Langfuse/Docker gateway not adopted; existing native telemetry/MCP preferred. No unverified candidate enabled globally.

## Final evidence reconciliation
- Captain TypeScript final check after metrics enhancement: exit 0. Actual historical Ilmun analytics receipt verified: wall 13,076,663 ms, 348 steps, 356 calls, 17 exact repeated calls, 11 tool errors, 232 registered/settled jobs, 4 compactions, 23 pruning events, 1 model selection change and 1 retry start. Provider-reported usage: input 1,813,615; cache read 23,180,000; output 132,365; total 25,125,980. Costs unknown. Owner-reported 79-minute waiting estimate not independently reconstructed; approximate non-wait execution 8,337 seconds. No new comparable provider inference, build or production deployment executed.
- Fresh Hindsight MCP launcher exit 1; prior recall timeout remains unresolved. Existing local docs and verified metadata retained; no memory writes claimed.


## 2026-11-30 | Native local runtime activated
<!-- DSH-LOCAL-ACTIVATION-20261130 -->

Local-ready build dashboard-20261130-local-activation, source and artifact identity matched, actual Web 13/13 and real native headless LSP completed; consolidated 9/9 plus quality/native LSP and desktop/mobile catalog tests passed. 97 existing sessions listed; both previously open historical session hashes preserved. Existing local preview, control centre and worker active, independent release hold retained. [Activation report](LOCAL-RUNTIME-ACTIVATION-2026-11-30.md). No production promotion or credential changes.
