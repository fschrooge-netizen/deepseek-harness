#!/usr/bin/env python3
"""Isolated synthetic lead and failed summary with actual NVIDIA summary recovery."""
import collections,hashlib,http.server,json,os,pathlib,subprocess,tempfile,threading,time,yaml
H=pathlib.Path.home(); target='s2-nvidia'; model='nvidia/nemotron-3.5-super-vl-120b-a12b'; actual='private/nvidia/nemotron-3.5-super-120b-a12b'; calls=collections.Counter(); sizes=[]; lead_steps=0; N=2; marker='S2_CONTEXT_FINAL_482_OK'; started=time.monotonic()
class Fixture(http.server.BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_POST(self):
  k=self.path.split('/')[1];calls[k]+=1; req=json.loads(self.rfile.read(int(self.headers.get('Content-Length','0')))); sizes.append({'provider':k,'messageChars':len(json.dumps(req.get('messages',[])))})
  global lead_steps
  if 'acting as a compaction engine' in json.dumps(req.get('messages',[])[-1:]):
   calls['summary-failure']+=1
   data=json.dumps({'error':{'message':'Isolated summary provider rate limit','type':'rate_limit_error'}}).encode();self.send_response(429);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  if k=='s2-r0-gateway' and not req.get('tools'):
   base={'id':'chatcmpl-title','object':'chat.completion.chunk','created':int(time.time()),'model':'s2-free-lead'}
   chunks=[{**base,'choices':[{'index':0,'delta':{'role':'assistant','content':'Context recovery test'},'finish_reason':None}]},{**base,'choices':[{'index':0,'delta':{},'finish_reason':'stop'}]}]
   data=(''.join('data: '+json.dumps(x)+'\n\n' for x in chunks)+'data: [DONE]\n\n').encode();self.send_response(200);self.send_header('Content-Type','text/event-stream');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  if k=='s2-r0-gateway' and lead_steps<N+1:
   lead_steps+=1; n=lead_steps; path=f'bulk-{n}.txt' if n<=N else 'fixture.txt'; base={'id':'chatcmpl-fixture-'+str(n),'object':'chat.completion.chunk','created':int(time.time()),'model':'s2-free-lead'}
   chunks=[{**base,'choices':[{'index':0,'delta':{'role':'assistant','tool_calls':[{'index':0,'id':'call-fixture-'+str(n),'type':'function','function':{'name':'read','arguments':json.dumps({'file_path':path})}}]},'finish_reason':None}]},{**base,'choices':[{'index':0,'delta':{},'finish_reason':'tool_calls'}]},{**base,'choices':[],'usage':{'prompt_tokens':max(1000,(n-1)*11000+6000),'completion_tokens':20,'total_tokens':max(1000,(n-1)*11000+6000)+20}}]
   data=(''.join('data: '+json.dumps(x)+'\n\n' for x in chunks)+'data: [DONE]\n\n').encode();self.send_response(200);self.send_header('Content-Type','text/event-stream');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  status=503 if k=='s2-r0-gateway' else 429
  d={'detail':{'message':'No configured AI provider is currently available.','attempts':['openrouter: circuit open'],'upstream_failures':[]}} if status==503 else {'error':{'message':'Isolated fixture account rate limit','type':'rate_limit_error'}}
  data=json.dumps(d).encode();self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Fixture);threading.Thread(target=server.serve_forever,daemon=True).start()
result={'pass':False,'target':target,'model':model,'syntheticLeadUsage':True}
try:
 with tempfile.TemporaryDirectory(prefix='s2-live-summary-') as tmp:
  p=pathlib.Path(tmp)
  for n in range(1,N+1): (p/f'bulk-{n}.txt').write_text('BEGIN-BULK-'+str(n)+'\n'+''.join(f'{i:04d} '+('fixture evidence '*5)+'\n' for i in range(480))+'END-BULK-'+str(n)+'\n')
  (p/'fixture.txt').write_text(marker+'\n')
  rows=yaml.safe_load((H/'.dsh/profiles/headless/cordis.patch.yml').read_text());cfg=next(r['config']['providers'] for r in rows if r['id']=='llm-pi-ai')
  providers={}
  for k in ('s2-r0-gateway','s2-nvidia','s2-nvidia-2','s2-experiential','s2-abliteration','s2-freellm','s2-9router','s2-9router-harness'):
   v=cfg[k]
   if k==target:providers[k]={**v,'models':[m for m in v['models'] if m['id']==model]};continue
   providers[k]={**v,'baseURL':f'http://127.0.0.1:{server.server_port}/{k}/v1','apiKeyEnv':'S2_ACCEPTANCE_FIXTURE_KEY','models':[{**m,'contextWindow':65536} for m in v['models']],'retryPolicy':{'mode':'normal','maxRetries':0}}
  patch=p/'fixture.json';patch.write_text(json.dumps([{'id':'llm-pi-ai','config':{'providers':providers}},{'id':'agent-default-model','config':{'provider':'s2-r0-gateway','model':'s2-free-lead'}},{'id':'agent-loop','config':{'s2ProjectPolicy':True,'s2RoutingPolicy':True,'s2ProgressRecovery':True,'maxOutputContinuations':0}},{'id':'compaction-basic','config':{'s2AdaptiveBudget':True,'headroomTokens':1024,'maxTokens':4096,'thresholdRatio':0.55,'retainTokens':1000}},{'id':'tool-result-pruner','config':{'thresholdChars':1000000,'headChars':4096,'tailChars':1024}}]))
  try:
   run=subprocess.run([str(H/'.local/bin/s2-dsh'),'--profile','headless','--patch',str(patch),'--permission-mode','workspace-write','--approval-policy','never','--json','Read bulk-1.txt and bulk-2.txt, then fixture.txt, each exactly once with native read. After all reads, return the exact marker from fixture.txt. Do not repeat completed reads or run shell commands.'],cwd=p,env={**os.environ,'S2_ACCEPTANCE_FIXTURE_KEY':'isolated-fixture'},capture_output=True,text=True,timeout=110)
  except subprocess.TimeoutExpired:result['errorIndicators']=['timeout'];raise RuntimeError('bounded fixture timed out')
  es=[]
  for line in run.stdout.splitlines():
   try:es.append(json.loads(line))
   except ValueError:pass
  f=next((e for e in reversed(es) if e.get('type')=='final'),{});sid=f.get('sessionId');result.update(sessionId=sid,exitCode=run.returncode,outcome=f.get('reason',{}).get('kind'),finalMarkerCorrect=marker in f.get('text',''))
  if sid:
   journal=next((H/'.dsh/sessions').glob('*/'+sid+'/session.v4.jsonl.zstd'));js=[json.loads(l) for l in subprocess.check_output(['zstd','-dc',str(journal)],text=True).splitlines()];toolcalls=[e for e in js if e['type']=='tool/call'];prunes=[e for e in js if e['type']=='compaction/prune'];summaries=[e for e in js if e['type']=='compaction/summary'];reads=[e for e in toolcalls if e['data']['name']=='read'];originals=[e for e in js if e['type']=='tool/result' and not e['data']['message'].get('isError') and (e.get('surfaceOp')=='append' or (isinstance(e.get('surfaceOp'),dict) and e['surfaceOp'].get('op')=='append'))];result.update(readCalls=len(reads),totalCalls=len(toolcalls),prunes=len(prunes),summaries=len(summaries),summaryRoutes=[{'provider':e['data']['provider'],'model':e['data']['model'],'usage':e['data'].get('usage'),'shadowedTokenCount':e['data'].get('shadowedTokenCount')} for e in summaries],originalBulkResults=sum(any('BEGIN-BULK-'+str(i) in json.dumps(e['data']['message']) and 'END-BULK-'+str(i) in json.dumps(e['data']['message']) for e in originals) for i in range(1,N+1)))
   r=H/'.local/state/s2-deepseek/analytics'/hashlib.sha256(sid.encode()).hexdigest()/'1.json';a=json.loads(r.read_text()) if r.exists() else {};result.update(requestedModels=a.get('requestedModels',{}),reportedModels=a.get('reportedModels',{}),toolFailures=a.get('failures'))
   result['pass']=run.returncode==0 and result['outcome']=='completed' and result['finalMarkerCorrect'] and len(toolcalls)==len(reads)==N+1 and sorted(json.loads(e['data']['arguments'])['file_path'] for e in reads)==sorted([f'bulk-{i}.txt' for i in range(1,N+1)]+['fixture.txt']) and result['originalBulkResults']==N and calls['summary-failure']>0 and any(e['data']['provider']==target and e['data']['model']==model and e['data'].get('llmStreamCall') is True and e['data'].get('usage',{}).get('outputTokens',0)>0 for e in summaries) and result['requestedModels'].get(target+'/'+model,0)>0 and result['reportedModels'].get(actual,0)>0 and result['toolFailures']==0
  if not result['pass']:
   low=(run.stderr+' '+run.stdout[-2000:]).lower();result['errorIndicators']=[x for x in ('400','401','413','429','503','timeout','compaction','invalid','unavailable','blocked') if x in low]
except Exception as e:result['exceptionType']=type(e).__name__
finally:
 server.shutdown();server.server_close();result.update(syntheticRequests=dict(calls),syntheticRequestSizes=sizes,seconds=round(time.monotonic()-started,2));out=H/'.local/state/s2-deepseek/provider-acceptance/live-summary-failover.json';out.write_text(json.dumps(result,indent=2)+'\n');out.chmod(0o600);print(json.dumps(result),flush=True)
raise SystemExit(0 if result['pass'] else 1)
