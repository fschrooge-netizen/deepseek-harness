---
description: "Diagnostic helpers for output-limit termination, malformed tool-call fragments and in-memory turn checkpoints."
kind: "package-reference"
---

# @deepseek-ai/dsh-reasoning-recovery

## Summary

Use these helpers to inspect model output that ended at the token limit and detect incomplete JSON tool-call fragments. The helpers do not execute extracted tool calls, invent missing arguments or persist checkpoints. Native bounded continuation is owned by the agent loop.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

## Use this package

The module exports parseToolCallFromText, validateToolCallMarkup, detectTruncatedToolCall, extractTextFromChunks, hasToolCallBlocks and createTurnCheckpoint. These functions operate on supplied data; a successful parse is not authorization to dispatch a tool.

## Understand the implementation

The recovery.ts module contains the parsing and checkpoint helpers. The plugin.ts entry currently exposes configuration defaults and a no-op apply hook; it does not independently retry model calls or emit recovery events. Consumers own scheduling, authorization and durable session state.

## Model Experience

The agent loop can use the diagnostic results when deciding how to recover from a truncated output. Importing the helpers alone does not change the model's request or tool permissions.

## Known Limitations and Deferred Work

Fragment recognition is heuristic. In-memory checkpoints are not durable recovery records. The plugin itself does not provide automatic retry. An incomplete or malformed argument must not become an executable call.

## Dev Note

Keep these helpers separate from the native agent loop's continuation policy. Do not introduce a second turn driver. The S2 execution history records the acceptance status and live-test limitations.
