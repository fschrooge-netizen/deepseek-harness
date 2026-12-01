# Native WSL role routing

## S2 task-based model routing (2026-11-27)
- Keep one capable lead model for the entire implementation batch. Do not automatically rotate the lead model on every terminal command; Bash and file tools already execute locally and do not need separate inference for each invocation.
- For native DeepSeek Harness, prefer the existing subagent tool with explicit provider/model for genuinely independent bounded tasks. Use list_subagent_models to confirm availability. Never delegate secret inspection, production writes, or overlapping source edits.
- Candidate zero-price routes exposed by the local 9Router catalog: provider s2-9router, model oc/deepseek-v4.1-flash-free (coding lead and TypeScript); oc/nemotron-3.5-lightning-free (read-only inventory, log triage, test summaries); oc/mimo-v2.6-flash-free (reasoning, database design and final review); oc/nemotron-3.5-super-vl-free (UI visual review, only after vision transport is verified). Model names are role hints, not measured quality rankings.
- Use these routes only after successful authenticated inference and confirmation of free eligibility. Never treat catalog visibility as a tool or vision capability test. On 401, 429 or repeated failures, stop retrying that model and use another previously verified free route or report a blocker. No paid or unknown-cost fallback.
- Keep FreeLLM auto available for deliberate manual fallback only when its active chain is confirmed free; do not change the current session model mid-task. Use fresh sessions at phase boundaries; batch read-only calls, minimize repeated context, and compact at verified checkpoints.
- Do not pass private learner data, credentials or production secrets to specialist agents. For UI review use synthetic screenshots. Preserve canonical repository and no concurrent edits to the same file.

Configured in web and headless profiles. Existing FreeLLM auto default retained until a specific coding route passes native authenticated tests. Vision not enabled pending successful image test. The running web service is not restarted; reload at an idle session boundary.
