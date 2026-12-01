#!/usr/bin/env python3
"""Print every authoritative requirement; reject missing, duplicate or invalid IDs."""
import argparse
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
def load_plan(path):
    rows=[]
    usability={}
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("| USE-"):
            cols=[c.strip() for c in line.strip("|").split("|")]
            if len(cols)!=5 or cols[1] not in {"READY","USABLE","RESTRICTED","NOT READY"} or not all(cols):
                raise ValueError("Invalid operational usability row")
            key=cols[0].replace("USE-","DSH-",1)
            if key in usability:raise ValueError("Duplicate usability ID: "+key)
            usability[key]=dict(zip(("usability","what_works","limitations","workaround"),cols[1:]))
        if line.startswith("| DSH-"):
            cols=[c.strip() for c in line.strip("|").split("|")]
            if len(cols)!=4 or cols[2] not in {"PASS","PARTIAL","OPEN","BLOCKED"}:
                raise ValueError(f"Invalid work register row: {cols[0]}")
            rows.append(dict(zip(("id","requirement","status","evidence_and_remaining"),cols)))
    expected=[f"DSH-{n:03}" for n in range(1,44)]
    if [r["id"] for r in rows]!=expected:
        raise ValueError("Register must contain all 43 original IDs in order, exactly once")
    if set(usability)!=set(expected):raise ValueError("Usability register must cover all 43 IDs")
    for row in rows:row.update(usability[row["id"]])
    return rows

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--json",action="store_true")
    args=parser.parse_args()
    rows=load_plan(ROOT/"docs/s2/MASTER-PLAN.md")
    if args.json:
        print(json.dumps({"requirements":rows,"counts":dict(Counter(r["status"] for r in rows)),"usability_counts":dict(Counter(r["usability"] for r in rows))},indent=2))
    else:
        print("| ID | Requirement | Status | Evidence and remaining acceptance | Usability | What works | Limitations | Workaround |\n|---|---|---|---|---|---|---|---|")
        for row in rows:
            print("| "+" | ".join(row.values())+" |")
        print("\nTotals: "+", ".join(f"{k}: {v}" for k,v in Counter(r["status"] for r in rows).items()))
        print("Usability: "+", ".join(f"{k}: {v}" for k,v in Counter(r["usability"] for r in rows).items()))
if __name__=="__main__":
    main()
