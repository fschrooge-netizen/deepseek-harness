#!/usr/bin/env python3
"""Run bounded local regression checks and persist only metadata, never raw logs."""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time

ROOT=Path(__file__).resolve().parent.parent
STATE=Path.home()/".local/state/s2-deepseek/performance"
TESTS=[
    ("native-agent-regression",["pnpm","exec","vitest","run",
       "packages/core/agent-loop/tests/s2-redaction.spec.ts",
       "packages/core/agent-loop/tests/s2-failure-signature.spec.ts",
       "packages/core/agent-loop/tests/s2-project-policy.spec.ts",
       "packages/core/agent-loop/tests/s2-route-policy.spec.ts",
       "packages/guard/repeat-tool-reminder/tests/repeat-tool-reminder.spec.ts",
       "packages/compaction/compaction-basic/tests/compaction-basic.spec.ts",
       "packages/jobs/jobs-local/tests/jobs.spec.ts",
       "packages/jobs/tool-jobs/tests/tool-jobs.spec.ts",
       "packages/shell/tool-bash/tests/background.spec.ts","--reporter=dot"]),
    ("native-typecheck",["pnpm","exec","tsc","-p","packages/core/agent-loop/tsconfig.json","--noEmit"]),
    ("release-evidence",["python3","s2-execution/test-performance-evidence.py"]),
    ("objective-journal",["node","s2-execution/test-performance-supervisor.mjs"]),
    ("recovery",["node","s2-execution/test-recovery.mjs"]),
    ("captain-worker",["node","s2-execution/test-captain-worker.mjs"]),
    ("task-routing",["node","s2-execution/test-task-policy.mjs"]),
    ("efficiency-analytics",["python3","s2-execution/test-efficiency-report.py"]),
    ("shared-deployment-engine",["python3","-m","unittest","discover","-s",str(Path.home()/".local/share/s2-skills/s2tech-deploy/native/tests")]),
]
SOURCES=[
 "packages/core/agent-loop/src/s2-redaction.ts",
 "packages/core/agent-loop/src/s2-failure-signature.ts",
 "packages/core/agent-loop/src/s2-project-policy.ts",
 "s2-execution/performance-evidence.py","s2-execution/performance-regression.py",
 "s2-execution/supervisor.mjs","s2-execution/server.mjs","s2-execution/captain-worker.mjs",
]
def run(name,args,tmp):
    if name=="native-typecheck":
        args=[*args,"--tsBuildInfoFile",str(Path(tmp)/"typecheck.tsbuildinfo")]
    start=time.monotonic()
    row={"name":name,"startedAt":dt.datetime.now(dt.timezone.utc).isoformat()}
    try:
        p=subprocess.run(args,cwd=ROOT,text=True,capture_output=True,timeout=180,env={**os.environ,"CI":"true","NO_COLOR":"1"})
        row.update(exitCode=p.returncode,status="PASS" if p.returncode==0 else "FAIL")
        output=re.sub(r"\x1b\[[0-9;]*m","",p.stdout+"\n"+p.stderr)
        for pattern in (r"Tests\s+(\d+)\s+passed",r"(?m)^ℹ pass (\d+)",r"Ran (\d+) tests? in"):
            found=re.search(pattern,output)
            if found:
                row["reportedTestCount"]=int(found[1]);break
        # Never retain stdout/stderr; a digest is not an acceptance result.
    except (OSError,subprocess.TimeoutExpired) as exc:
        row.update(status="BLOCKED",errorType=type(exc).__name__)
    row["elapsedMs"]=round((time.monotonic()-start)*1000)
    print(json.dumps(row),flush=True)
    return row
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--only",choices=[x[0] for x in TESTS],action="append")
    a=p.parse_args()
    STATE.mkdir(parents=True,exist_ok=True,mode=0o700)
    before={s:hashlib.sha256((ROOT/s).read_bytes()).hexdigest() for s in SOURCES}
    started=dt.datetime.now(dt.timezone.utc).isoformat()
    with tempfile.TemporaryDirectory(prefix="dsh-perf-") as tmp:
        rows=[run(n,c,tmp) for n,c in TESTS if not a.only or n in a.only]
    after={s:hashlib.sha256((ROOT/s).read_bytes()).hexdigest() for s in SOURCES}
    receipt={"schema":1,"startedAt":started,"finishedAt":dt.datetime.now(dt.timezone.utc).isoformat(),
        "revision":subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip(),
        "sourceHashes":before,"sourceUnchanged":before==after,"suites":rows,
        "scope":"local source regression; no live inference, publication, production changes or cross-machine proof"}
    fd,path=tempfile.mkstemp(prefix="regression-",suffix=".json",dir=STATE)
    with os.fdopen(fd,"w") as f:json.dump(receipt,f,indent=2);f.write("\n")
    print("RECEIPT",path,flush=True)
    return 0 if before==after and all(r["status"]=="PASS" for r in rows) else 1
if __name__=="__main__":raise SystemExit(main())
