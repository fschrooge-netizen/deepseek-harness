#!/usr/bin/env python3
"""Live native fallback acceptance: synthetic OpenRouter circuit refusal, real NVIDIA developer endpoint."""
import hashlib,http.server,json,os,pathlib,subprocess,tempfile,threading,time
H=pathlib.Path.home()
calls=[]
class Fail(http.server.BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_POST(self):
  calls.append(self.path)
  self.rfile.read(int(self.headers.get("Content-Length","0")))
  out=b'{"detail":{"message":"No configured AI provider is currently available.","attempts":["openrouter: circuit open"],"upstream_failures":[]}}'
  self.send_response(503);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(out)));self.end_headers();self.wfile.write(out)
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),Fail)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
 with tempfile.TemporaryDirectory(prefix="s2-live-failover-") as tmp:
  p=pathlib.Path(tmp)
  (p/"fixture.txt").write_text("S2_LIVE_FAILOVER_OK\n")
  patch=p/"fixture.yml"
  patch.write_text(f"""- id: llm-pi-ai
  config:
    providers:
      s2-r0-gateway:
        displayName: Isolated gateway failure fixture
        api: openai-completions
        baseURL: http://127.0.0.1:{server.server_port}/v1
        apiKeyEnv: S2_ACCEPTANCE_FIXTURE_KEY
        models:
        - id: s2-free-lead
          contextWindow: 131072
          maxTokens: 8192
        - id: s2-free-fallback
          contextWindow: 131072
          maxTokens: 8192
        retryPolicy:
          mode: normal
          maxRetries: 0
      s2-nvidia:
        displayName: NVIDIA API 1
        api: openai-completions
        baseURL: https://integrate.api.nvidia.com/v1
        apiKeyEnv: S2_NVIDIA_PRIMARY_API_KEY
        models:
        - id: nvidia/nemotron-3.5-super-vl-120b-a12b
          contextWindow: 131072
          maxTokens: 16384
          input: [text]
- id: agent-default-model
  config:
    provider: s2-r0-gateway
    model: s2-free-lead
- id: agent-loop
  config:
    s2ProjectPolicy: true
    s2RoutingPolicy: true
    maxOutputContinuations: 1
""")
  run=subprocess.run([str(H/".local/bin/s2-dsh"),"--profile","headless","--patch",str(patch),"--permission-mode","workspace-write","--approval-policy","never","--json","Read fixture.txt using the native read tool and return its exact text. Do not write or run shell commands."],cwd=p,env={**os.environ,"S2_ACCEPTANCE_FIXTURE_KEY":"isolated-fixture"},capture_output=True,text=True,timeout=90)
  events=[]
  for line in run.stdout.splitlines():
   try:events.append(json.loads(line))
   except ValueError:pass
  final=next((e for e in reversed(events) if e.get("type")=="final"),{})
  sid=final.get("sessionId")
  receipt={}
  if sid:
   f=H/".local/state/s2-deepseek/analytics"/hashlib.sha256(sid.encode()).hexdigest()/"1.json"
   if f.exists():receipt=json.loads(f.read_text())
  selected={}
  if sid:
   f=H/".dsh/storages/session_projcache/sessions"/(sid+".json")
   if f.exists():selected=json.loads(f.read_text())["record"]["rows"]["modelSelection"]["val"].get("lastUsed") or {}
  read_calls=sum(e.get("type")=="tool_call" and e.get("tool")=="read" for e in events)
  ok=bool(calls) and run.returncode==0 and final.get("reason",{}).get("kind")=="completed" and read_calls>0 and "S2_LIVE_FAILOVER_OK" in final.get("text","") and selected.get("provider")=="s2-nvidia" and selected.get("model")=="nvidia/nemotron-3.5-super-vl-120b-a12b" and receipt.get("failures")==0 and receipt.get("reportedModels",{}).get("private/nvidia/nemotron-3.5-super-120b-a12b",0)>0 and receipt.get("requestedModels",{}).get("s2-nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b",0)>0
  result={"pass":ok,"syntheticLeadRequests":len(calls),"sessionId":sid,"exitCode":run.returncode,"outcome":final.get("reason",{}).get("kind"),"selected":selected,"readCalls":read_calls,"reportedModels":receipt.get("reportedModels",{}),"requestedModels":receipt.get("requestedModels",{})}
  if not ok:
   low=(run.stderr+" "+run.stdout[-3000:]).lower()
   result["errorIndicators"]=[x for x in ("503","timeout","invalid","unknown","max-tokens","blocked","401","credential","missing","model not found","invalid model selection","not registered","unavailable","config","api key") if x in low]
   reason=final.get("reason",{})
   result["reasonKeys"]=list(reason)
   result["reasonCode"]=reason.get("code") if isinstance(reason.get("code"),str) else None
  print(json.dumps(result),flush=True)
  f=H/".local/state/s2-deepseek/live-nvidia-failover.json"
  f.write_text(json.dumps(result,indent=2)+"\n");f.chmod(0o600)
  raise SystemExit(0 if ok else 1)
finally:server.shutdown();server.server_close()
