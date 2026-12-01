# deepseek-harness Changelog

Git history below records source commits, NOT releases or live deployments.

## 2026-12-01 | S2 development candidate

- Add bounded local Harness service crash recovery and startup readiness verification.
- Verify native Our Free Model catalogue and desktop picker; no duplicate provider registration.
- Resolve staged-style lint errors in S2 routing, recovery, compaction, redaction and skill code. Focused regressions: 285 passed; full release acceptance remains separate.

## Source history sync 2026-10-12 15:28:37 SAST

- 2026-09-10 89743f33b2ff94d56240898c16ac4f3263c766f6 docs(i18n): polish reviewed README terminology
- 2026-09-10 19b3c4c34b474a90d59a36d750cd686c902ea694 fix(client): keep preview scrollports current
- 2026-09-10 ded26f225dd9b3a7d3e6d21616e729bf47025603 chore(client): refresh slot catalog
- 2026-09-10 267e8b933bb8e4176d880092d9d67468302a53dd docs(i18n): address README review feedback
- 2026-09-10 e14b8795a92609a946e15e4c40f2af62e6e3999c docs(i18n): fix targeted README review findings
- 2026-09-10 3435dbd690967fe49b6fce92b39535e8e6785637 fix(web): address sidebar and stats review feedback
- 2026-09-09 bc5fd3b8dc3125b262bc1d52169029d2dca4ac94 feat(llm): default Chat Completions to DeepSeek V41 Flash
- 2026-09-09 61c59543723d2be5682b5cb8aa33f08aeb9f6699 test: pin model routes in webhook and Cordis fixtures
- 2026-09-09 719331ecb755846acb558fa42c76b6fdabb52104 test: keep webhook smoke on the shipped model route
- 2026-09-09 c98fe6ecdd71ba25843991e0596dd5cfafdcaf91 test(web): pin the recorded model before scenario overlays
- 2026-09-09 441385fe3887e5ea5a699737f8835d5997e3f85a feat(llm): retain V4 models alongside V41 Flash
- 2026-09-09 0729dbec6668b6502e9d3512101a5fbb031236bc feat(llm): restore V4 Flash Vision Exp catalog entry
- 2026-09-10 1ef9c1fa9afbea78c5537bfc8b6d1c27d598798e release(dsh): 0.1.5-rc.1
- 2026-09-10 5c82aa9371124a3a07eed26c8d93d180513094b3 refactor(manifest): separate package metadata from public DSH fields
- 2026-09-10 ca2a9017ef0dfed0fee05b1f221d304c7657190c fix(web): preview delivered file links in the sidebar
- 2026-09-10 11d6bd05f3a3acb85490cb1c2a1cb12dbd704796 feat(web): preview file and skill references in the sidebar
- 2026-09-10 81239767a77adecc25ac0183332c23dfa93e37ec docs: add BibTeX citation to READMEs
- 2026-09-10 597f0f8f1f285a94934e7885fd74fe6f6064a188 fix(web): align composer reference heights and baselines
- 2026-09-10 dcec949f33fa3715d0fe2b43d243ad51ebb52726 fix(python): allow workspace-only patches during runtime deploy
- 2026-09-10 4115e8867b7784813f8e94aa9637b4f7f26c121c test(web): update SVG delivery sidebar snapshot
- 2026-09-10 ce7ceb6071a600b91dff6b6d72c16080afeea370 refactor(manifest): remove discovery categories
- 2026-09-10 71046d8306392965fe1462cec13badb88e74666a fix(web): unify inline file preview labels
- 2026-09-10 5445ad16eb6c583c1fca94c2bbdfb4c290a8699a test(web): update file link gallery preview label
- 2026-09-10 a64dc3a690cf31a1bc87bd23dec15ab988301820 fix(llm-deepseek): å›¾ç‰‡ token é¢„ä¼°å™¨æ”¹ç”¨å®˜æ–¹è®¡ç®—å™¨ v41 é…�ç½®
- 2026-09-10 d55b2b3dadfc67939170107a05e00b7f9952a338 fix(desktop): make startup recovery and package rebuilds retryable
- 2026-09-10 82293ff45d1be88865f23a3bfd2bf5d62dcdebb5 refactor(desktop): remove unused plugin classification query
- 2026-09-10 e4e0e78dd2d95aed7f5828fb5cd6dc71bd43dac7 feat(home-paths): add dshCachePath
- 2026-09-10 24e63e4555e57cd609cf4850b20229bef63b06b9 fix(web): handle pending and linked skill previews
- 2026-09-10 85df0e76322a17ce06a39d8bfa3d06537f27a9d3 docs(home-paths): align cache helper example
- 2026-09-10 4c024cf252eb42973f04ad5d87b5270c1359fc8e fix: preserve early process cancellation and sample stream markers promptly
- 2026-09-10 a62fab00b751840789c00e126346573302034593 test: distinguish unavailable Windows dialog classes in native smoke
- 2026-09-10 f24bc3c83228f35ba65968beaa04ec0ca322d39c fix(llm-deepseek): correct image pricing documentation and edge-case evidence
- 2026-09-10 b79a227cec941405c9b368524446145298e9d48d fix(subprocess): preserve Linux cancellation before bootstrap consumption
- 2026-09-10 6d103f8f7c828f8e82b16a96529e2e7394f0dc89 Revert Windows dialog smoke acceptance of unavailable COM classes
- 2026-09-10 d911a7b422bcec506f8687a102215ced97950c2a feat(attachment-local): move request images into shared cache
- 2026-09-10 7f005e2c0fba29336c922e6d36f834e299bd4210 test(attachment-local): isolate fallback cache home
- 2026-09-10 d76704170b0ec11b5cf82527f2c8fc5d0ca076de refactor(home-paths): simplify cache path dispatch
- 2026-09-10 996278e6ce7a859ae4bfb7119bf42780e0b6c41d refactor: separate command identity and composer file action ownership
- 2026-09-10 ca827aa2ad05f69554690fce26f1926eb3437c12 fix(commands): refresh catalogs and use type-only export identity
- 2026-09-10 81d017bbaa7f8dfdd835199f377cd8567d3292f0 docs: align generated catalog source links in both locales
- 2026-09-10 c31ac4fdfe4dc52d3a0de151466a7c4989ff676a feat(web): gate agent preset selection behind a setting (#3870)
- 2026-09-10 fff1ed7aa2e59fe888383716748085a27eec48a0 fix(plan): keep command identity independent of optional runtime
- 2026-09-10 9f27a4540813c4fa0eb8f6fb026954af793b7f3e test: preserve immediate disposal and observe automatic terminal cleanup
- 2026-09-09 249d583892f492d90a14cbe3a62c9a6a2bb9e7b6 feat(web): add hours to turn duration labels
- 2026-09-10 e7b8ebedaf50dadf82190763aa8828e1e839872e fix(ci): identify approval review runs by workflow path
- 2026-09-10 7910cd9e0b093e211bcde82f6870651262a30757 test(web): assert the shipped feedback command identity
- 2026-09-10 ae7462c5268fd6d75fac6a7bf778ed923c36b3cb test: clarify live SDK smoke completion acknowledgement
- 2026-09-10 529434e1dfe2a25a2cfa1af64d039aaa4a3a4416 fix(ci): admit any `.css` refusal for the dockkit corpus exemption
- 2026-09-08 0718711886e17f95068cd504e58536c7e7bb925b docs(testing): define the native-mock client assembly tier
- 2026-09-08 3d6fa12a6dc8f0123c0191ae739895560db3071c feat(remote-mock): expose typed native mocks and controlled streams
- 2026-09-08 48d83eca66b1b5ca0eaa3af896d36a32371b9e27 refactor(client): share boot and transport integration points
- 2026-09-08 627c0f741e854e6f39b68d6f8fe8ed8bbc585388 feat(test-support): assemble real clients with native test fixtures
- 2026-09-08 d58c5455ddf7322a97b2eb5fe54184183614bfe6 test(api): migrate Session and Workspace specs to assembled clients
- 2026-09-08 4ffc774e5ce60f0e32b148338431f356454a7c03 test(settings): exercise settings through the whole-client fixture
- 2026-09-10 f74ca1e2669691349735f5fdce8ba76f9f328ec3 fix(remote-mock): abort stream handle on consumer return
- 2026-09-10 5a88e5c4b9a809eb18ecb6d5acde99b760599bcd docs(ci): state the full admitted failure class for the dockkit exemption
- 2026-09-10 42123ef019785e90a6e8acc8853d5f592e24a0ae fix(desktop): tighten parallel notarization checks
- 2026-09-10 aaa02a39709893ea45ac220aa87194d8522325fe fix(subprocess): settle a Linux scope left active with no processes
- 2026-09-10 ac5f851095819b90247c25ee7b0209c1245116f5 test(directory-picker): probe the folder dialog class instead of the platform
- 2026-09-10 df709f442c4ec05640f928ccd81ded6aaa28fc59 test(subprocess): align the teardown race with the settlement contract
- 2026-09-10 f45ca2d9acdbb295e13b6e7eac7daa717ef50470 test: drop two host-paced assumptions the hosted image exposes
- 2026-09-10 45c10ed2ce022d32ee52f057a3d9afe80051b57f ci: give the Linux coverage lane the hosted image's teardown budget
- 2026-09-10 87f32dc8ca8e0e7e297a6bba517612f9a8c0b16a docs(notes): record the hosted-image assumptions the coverage suite names
- 2026-09-10 c4c2d163083c701e8584b4f0cb1d955b68ab2bef test(subprocess): align the teardown race with the settlement contract
- 2026-09-10 114e8c9b0950ba545915ea9d2e057521f3dfccc8 test: drop two host-paced assumptions the hosted image exposes
- 2026-09-10 03770494656e5162cea496826486f9ad23a4ac21 ci: give the Linux coverage lane the hosted image's teardown budget
- 2026-09-10 3b5daf10be073d5cbe84437e86ccb9188072cd50 test(ci): verify current master on PR runners
- 2026-09-10 0963bdd7d3cf77f3c3542afd1facd18f51f01163 test(python): control stray-output fragments for sealing coverage
- 2026-09-10 060323d8e2f355022cfa9dbdb9226a421a7b7638 feat(web): backport feedback and file refinements to 0.1.5
- 2026-09-10 a30530342297e6006623a775166fee1d14fd413a release(dsh): 0.1.5-rc.2

## Local S2 gateway integration, 2026-10-12 (configuration, not upstream DSH release)
- User settings in C:\Users\faize\.dsh\settings.yaml changed to https://ai.s2tech.co.za/v1 with stable coding capability model.
- Dedicated credential remains in Z:\access-details\S2-DeepSeek-Harness-Gateway.md and in the Windows user environment DSH_GATEWAY_API_KEY. Central registry stores fingerprint only.
- Backed up previous user settings under C:\Users\faize\.dsh\backups\settings-before-central-20261012-212326.yaml.
- Live gateway coding capability canary HTTP 200 via Cohere Trial POC. Full DSH tool-execution session not yet verified.
- Hourly drift watch checks canonical URL and selected coding capability. No upstream package release is claimed.


## 2026-11-26 — S2 runtime efficiency repairs
- Compaction: adaptive failed-span backoff (retry after meaningful history growth), skip tiny pressure-only spans, retain explicit model-switch/overflow recovery. Web standard/PTC/minimal/cordis presets use 8192 headroom, 2048 summary max, 0 extra pressure retries, 1 overflow retry; known Ollama 8K routes have 1024 headroom/512 summary cap. All 180 targeted compaction tests passed; initial unconditional same-turn guard caused 2 regressions and was replaced. Source backup ~/.dsh/backups/compaction-20261126-222700. No new branches/worktrees.
- Hindsight DSH 0.8.8: compact raw-recall guidance replaces irrelevant page-search preamble, preserves verbatim recalled records and safety constraints. Isolated wrapper+preamble test: 5689 -> 918 chars (4771 saved). Native direct recall test against Ilmun Noor returned all 11 records, audit present, 232ms. Existing 1500-token budget, 15s timeout, raw retention disabled remain unchanged.
- Ilmun Noor bank: disabled reranking after two-query A/B (4785ms -> 167ms mean; both top-3 evidence checks pass without reranking). Other banks unchanged; benchmark saved in shared-memory setup directory.
- Incompatible dsh-unrestricted 0.2.15 removed from active Web profile bundle list; dependency/lock preserved, no compatibility override. Backup ~/.dsh/backups/unrestricted-retirement-20261126-222847. No compatible upstream release verified for 0.2.3-alpha.2.
- Source and plugin changes require fresh canonical runtime reload. Do not claim live compaction or cold-start acceptance before that is tested. Existing session history and production apps untouched. DeepSeek account HTTP 403 and Freebuff intentionally excluded by owner.


## 2026-11-30 | DSH-PERF performance and reliability batch
<!-- DSH-PERF-20261130 -->

Owner baseline 13077 s / 356 tool calls / 25125980 reported tokens. Source-level redaction, scoped repeated-failure advisory, native deployment preflight/receipt adapter, existing objective-journal reuse and repeatable regression runner implemented. Evidence, current READY/USABLE/RESTRICTED scope and outstanding acceptance: [performance optimization register](docs/s2/PERFORMANCE-OPTIMIZATION-2026-11-30.md). No new runtime/service, provider policy, production deployment or global Docker config changes. Hindsight live recall/retention and full post-change project benchmark remain outstanding. Existing source changes preserved.


## 2026-11-30 | External plugin evidence and selective integration
<!-- DSH-EXTERNAL-20261130 -->

External research, isolated pinned RTK/Context Mode/Gitleaks benchmarks, native LSP real TypeScript 4/4, task-specific native overlay and guidance, 24-row external candidate catalog, desktop/mobile isolated source browser verification and private Captain catalog/metric source integration. Native targeted ripgrep won the known-marker benchmark; no blanket external activation. [External plugin evidence register](docs/s2/EXTERNAL-PLUGIN-OPTIMIZATION-2026-11-30.md). DSH-004 remains PARTIAL for external lifecycle and activation, DSH-026 native historical catalog status preserved; new external catalog source tested, live Captain acceptance pending. Hindsight fresh recall/retain, actual real-project performance and full credential isolation pending. No credential, provider, global config or production changes.
