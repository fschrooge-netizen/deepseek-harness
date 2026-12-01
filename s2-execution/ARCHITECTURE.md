# S2 Execution OS - Architecture & Implementation Plan

## Overview
The S2 Execution OS bridges DeepSeek Harness agent execution with S2 Tech infrastructure (FreeLLM, 9Router, Ollama, n8n, Hindsight, and Captain Gateway).

## Modules
1. **Capability Router (`router.mjs`)**: Manages model fallback across FreeLLM, 9Router, and Ollama local models.
2. **Persistent Job Supervision (`supervisor.mjs`)**: Checkpoint-based long-running execution engine using S2 Execution MCP.
3. **Document & Media Generation (`document.py`, `pdf.py`, `media.mjs`)**: Generates reports, proposals, and verified media assets.
4. **n8n & Hindsight Bridge (`bridge.mjs`)**: Synchronizes project memory and workflow automation once credentials are provided.

## Statuses
- Architecture Defined: Complete
- Stub Implementation: In Progress
- Authentication: Pending user provision of API keys.


## 2026-11-30 | DSH-PERF performance and reliability batch
<!-- DSH-PERF-20261130 -->

Owner baseline 13077 s / 356 tool calls / 25125980 reported tokens. Source-level redaction, scoped repeated-failure advisory, native deployment preflight/receipt adapter, existing objective-journal reuse and repeatable regression runner implemented. Evidence, current READY/USABLE/RESTRICTED scope and outstanding acceptance: [performance optimization register](../docs/s2/PERFORMANCE-OPTIMIZATION-2026-11-30.md). No new runtime/service, provider policy, production deployment or global Docker config changes. Hindsight live recall/retention and full post-change project benchmark remain outstanding. Existing source changes preserved.


## 2026-11-30 | External plugin evidence and selective integration
<!-- DSH-EXTERNAL-20261130 -->

External research, isolated pinned RTK/Context Mode/Gitleaks benchmarks, native LSP real TypeScript 4/4, task-specific native overlay and guidance, 24-row external candidate catalog, desktop/mobile isolated source browser verification and private Captain catalog/metric source integration. Native targeted ripgrep won the known-marker benchmark; no blanket external activation. [External plugin evidence register](../docs/s2/EXTERNAL-PLUGIN-OPTIMIZATION-2026-11-30.md). DSH-004 remains PARTIAL for external lifecycle and activation, DSH-026 native historical catalog status preserved; new external catalog source tested, live Captain acceptance pending. Hindsight fresh recall/retain, actual real-project performance and full credential isolation pending. No credential, provider, global config or production changes.
