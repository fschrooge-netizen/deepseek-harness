#!/usr/bin/env python3
"""Controlled account-failure chain with one real owner-authorized direct route."""
import argparse,collections,hashlib,http.server,json,os,pathlib,subprocess,tempfile,threading,time
H=pathlib.Path.home()
a=argparse.ArgumentParser();a.add_argument("--target",choices=("s2-experiential","s2-abliteration"),required=True);args=a.parse_args()
models={"s2-r0-gateway":"s2-free-lead","s2-nvidia":"nvidia/nemotron-3.5-super-vl-120b-a12b","s2-experiential":"deepseek-v4.1-flash","s2-abliteration":"abliterated-model-large-flash"}
chain=list(models)[:list(models).index(args.target)];calls=collections.Counter()
class Fail(http.server.BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_POST(self):
  provider=self.path.split("/")[1];calls[provider]+=1;self.rfile.read(int(self.headers.get("Content-Length","0")))
  status=503 if provider=="s2-r0-gateway" else 429
  body={"detail":{"message":"No configured AI provider is currently available.","attempts":["openrouter: circuit open"],"upstream_failures":[]}} if status==503 else {"error":{"message":"Isolated fixture rate limit","type":"rate_limit_error"}}
  out=json.dumps(body).encode();self.send_response(status);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(out)));self.end_headers();self.wfile.write(out)
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),Fail);threading.Thread(target=server.serve_forever,daemon=True).start();started=time.monotonic()
try:
 with tempfile.TemporaryDirectory(prefix="s2-direct-failover-") as tmp:
  p=pathlib.Path(tmp);(p/"fixture.txt").write_text("S2_DIRECT_FAILOVER_OK\n")
  providers={k:{"displayName":"Isolated "+k,"api":"openai-completions","baseURL":f"http://127.0.0.1:{server.server_port}/{k}/v1","apiKeyEnv":"S2_ACCEPTANCE_FIXTURE_KEY","models":[{"id":models[k],"contextWindow":131072,"maxTokens":4096}],"retryPolicy":{"mode":"normal","maxRetries":0}} for k in chain}
  target=args.target
  # Use the actual configured endpoint and model metadata, not a guessed host.
  import yaml
  rows=yaml.safe_load((H/".dsh/profiles/headless/cordis.patch.yml").read_text());configured=next(r["config"]["providers"] for r in rows if r["id"]=="llm-pi-ai")[target]
  providers[target]={**configured,"models":[m for m in configured["models"] if m["id"]==models[target]]};assert len(providers[target]["models"])==1
  patch=p/"fixture.json";patch.write_text(json.dumps([{"id":"llm-pi-ai","config":{"providers":providers}},{"id":"agent-default-model","config":{"provider":"s2-r0-gateway","model":"s2-free-lead"}},{"id":"agent-loop","config":{"s2ProjectPolicy":True,"s2RoutingPolicy":True,"s2ProgressRecovery":True,"maxOutputContinuations":1}}]))
  run=subprocess.run([str(H/".local/bin/s2-dsh"),"--profile","headless","--patch",str(patch),"--permission-mode","workspace-write","--approval-policy","never","--json","Read fixture.txt using the native read tool and return its exact text. Do not write or run shell commands."],cwd=p,env={**os.environ,"S2_ACCEPTANCE_FIXTURE_KEY":"isolated-fixture"},capture_output=True,text=True,timeout=90)
  events=[]
  for line in run.stdout.splitlines():
   try:events.append(json.loads(line))
   except ValueError:pass
  final=next((e for e in reversed(events) if e.get("type")=="final"),{});sid=final.get("sessionId");receipt={};selected={}
  if sid:
   f=H/".local/state/s2-deepseek/analytics"/hashlib.sha256(sid.encode()).hexdigest()/"1.json"
   if f.exists():receipt=json.loads(f.read_text())
   f=H/".dsh/storages/session_projcache/sessions"/(sid+".json")
   if f.exists():selected=json.loads(f.read_text())["record"]["rows"]["modelSelection"]["val"].get("lastUsed") or {}
  reads=sum(e.get("type")=="tool_call" and e.get("tool")=="read" for e in events)
  ok=set(calls)==set(chain) and all(calls.values()) and run.returncode==0 and final.get("reason",{}).get("kind")=="completed" and reads==1 and "S2_DIRECT_FAILOVER_OK" in final.get("text","") and selected=={"provider":target,"model":models[target]} and receipt.get("failures")==0 and receipt.get("requestedModels",{}).get(target+"/"+models[target],0)>0
  result={"pass":bool(ok),"target":target,"syntheticFailures":dict(calls),"sessionId":sid,"exitCode":run.returncode,"outcome":final.get("reason",{}).get("kind"),"selected":selected,"readCalls":reads,"reportedModels":receipt.get("reportedModels",{}),"requestedModels":receipt.get("requestedModels",{}),"seconds":round(time.monotonic()-started,2)}
  if not ok:
   low=(run.stderr+" "+run.stdout[-3000:]).lower();result["errorIndicators"]=[x for x in ("400","401","429","503","timeout","invalid","not registered","config","unavailable") if x in low]
  out=H/".local/state/s2-deepseek/provider-acceptance"/("live-failover-"+target+".json");out.write_text(json.dumps(result,indent=2)+"\n");out.chmod(0o600);print(json.dumps(result),flush=True);raise SystemExit(0 if ok else 1)
finally:server.shutdown();server.server_close()
