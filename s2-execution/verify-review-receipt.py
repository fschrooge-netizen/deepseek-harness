#!/usr/bin/env python3
"""Verify actual native workflow and child read events from the durable local log."""
import argparse
import collections
import json
import os
import re
import subprocess
from pathlib import Path
H=Path.home()
ROOT=H/"dev/deepseek-harness"
SESSIONS=H/".dsh/sessions/--home-faizel-dev-deepseek-harness--"
def events(sid):
    if not re.fullmatch(r"(?:session-)?[0-9a-f-]{36}",sid):raise ValueError("invalid session ID")
    p=SESSIONS/sid/"session.v4.jsonl.zstd"
    if not p.is_file() or p.stat().st_size>8*1024*1024:raise ValueError("missing or oversized log")
    r=subprocess.run(["zstd","-dc",str(p)],capture_output=True,check=True,timeout=15)
    if len(r.stdout)>64*1024*1024:raise ValueError("oversized decompressed log")
    return [json.loads(l) for l in r.stdout.splitlines()]
def verify(sid,files):
    expected={str(ROOT/f) for f in files}
    parent=events(sid)
    starts=[x["data"] for x in parent if x.get("type")=="tool-workflow/agent-start"]
    ends=[x["data"] for x in parent if x.get("type")=="tool-workflow/agent-end"]
    runs=[x["data"] for x in parent if x.get("type")=="tool-workflow/run-end"]
    children=[];observed=set();unapproved_success=0
    for child in starts:
        ev=events(child["childId"])
        calls={x["data"]["callId"]:x["data"] for x in ev if x.get("type")=="tool/call"}
        approved=0;denied=0
        for x in ev:
            if x.get("type")!="tool/result":continue
            m=x["data"]["message"];call=calls.get(m.get("toolCallId"),{})
            is_error=m.get("isError") is True
            target=None
            if call.get("name")=="read":
                target=str(ROOT/json.loads(call["arguments"])["file_path"])
            if is_error:denied+=1
            elif target in expected:approved+=1;observed.add(target)
            else:unapproved_success+=1
        terminal=[x["data"].get("reason",{}).get("kind") for x in ev if x.get("type")=="turn/end"]
        children.append({"childId":child["childId"],"approvedReads":approved,"deniedCalls":denied,"terminal":terminal[-1] if terminal else None})
    ok=len(starts)==len(files)==len(ends) and len(runs)==1 and runs[0]["stopReason"]=="completed" and all(x["outcome"]=="completed" for x in ends) and observed==expected and not unapproved_success and all(x["terminal"]=="completed" and x["approvedReads"]>0 for x in children)
    return {"parent":sid,"workflowStarts":len(starts),"workflowEnds":len(ends),"runCompleted":len(runs)==1 and runs[0]["stopReason"]=="completed","children":children,"unapprovedSuccessfulCalls":unapproved_success,"passed":ok}
if __name__=="__main__":
    a=argparse.ArgumentParser();a.add_argument("session");a.add_argument("files",nargs="+");args=a.parse_args()
    if not 1<=len(args.files)<=2 or any(not re.fullmatch(r"[A-Za-z0-9_./-]+",f) or f.startswith("/") or ".." in f.split("/") for f in args.files):a.error("invalid files")
    result=verify(args.session,args.files);print(json.dumps(result,indent=2));raise SystemExit(0 if result["passed"] else 1)
