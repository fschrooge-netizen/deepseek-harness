#!/usr/bin/env python3
"""Refresh only the existing R0 gateway coding routes; never invent quota."""
import datetime, json, os, pathlib, tempfile, time, urllib.request
root=pathlib.Path.home()/".config/s2-ai-gateway"
expected={"s2-free-lead":"nvidia/nemotron-3-ultra-550b-a55b:free","s2-free-fallback":"nvidia/nemotron-3.5-lightning:free"}
data=json.loads((root/"clients.json").read_text())
key=data.get("clients",data)["s2-dsh-runtime"]["key"]
def request(url,body=None,private=False):
    headers={"Content-Type":"application/json"}
    if private:headers["Authorization"]="Bearer "+key
    r=urllib.request.Request(url,data=None if body is None else json.dumps(body).encode(),headers=headers)
    with urllib.request.urlopen(r,timeout=25) as res:return res.status,json.load(res)
def write(routes):
    result={"verifiedAt":datetime.datetime.now(datetime.timezone.utc).isoformat(),"routes":routes}
    fd,name=tempfile.mkstemp(prefix=".probes-",dir=root)
    with os.fdopen(fd,"w") as f:json.dump(result,f,indent=2);f.write("\n")
    os.replace(name,root/"dsh-route-probes.json")
def main():
    base="http://127.0.0.1:8788"
    _,q=request(base+"/v1/quota",private=True)
    p=q["providers"]["openrouter"];c=q["client"]
    print("Gateway local limits:",json.dumps({"provider_daily":p.get("daily_limit"),"provider_rpm":p.get("minute_limit"),"client_daily":c.get("daily_limit"),"client_rpm":c.get("minute_limit"),"provider_upstream_remaining":p.get("upstream_remaining"),"owner_confirmed_no_billing":q.get("owner_confirmed_no_billing",[])}),flush=True)
    if q.get("paid_models_allowed") is not False or not p.get("r0_allowed") or p.get("circuit_open") or not all(x is None or (isinstance(x,int) and x>=4) for x in (p.get("daily_remaining"),p.get("minute_remaining"),c.get("daily_remaining"),c.get("minute_remaining"))):
        raise RuntimeError("R0 eligibility or reserve insufficient")
    _,catalog=request("https://openrouter.ai/api/v1/models")
    models={m["id"]:m for m in catalog["data"]}
    for alias,model in expected.items():
        m=models[model]
        if not model.endswith(":free") or not all(float(m["pricing"][k])==0 for k in ("prompt","completion")) or "tools" not in m.get("supported_parameters",[]):raise RuntimeError("Catalog R0/tool eligibility changed")
        if not any(r["alias"]==alias and r["model"]==model and r["account_scope"]=="gateway:openrouter" and r["local_fallback"] is False for r in q["coding_routes"]):raise RuntimeError("Gateway mapping changed")
    routes=[]
    for alias,model in expected.items():
        t=time.monotonic()
        payload={"model":alias,"messages":[{"role":"user","content":"Call fixture_echo with value S2-OK. Do not answer in prose."}],"tools":[{"type":"function","function":{"name":"fixture_echo","description":"Echo value","parameters":{"type":"object","properties":{"value":{"type":"string"}},"required":["value"]}}}],"tool_choice":"required","max_tokens":512}
        status,j=request(base+"/v1/chat/completions",payload,True)
        choice=j["choices"][0]
        calls=choice["message"].get("tool_calls",[])
        verified=any(x["function"]["name"]=="fixture_echo" and json.loads(x["function"]["arguments"]).get("value")=="S2-OK" for x in calls)
        if status!=200 or j.get("model")!=model or not verified:raise RuntimeError("Structured route probe failed")
        routes.append({"alias":alias,"http":status,"reportedModel":model,"toolCallVerified":True,"finish":choice.get("finish_reason"),"seconds":round(time.monotonic()-t,2)})
    write(routes)
    print("R0 route revalidation PASS")
if __name__=="__main__":
    try:main()
    except Exception as e:raise SystemExit("Route revalidation failed: "+type(e).__name__) from None
