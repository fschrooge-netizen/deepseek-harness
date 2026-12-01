#!/usr/bin/env python3
"""Controlled real-native benchmark; runs sequentially, never switches billing or deploys."""
import argparse
import hashlib
import json
import os
import pathlib
import re
import subprocess
import time
from datetime import datetime,timezone
H=pathlib.Path.home()
ROOT=H/"dev/deepseek-harness"
CASES=[
 ("inspection","Read-only: use native read to read package.json. Return the package name exactly. Do not modify anything."),
 ("standard","Use the native read tool to read package.json. Return the package name exactly. Do not modify anything."),
 ("standard-simple",f"Read {ROOT}/package.json"),
 ("inspection-exact",f"Read-only: use the native read tool with the exact file_path {ROOT}/package.json. Return the package name exactly. Do not search directories or modify anything."),
 ("review","Review workflow: package.json, README.md")
]
def main():
    a=argparse.ArgumentParser()
    a.add_argument("--run-id",required=True);a.add_argument("--case",choices=[c[0] for c in CASES],action="append");a.add_argument("--repeats",type=int,default=2)
    args=a.parse_args()
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,90}",args.run_id) or not 1<=args.repeats<=3:a.error("Invalid run ID or repeat count")
    os.umask(0o077);out=H/".local/state/s2-deepseek/benchmarks"/args.run_id;out.mkdir(parents=True,exist_ok=False)
    result={"state":"running","started":datetime.now(timezone.utc).isoformat(),"revision":subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip(),"cases":[]}
    def save():
        tmp=out/"receipt.tmp";tmp.write_text(json.dumps(result,indent=2)+"\n");tmp.replace(out/"receipt.json")
    save()
    for n in range(args.repeats):
        for name,objective in CASES:
            if args.case and name not in args.case:continue
            started=time.monotonic()
            row={"case":name,"trial":n+1,"passed":False}
            try:
                r=subprocess.run([str(H/".local/bin/s2-dsh-job"),"deepseek-harness"],input=objective+"\n",text=True,capture_output=True,timeout=960,cwd=ROOT)
                events=[]
                for line in r.stdout.splitlines():
                    try:events.append(json.loads(line))
                    except ValueError:pass
                final=next((e for e in reversed(events) if e.get("type")=="final"),{})
                sid=final.get("sessionId") or next((e.get("sessionId") for e in events if e.get("type")=="session"),None)
                call_events=[e for e in events if e.get("type")=="tool_call"]
                calls=[e.get("tool") for e in call_events]
                successful={e.get("callId") for e in events if e.get("type")=="tool_result" and e.get("status")=="completed"}
                row.update(exit=r.returncode,sessionId=sid,reason=final.get("reason",{}).get("kind"),toolCalls=len(calls),tools=calls)
                strategy=next((e for e in events if e.get("type")=="s2_strategy"),{})
                row["routing"]={k:strategy.get(k) for k in ("taskClass","delegation","routingReason","requestedModel","reasoningMode","reasoningEffort","strategy")}
                if sid:
                    f=H/".local/state/s2-deepseek/analytics"/hashlib.sha256(sid.encode()).hexdigest()/"1.json"
                    if f.is_file():
                        j=json.loads(f.read_text());row["metrics"]={k:j.get(k) for k in ("usage","wallMs","calls","failures","exactRepeatedCalls","requestedModels","reportedModels")}
                if name=="review":
                    expected=any(e.get("tool")=="workflow" and e.get("callId") in successful for e in call_events)
                    if expected and sid:
                        proof=subprocess.run(["python3",str(ROOT/"s2-execution/verify-review-receipt.py"),sid,"package.json","README.md"],capture_output=True,text=True,timeout=60)
                        try:row["independentWorkflowProof"]=json.loads(proof.stdout)
                        except ValueError:row["independentWorkflowProof"]={"passed":False}
                        expected=proof.returncode==0 and row["independentWorkflowProof"].get("passed") is True
                    else:expected=False
                else:
                    expected="@deepseek-ai/dsh-root" in final.get("text","") and any(e.get("tool")=="read" and e.get("callId") in successful for e in call_events)
                row["passed"]=r.returncode==0 and row["reason"]=="completed" and expected and row.get("metrics",{}).get("failures")==0
            except subprocess.TimeoutExpired:row["reason"]="deadline"
            row["seconds"]=round(time.monotonic()-started,2);result["cases"].append(row);save();print(json.dumps(row),flush=True)
    result["state"]="passed" if result["cases"] and all(r["passed"] for r in result["cases"]) else "failed"
    result["finished"]=datetime.now(timezone.utc).isoformat();save()
    print("BENCHMARK_RECEIPT",out/"receipt.json",result["state"])
    return 0 if result["state"]=="passed" else 1
if __name__=="__main__":raise SystemExit(main())
