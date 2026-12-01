#!/usr/bin/env python3
"""Inventory shipped plugins without loading plugin code or private runtime config."""
import json
import re
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
def inventory():
    catalog={}
    for p in sorted((ROOT/"packages").glob("*/*/package.json")):
        j=json.loads(p.read_text())
        name=j.get("name")
        if not isinstance(name,str): continue
        catalog[name]={"name":name,"path":str(p.parent.relative_to(ROOT)),"version":j.get("version"),"status":"inventoried-not-approved","profiles":[]}
    for patch in sorted((ROOT/"packages/bundle").glob("**/*.patch.yml")):
        for name in set(re.findall(r"['\"]?(@deepseek-ai/dsh-[a-z0-9-]+)(?:/[a-z0-9-]+)?['\"]?",patch.read_text())):
            if name in catalog: catalog[name]["profiles"].append(str(patch.relative_to(ROOT)))
    return {"packages":list(catalog.values()),"counts":{"inventoried":len(catalog),"referenced_in_profiles":sum(bool(p["profiles"]) for p in catalog.values())},"note":"Inventory is not compatibility or approval; no plugin code loaded."}
if __name__=="__main__": print(json.dumps(inventory(),indent=2))
