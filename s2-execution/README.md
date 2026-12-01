# S2 Execution Bridge

Local integration for installed DeepSeek Harness. Source lives in this canonical checkout; runtime job journals and artifacts live in %USERPROFILE%/.dsh/s2-execution. No extra daemon, package installation, hosted CI or paid subscriptions.

## Use
Select the S2 Tech Dev preset for the full S2 workflow. For long tasks use a direct request to complete the whole objective, or /goal <objective>. A completed goal must have evidence; a blocked goal preserves the reason. /goal pause, /goal resume and /goal show native state. Goals survive restart but native Harness disarms them on session-start; explicitly resume them. This is not an unlimited or always-on agent.

## Routing
All four profiles contain s2-freellm/auto, s2-9router/s2-ai, and s2-ollama. New-session default is s2-freellm/auto. FreeLLMAPI's native auto selects its configured active fallback chain; the current live chain and authenticated inference were not verified. Cross-gateway automatic failover is NOT implemented by this bridge. Native agent/request-error retries reuse the prepared selection, so simply changing the selected model in that hook would not implement correct cross-gateway failover. Prefer configuring verified R0 fallback chains in the existing gateway before changing the core. Never send large or multimodal context to the 8K local text route.

## Tools
The shared ~/.dsh/cordis.patch.yml registers s2-execution-mcp using stdio. It exposes capabilities, checkpoint, job_status, document_create, pdf_create, n8n_draft, n8n_list, n8n_create_inactive, media_ready, image_generate, video_submit, video_status, video_download, plugin_scaffold.
- Checkpoint revisions are append-only and require completion evidence, not a guarantee that evidence is true.
- DOCX/PDF use installed python-docx and PyMuPDF. Content is supplied by the agent; validate factual accuracy and layout separately.
- n8n tools require N8N_API_KEY in the authorized launch environment for server operations. Drafts work without it. Imported workflows are inactive; no activation or arbitrary webhook tool is exposed.
- Media uses the existing S2 gateway at ai.s2tech.co.za, requires CAPTAIN_GATEWAY_SERVICE_KEY in the authorized launch environment, and checks R0 policy before submission. Do not copy secrets into source, prompts or logs. Public health currently advertises one configured R0 image route, no R0 video worker. No generation was performed in testing.
- Plugin scaffold is intentionally review-only. Implement and test the code with synthetic inputs, review permissions and dependencies before mounting it. No self-granted privilege, unattended installation or execution of arbitrary generated code.

## Test
Run node --check server.mjs and node test.mjs in this directory. Test output uses synthetic data only. The bridge creates dedicated test journals and artifacts, not production workflows.

## Recovery
Original profile and preset patches are under ~/.dsh/backups/s2-online-first-*; original global patch is under ~/.dsh/backups/s2-execution-global-*. Restore only the relevant backed-up file after checking intervening changes. No production app was deployed, no branch or worktree created. Existing credentials and providers are preserved.


## 2026-11-30 | DSH-PERF performance and reliability batch
<!-- DSH-PERF-20261130 -->

Owner baseline 13077 s / 356 tool calls / 25125980 reported tokens. Source-level redaction, scoped repeated-failure advisory, native deployment preflight/receipt adapter, existing objective-journal reuse and repeatable regression runner implemented. Evidence, current READY/USABLE/RESTRICTED scope and outstanding acceptance: [performance optimization register](../docs/s2/PERFORMANCE-OPTIMIZATION-2026-11-30.md). No new runtime/service, provider policy, production deployment or global Docker config changes. Hindsight live recall/retention and full post-change project benchmark remain outstanding. Existing source changes preserved.
