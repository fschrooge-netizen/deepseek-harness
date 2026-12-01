# DSH-003 build and startup acceptance

## Implementation
- Canonical explicit command: python3 s2-execution/build-runtime.py build --run-id UNIQUE.
- Frozen offline install, existing shared store guard, full upstream serial build, upstream client record validation, exact source and artifact identities, SHA256 receipt, no release promotion.
- Web launcher checks build contract and independent approval. Source-based headless and version checks retain previous policy; no implicit update/build.
- Dashboard Build candidate and Benchmark startup controls reuse the same native implementation. No extra runtime or dependencies.
- Contract tests: 12/12; actual busy web launch exit 78 with no pnpm, Git or compiler exec.

## Failed build preserved
Run 20261128-003-01: store guard/frozen install passed; full build 3 gates passed, Host bundle failed because reasoning-recovery was missing from the host aggregate project references. Six dependent gates skipped. Corrected tsconfig.host.json and package reference to vendor Cordis; targeted compiler exit 0 and required emitted entry exists. Corrected verifier excludes atime from file identity.

## Corrected build
Run 20261128-003-02 started on 2026-11-28 at 09:57 SAST. By 10:01, native addon, Host Typert, host compiler, Host bundle and Desktop bundle passed; client compiler running. The process chains the isolated startup benchmark only after the complete verified build succeeds, under the maintenance locks. No release-marker creation or production service startup.

Evidence: ~/.local/state/s2-deepseek/startup-acceptance/20261128-003-02/ and verified-build.json.
Benchmark: docs/s2/control-centre/benchmark-startup.mjs; receipts in startup-acceptance/startup-*/receipt.json.
Acceptance thresholds: 5 preflight, 3 process-cold and 5 warm trials, medians <=2s, <=15s and <=2s respectively, no build/install exec, verified artifacts and source unchanged. Isolated keyless real Web profile; no model turns; production approval remains independent.

Do not mark PASS based only on compiler exit or control centre HTTP 200. The current complete-build receipt and actual browser startup benchmark must be inspected. Actual production launch remains gated by DSH-032 and other release requirements.
