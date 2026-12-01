#!/usr/bin/env python3
"""Native deployment evidence adapter; does not build, publish or promote."""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import time

BASELINE = {
    "source": "owner-supplied Ilmun Noor deployment assessment",
    "durationSeconds": 13077, "credentialWaitSecondsApprox": 4740,
    "steps": 348, "toolCalls": 356, "shellJobs": 232,
    "nonzeroShellExits": 33, "cancelledShellJobs": 3, "additionalToolErrors": 11,
    "reportedTokens": 25125980, "cachedInputTokens": 23180000,
    "outputTokens": 132365, "compactions": 4,
    "automaticFailover": True, "productionDeployment": True,
    "plaintextCredentialExposure": True,
}
PROJECTS = {"ilmun-noor", "s2-ai-captain"}
SHA = re.compile(r"^[0-9a-f]{40}$")
DIGEST = re.compile(r"^sha256:[0-9a-f]{64}$")
ID = re.compile(r"^[a-z0-9]{8,64}$")


def release_evidence(path, root, project, commit):
    """Only accept a native release receipt with matching identity and original time."""
    if project not in PROJECTS or not SHA.fullmatch(commit):
        raise ValueError("Invalid project or exact commit")
    path, root = Path(path), Path(root).resolve()
    if path.is_symlink() or path.parent.is_symlink() or path.resolve().parent.parent != root:
        raise ValueError("Receipt outside native release directory")
    if path.name != "RELEASE-RESULT.json" or not path.parent.name.startswith(project+"-"+commit[:8]+"-"):
        raise ValueError("Invalid receipt path")
    raw = path.read_bytes()
    if len(raw) > 65536:
        raise ValueError("Receipt too large")
    d = json.loads(raw)
    if d.get("project") != project or d.get("commit") != commit:
        raise ValueError("Receipt identity mismatch")
    timestamp = d.get("verified_at")
    if not isinstance(timestamp, str):
        raise ValueError("Original timestamp missing")
    at = dt.datetime.fromisoformat(timestamp)
    if at.tzinfo is None:
        raise ValueError("Timestamp offset missing")
    if d.get("status") not in {"VERIFIED", "BLOCKED"}:
        raise ValueError("Unknown release receipt status")
    digest = d.get("new_digest")
    verified = (d["status"] == "VERIFIED" and isinstance(digest, str) and bool(DIGEST.fullmatch(digest))
                and d.get("new_tag") == "sha-"+commit)
    if d["status"] == "VERIFIED" and not verified:
        raise ValueError("Invalid verified release receipt")
    deployment_id = d.get("deployment_id")
    if deployment_id is not None and (not isinstance(deployment_id, str) or not ID.fullmatch(deployment_id)):
        raise ValueError("Invalid deployment ID")
    return {
        "project": project, "commit": commit, "originalVerifiedAt": timestamp,
        "receiptSha256": hashlib.sha256(raw).hexdigest(), "sourceReceipt": str(path.resolve()),
        "execution": "COMPLETED" if verified else "BLOCKED",
        "deployment": "VERIFIED" if verified else "NOT_VERIFIED",
        "functionalVerification": "NOT_ESTABLISHED",
        "projectCompletion": "NOT_ESTABLISHED",
        "deploymentId": deployment_id, "digest": digest if verified else None,
        "imageSource": d.get("image_source") if d.get("image_source") in {"local-build", "local-reuse", "registry-reuse"} else None,
        "canaryCleanup": "FAILED" if "canary_cleanup" in d else "NO_FAILURE_RECORDED",
    }


def preflight(project, commit, *, home=None, runner=subprocess.run):
    """Reuse enrolled native engine with an isolated child env, never global config."""
    if project not in PROJECTS or not SHA.fullmatch(commit):
        raise ValueError("Invalid project or exact commit")
    home = Path(home or Path.home())
    native = home/".config/s2/deploy/docker"
    enrolled = native/".s2-native-enrolled"
    config = native/"config.json"
    exe = home/".local/bin/s2-deploy"
    start = time.monotonic()
    result = {"project":project, "commit":commit, "mode":"read-only-plan", "status":"BLOCKED"}
    if not enrolled.is_file() or not config.is_file() or not exe.is_file():
        return {**result, "reason":"Native deployment enrollment or engine missing"}
    env = dict(os.environ, DOCKER_CONFIG=str(native))
    try:
        p = runner([str(exe),project,"--commit",commit,"--plan"], env=env, text=True,
                   capture_output=True, timeout=180)
    except (OSError, subprocess.TimeoutExpired) as exc:
        return {**result, "reason":type(exc).__name__, "elapsedMs":round((time.monotonic()-start)*1000)}
    result.update(exitCode=p.returncode, elapsedMs=round((time.monotonic()-start)*1000))
    # The shared engine prints other diagnostics before its JSON plan. Never relay
    # raw stdout/stderr; require the exact matching plan and expose counts only.
    decoder = json.JSONDecoder()
    plan = None
    for match in re.finditer(r"(?m)^\{", p.stdout):
        try:
            obj, _ = decoder.raw_decode(p.stdout[match.start():])
            if isinstance(obj, dict) and obj.get("project")==project and obj.get("commit")==commit and obj.get("mode")=="plan":
                plan=obj
        except ValueError:
            continue
    if p.returncode or plan is None:
        return {**result, "reason":"Native plan failed or no matching structured plan"}
    blocks=plan.get("execution_blockers")
    if not isinstance(blocks,list):
        return {**result,"reason":"Missing execution blocker register"}
    return {**result, "status":"PLAN_CLEAR" if not blocks else "BLOCKED",
            "blockerCount":len(blocks),"productionHealthy":plan.get("production_status")=="running:healthy",
            "registryPublishVerified":False,"deploymentAuthorized":False}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    cmds=p.add_subparsers(dest="command",required=True)
    cmds.add_parser("baseline")
    for name in ("preflight","receipt"):
        q=cmds.add_parser(name);q.add_argument("project",choices=sorted(PROJECTS));q.add_argument("commit")
        if name=="receipt":q.add_argument("path",type=Path)
    a=p.parse_args()
    try:
        if a.command=="baseline": value=BASELINE
        elif a.command=="receipt": value=release_evidence(a.path,Path.home()/".local/state/s2tech-release",a.project,a.commit)
        else:value=preflight(a.project,a.commit)
    except (ValueError,OSError,TypeError,KeyError) as exc:
        print(json.dumps({"status":"INVALID","errorType":type(exc).__name__}))
        return 2
    print(json.dumps(value,indent=2))
    return 1 if value.get("status")=="BLOCKED" else 0

if __name__=="__main__":
    raise SystemExit(main())
