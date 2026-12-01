#!/usr/bin/env python3
"""Bounded live tool capability probes using existing native profiles, never extracting keys."""
import argparse, concurrent.futures, hashlib, json, os, pathlib, subprocess, tempfile, time
H=pathlib.Path.home()
ROUTES=[
 ("s2-r0-gateway","s2-coding-gemini"),("s2-r0-gateway","s2-coding-groq"),
 ("s2-r0-gateway","s2-coding-cerebras"),("s2-freellm","auto"),
 ("s2-9router-harness","cf/@cf/zai-org/glm-4.7-flash"),("s2-9router","cf/@cf/qwen/qwen3.8-27b"),
 ("s2-9router","oc/deepseek-v4.1-flash-free"),
]
NVIDIA_MODEL="nvidia/nemotron-3.5-super-vl-120b-a12b"
NVIDIA_ALIAS="private/nvidia/nemotron-3.5-super-120b-a12b"
NVIDIA_ROUTES=[("s2-nvidia",NVIDIA_MODEL),("s2-nvidia-2",NVIDIA_MODEL)]
DIRECT_ROUTES=[("s2-experiential","deepseek-v4.1-flash"),("s2-abliteration","abliterated-model-large-flash")]
RELAY_ROUTES=[("s2-freellm","auto"),("s2-9router-harness","s2-ai"),("s2-9router","s2-ai"),("s2-freellm","glm-5.3-flash")]
def nvidia_proof(result):
 provider,model=result.get("provider"),result.get("model")
 verified=(provider,model) in NVIDIA_ROUTES and result.get("toolCallVerified") is True and result.get("exitCode")==0 and result.get("outcome")=="completed" and result.get("readCalls",0)>0 and result.get("toolFailures")==0 and result.get("requestedModels",{}).get(provider+"/"+model,0)>0 and set(result.get("reportedModels",{}))=={NVIDIA_ALIAS} and result["reportedModels"][NVIDIA_ALIAS]>0
 return {**result,"nativeReadVerified":bool(verified),"capability":"text-tools","reportedAliasObserved":bool(verified),"toolCallVerified":False}

def probe(route):
 provider,model=route
 t=time.monotonic()
 result={"provider":provider,"model":model,"verifiedAt":time.time(),"toolCallVerified":False}
 with tempfile.TemporaryDirectory(prefix="s2-route-probe-") as name:
  p=pathlib.Path(name)
  (p/"fixture.txt").write_text("S2_PROBE_47_OK\n")
  patch=p/"probe.yml"
  patch.write_text("- id: agent-default-model\n  config:\n    provider: "+provider+"\n    model: "+model+"\n- id: agent-loop\n  config:\n    s2RoutingPolicy: false\n    s2ProjectPolicy: true\n    maxOutputContinuations: 0\n")
  try:
   run=subprocess.run([str(H/".local/bin/s2-dsh"),"--profile","headless","--patch",str(patch),"--permission-mode","workspace-write","--approval-policy","never","--json","Use the native read tool to read fixture.txt in the current directory. Do not write or run commands. Return the exact text in that file."],cwd=p,capture_output=True,text=True,timeout=65)
   events=[]
   for line in run.stdout.splitlines():
    try:events.append(json.loads(line))
    except ValueError:pass
   calls=[e for e in events if e.get("type")=="tool_call" and e.get("tool")=="read"]
   finals=[e for e in events if e.get("type")=="final"]
   final=finals[-1] if finals else {}
   sid=final.get("sessionId")
   result.update(exitCode=run.returncode,outcome=final.get("reason",{}).get("kind"),readCalls=len(calls))
   result["toolCallVerified"]=run.returncode==0 and len(calls)>0 and result["outcome"]=="completed" and "S2_PROBE_47_OK" in final.get("text","")
   if sid:
    result["sessionId"]=sid
    projection=H/".dsh/storages/session_projcache/sessions"/(sid+".json")
    if projection.exists():
     selected=json.loads(projection.read_text())["record"]["rows"]["modelSelection"]["val"].get("lastUsed")
     result["selectionVerified"]=selected=={"provider":provider,"model":model}
    receipt=H/".local/state/s2-deepseek/analytics"/hashlib.sha256(sid.encode()).hexdigest()/"1.json"
    if receipt.exists():
     r=json.loads(receipt.read_text()); result["reportedModels"]=r.get("reportedModels",{})
     result["requestedModels"]=r.get("requestedModels",{})
     result["toolFailures"]=r.get("failures")
     result["toolCallVerified"]=result["toolCallVerified"] and r.get("failures")==0 and provider+"/"+model in r.get("requestedModels",{})
   result["toolCallVerified"]=result["toolCallVerified"] and (result.get("selectionVerified") is True or provider+"/"+model in result.get("requestedModels",{}))
   if not result["toolCallVerified"]:
    low=(run.stderr+" "+run.stdout[-2000:]).lower()
    result["errorIndicators"]=[x for x in ("400","401","402","403","404","410","413","429","502","503","timeout","max-tokens","blocked") if x in low]
  except subprocess.TimeoutExpired:result["errorIndicators"]=["timeout"]
 result["seconds"]=round(time.monotonic()-t,2)
 print(json.dumps(result),flush=True)
 return result
def publish(target,results):
 target.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
 fd,tmp=tempfile.mkstemp(prefix=".owner-probes-",dir=target.parent)
 try:
  with os.fdopen(fd,"w") as f:json.dump({"routes":results,"verifiedAt":time.time()},f,indent=2);f.write("\n");f.flush();os.fsync(f.fileno())
  os.replace(tmp,target)
 finally:
  if os.path.exists(tmp):os.unlink(tmp)

def main():
 a=argparse.ArgumentParser();a.add_argument("--only",action="append");group=a.add_mutually_exclusive_group();group.add_argument("--nvidia-only",action="store_true");group.add_argument("--direct-only",action="store_true");group.add_argument("--relay-only",action="store_true");args=a.parse_args()
 root=H/".local/state/s2-deepseek"
 if args.relay_only:
  if args.only:a.error("--relay-only cannot be combined with --only")
  with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:results=list(ex.map(probe,RELAY_ROUTES))
  publish(root/"provider-acceptance/relay-route-probes.json",results)
  # FreeLLM auto is already admitted by the native route policy. Other relay
  # aliases are diagnostics only; do not certify a mixed-purpose combo for coding.
  target=root/"owner-route-probes.json"
  prior=json.loads(target.read_text()).get("routes",[]) if target.exists() else []
  auto=next(r for r in results if (r["provider"],r["model"])==("s2-freellm","auto"))
  publish(target,[r for r in prior if (r["provider"],r["model"])!=("s2-freellm","auto")]+[auto])
  count=sum(bool(r["toolCallVerified"]) for r in results)
  print("Relay text-tool proof",count,"of",len(results),flush=True)
  return 0 if auto["toolCallVerified"] else 1
 if args.direct_only:
  if args.only:a.error("--direct-only cannot be combined with --only")
  # Existing owner-confirmed accounts; renew exact requested text-tool route evidence.
  with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:results=list(ex.map(probe,DIRECT_ROUTES))
  publish(root/"provider-acceptance/direct-route-probes.json",results)
  count=sum(bool(r["toolCallVerified"]) for r in results)
  print("Direct text-tool proof",count,"of",len(results),flush=True)
  return 0 if count else 1
 if args.nvidia_only:
  if args.only:a.error("--nvidia-only cannot be combined with --only")
  # Probe sequentially: distinct keys do not establish distinct quota pools.
  results=[nvidia_proof(probe(route)) for route in NVIDIA_ROUTES]
  publish(root/"provider-acceptance/nvidia-route-probes.json",results)
  count=sum(r["nativeReadVerified"] for r in results)
  print("NVIDIA text-tool proof",count,"of",len(results),flush=True)
  return 0 if count else 1
 routes=[r for r in ROUTES if not args.only or r[1] in args.only]
 if not routes:raise SystemExit("No configured probe routes")
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:results=list(ex.map(probe,routes))
 target=root/"owner-route-probes.json"
 if args.only and target.exists():
  prior=json.loads(target.read_text()).get("routes",[])
  keys={(r["provider"],r["model"]) for r in results}
  results=[r for r in prior if (r["provider"],r["model"]) not in keys]+results
 publish(target,results)
 print("PASS",sum(bool(x["toolCallVerified"]) for x in results),"of",len(results),flush=True)
 return 0 if any(x["toolCallVerified"] for x in results) else 1

if __name__=="__main__":raise SystemExit(main())
