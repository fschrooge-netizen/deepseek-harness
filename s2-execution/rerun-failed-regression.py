#!/usr/bin/env python3
"""Exact failing-file repair lane; does not replace a full regression."""
import argparse
import fcntl
import hashlib
import importlib.util
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path

spec = importlib.util.spec_from_file_location("s2_full_regression", Path(__file__).with_name("run-unit-regression.py"))
full = importlib.util.module_from_spec(spec)
spec.loader.exec_module(full)

def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("--from-run", required=True)
    a.add_argument("--run-id", required=True)
    args = a.parse_args()
    if any(not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", v) for v in [args.from_run,args.run_id]):
        a.error("Invalid run ID")
    os.umask(0o077)
    old = full.STATE / args.from_run
    source = old / "receipt.json"
    receipt_old = json.loads(source.read_text())
    assert receipt_old["state"] == "failed", "Original run must have failed"
    with (full.STATE / "full-regression.lock").open("a") as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        out=full.STATE / args.run_id
        out.mkdir(exist_ok=False)
        result={"state":"running","scope":"failed-files-only","sourceRun":args.from_run,"sourceFingerprint":full.fingerprint(),"started":datetime.now(timezone.utc).isoformat(),"lanes":{},"originalReceiptSHA256":hashlib.sha256(source.read_bytes()).hexdigest()}
        def save():full.write_json(out/"receipt.json",result)
        save()
        try:
            result["gitVersion"]=full.capture(["git","--version"]).decode().strip()
            result["nativeBuild"]=full.execute([str(full.ROOT/"node_modules/.bin/tsx"),"native/system/scripts/build.ts","--host-addon-only"],out/"native-build.log")
            if result["nativeBuild"]["exit"] != 0:raise RuntimeError("Native host build failed")
            result["nativeTypeScript"]=full.execute(["pnpm","--dir","native/system","run","build:ts"],out/"native-ts.log")
            if result["nativeTypeScript"]["exit"] != 0:raise RuntimeError("Native TypeScript build failed")
            for lane, prior in receipt_old["lanes"].items():
                if lane not in dict(full.LANES):raise RuntimeError("Unknown lane")
                if prior["state"]=="passed":continue
                path=old/(lane+"-result.json")
                if hashlib.sha256(path.read_bytes()).hexdigest()!=prior.get("sha256"):raise RuntimeError("Original result digest mismatch")
                original=json.loads(path.read_text())
                expected={str(Path(x["name"]).resolve()) for x in original["testResults"] if x.get("status")=="failed" or any(y.get("status")=="failed" for y in x.get("assertionResults",[]))}
                if not expected:raise RuntimeError("No failed-file inventory")
                relative=sorted(str(Path(x).relative_to(full.ROOT)) for x in expected)
                row={"state":"running","expected_files":len(expected),"workers":1}
                result["lanes"][lane]=row
                full.write_json(out/(lane+"-selected.json"),relative)
                save()
                print(lane,len(relative),"failed files selected, Git",result["gitVersion"],flush=True)
                dest=out/(lane+"-result.json")
                row.update(full.execute([str(full.VITEST),"run","--project",lane,"--maxWorkers=1","--bail=0","--reporter=dot","--reporter=json",f"--outputFile.json={dest}",*relative],out/(lane+".log")))
                row["state"]="failed"
                if dest.is_file():
                    new=json.loads(dest.read_text())
                    actual={str(Path(x["name"]).resolve()) for x in new["testResults"]}
                    row.update(reported_files=len(actual),missing_files=sorted(expected-actual),unexpected_files=sorted(actual-expected),total=new["numTotalTests"],passed=new["numPassedTests"],failed=new["numFailedTests"],skipped=new["numPendingTests"],todo=new["numTodoTests"],sha256=hashlib.sha256(dest.read_bytes()).hexdigest())
                    if row["exit"]==0 and new.get("success") is True and expected==actual and row["passed"] and not row["failed"]:row["state"]="passed"
                save()
                print(lane,row["state"],row.get("passed"),row.get("failed"),flush=True)
            result["sourceUnchanged"]=full.fingerprint()==result["sourceFingerprint"]
            result["state"]="passed" if result["sourceUnchanged"] and result["lanes"] and all(v["state"]=="passed" for v in result["lanes"].values()) else "failed"
        except BaseException as e:
            result["state"]="interrupted" if isinstance(e,KeyboardInterrupt) else "failed"
            result["error"]=str(e)
        finally:
            result["finished"]=datetime.now(timezone.utc).isoformat();save()
        print("FAILED_FILE_RECEIPT",str(out/"receipt.json"),result["state"],flush=True)
        return 0 if result["state"]=="passed" else 1

if __name__=="__main__":raise SystemExit(main())
