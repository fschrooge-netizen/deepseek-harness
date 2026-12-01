#!/usr/bin/env python3
"""Independent local acceptance of the S2 native execution layer. No release or deploy."""
import argparse
import hashlib
import json
import os
import re
import subprocess
import time
import tempfile
import runpy
from datetime import datetime,timezone
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
STATE=Path.home()/".local/state/s2-deepseek/batch-acceptance"
TESTS=["test-task-policy.mjs","test-workspace-guard.mjs","test-review-workflow.mjs","test-captain-worker.mjs","test-recovery.mjs","test-browser-qa.mjs"]
SOURCE=["task-policy.mjs","task-launch.mjs","task-guard.mjs","workspace-guard.mjs","review-workflow.mjs","review-guard.mjs","captain-worker.mjs","supervisor.mjs","browser-qa.mjs","plugin-inventory.py","plan-report.py","batch-acceptance.py","benchmark-native.py","verify-review-receipt.py"]+TESTS
PY_TESTS=["test-recovery-report.py","test-efficiency-report.py"]
SOURCE += PY_TESTS + ["delegation-policy.mjs","recovery-report.py","efficiency-report.py","context-report.py","router.mjs","run-unit-regression.py"]
NATIVE=[
 "packages/core/agent-loop/tests/loop.spec.ts",
 "packages/core/agent-loop/tests/resume.spec.ts",
 "packages/core/agent-loop/tests/request-reconstruction.spec.ts",
 "packages/core/agent-loop/tests/s2-project-policy.spec.ts",
 "packages/core/agent-loop/tests/s2-route-policy.spec.ts",
 "packages/fs/tool-fs/tests/read-image.spec.ts",
 "packages/fs/tool-fs/tests/tools.spec.ts",
 "packages/core/tools/tests/activation.spec.ts",
 "packages/skill/tool-skill/tests/tool-skill.spec.ts",
 "packages/compaction/compaction-basic/tests/compaction-basic.spec.ts",
 "packages/compaction/compaction-basic/tests/compaction-loop-repro.spec.ts",
 "packages/guard/repeat-tool-reminder/tests/repeat-tool-reminder.spec.ts",
 "packages/llm/llm-retry/tests/retry.spec.ts",
 "packages/goal/goal-round-driver/tests/goal-round-driver.spec.ts",
 "packages/goal/tool-goal/tests/tool-goal.spec.ts",
 "packages/subagent/tool-subagent/tests/tool-subagent.spec.ts",
 "packages/team/tool-agent-team/tests/tool-team.spec.ts",
]
def now():return datetime.now(timezone.utc).isoformat()
def fingerprint():
    h=hashlib.sha256()
    for name in sorted(set(SOURCE)):
        data=(ROOT/"s2-execution"/name).read_bytes()
        h.update(name.encode()+b"\0"+hashlib.sha256(data).digest())
    native=runpy.run_path(str(ROOT/"s2-execution/run-unit-regression.py"))["fingerprint"]()
    h.update(native.encode())
    return h.hexdigest()
def main():
    a=argparse.ArgumentParser()
    a.add_argument("--run-id",required=True)
    a.add_argument("--native",action="store_true",help="include focused native suites with isolated RAM-backed test fixtures when available")
    args=a.parse_args()
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,90}",args.run_id):a.error("Invalid run ID")
    os.umask(0o077)
    out=STATE/args.run_id
    out.mkdir(parents=True,exist_ok=False)
    receipt={"started":now(),"state":"running","sourceFingerprint":fingerprint(),"scope":"focused-native-and-execution" if args.native else "execution-only","steps":[]}
    def save():
        p=out/"receipt.tmp"
        p.write_text(json.dumps(receipt,indent=2)+"\n")
        p.replace(out/"receipt.json")
    def step(name,cmd,validate,timeout=180,env=None):
        t=time.monotonic()
        path=out/(name+".log")
        with path.open("wb") as f:
            try:code=subprocess.run(cmd,cwd=ROOT,stdout=f,stderr=subprocess.STDOUT,timeout=timeout,env=env).returncode
            except subprocess.TimeoutExpired:code=124
        raw=path.read_text(errors="replace")
        detail=validate(raw)
        row={"name":name,"exit":code,"seconds":round(time.monotonic()-t,2),"passed":code==0 and detail.get("valid") is True,"details":detail,"sha256":hashlib.sha256(path.read_bytes()).hexdigest()}
        receipt["steps"].append(row);save();print(json.dumps(row),flush=True)
    def jsoncheck(raw,field,count):
        try:
            j=json.loads(raw);return {"valid":len(j[field])>=count,"count":len(j[field])}
        except (ValueError,KeyError,TypeError):return {"valid":False}
    def tap(raw):
        matches={k:int(v) for k,v in re.findall(r"^# (tests|pass|fail|skipped|todo|cancelled) (\d+)$",raw,re.M)}
        return {"valid":matches.get("tests",0)>0 and matches.get("tests")==matches.get("pass") and not any(matches.get(k,0) for k in ("fail","skipped","todo","cancelled")),"counts":matches}
    def unittest_check(raw):
        match=re.search(r"Ran (\d+) tests? in ",raw)
        return {"valid":bool(match and int(match.group(1))>0 and re.search(r"^OK$",raw,re.M)),"count":int(match.group(1)) if match else 0}
    def native_check(raw):
        try:
            j=json.loads((out/"native-result.json").read_text())
            expected={str((ROOT/p).resolve()) for p in NATIVE}
            actual={str(Path(x["name"]).resolve()) for x in j["testResults"]}
            return {"valid":j.get("success") is True and actual==expected and j["numPassedTests"]>0 and j["numFailedTests"]==0,"files":len(actual),"expectedFiles":len(expected),"passed":j["numPassedTests"],"failed":j["numFailedTests"],"skipped":j["numPendingTests"],"todo":j["numTodoTests"],"missingFiles":sorted(expected-actual),"unexpectedFiles":sorted(actual-expected),"resultSHA256":hashlib.sha256((out/"native-result.json").read_bytes()).hexdigest()}
        except (OSError,ValueError,KeyError,TypeError):return {"valid":False}
    save()
    try:
        step("master-plan",["python3","s2-execution/plan-report.py","--json"],lambda raw:jsoncheck(raw,"requirements",43))
        step("plugin-inventory",["python3","s2-execution/plugin-inventory.py"],lambda raw:jsoncheck(raw,"packages",1))
        step("execution-tests",["node","--test","--test-concurrency=1","--test-reporter=tap",*["s2-execution/"+f for f in TESTS]],tap,240)
        for test in PY_TESTS:
            step(test.removesuffix(".py"),["python3","s2-execution/"+test],unittest_check)
        if args.native:
            base=Path("/dev/shm")
            with tempfile.TemporaryDirectory(prefix="s2-acceptance-",dir=base if base.is_dir() and os.access(base,os.W_OK) else None) as tmp:
                receipt["fixtureStorage"]="ram-backed" if str(tmp).startswith("/dev/shm/") else "default-temp"
                step("native-focused",[str(ROOT/"node_modules/.bin/vitest"),"run","--maxWorkers=1","--reporter=dot","--reporter=json",f"--outputFile.json={out/'native-result.json'}",*NATIVE],native_check,300,dict(os.environ,TMPDIR=tmp))
        receipt["sourceUnchanged"]=fingerprint()==receipt["sourceFingerprint"]
        receipt["state"]="passed" if receipt["sourceUnchanged"] and len(receipt["steps"])==3+len(PY_TESTS)+int(args.native) and all(x["passed"] for x in receipt["steps"]) else "failed"
    except BaseException:
        receipt["state"]="interrupted"
        raise
    finally:
        receipt["finished"]=now();save();print("BATCH_RECEIPT",out/"receipt.json",receipt["state"],flush=True)
    return 0 if receipt["state"]=="passed" else 1
if __name__=="__main__":raise SystemExit(main())
