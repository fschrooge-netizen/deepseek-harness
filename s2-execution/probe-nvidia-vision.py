#!/usr/bin/env python3
"""Bounded native visual capability test, using only synthetic local images."""
import collections,hashlib,json,os,pathlib,runpy,secrets,subprocess,tempfile,time,yaml
H=pathlib.Path.home();m=runpy.run_path(str(pathlib.Path(__file__).with_name('probe-owner-routes.py')));model=m['NVIDIA_MODEL'];alias=m['NVIDIA_ALIAS'];results=[]
def journal_proof(r):
 j=next((H/'.dsh/sessions').glob('*/'+r['sessionId']+'/session.v4.jsonl.zstd'))
 es=[json.loads(l) for l in subprocess.check_output(['zstd','-dc',str(j)],text=True).splitlines()]
 calls=[e for e in es if e['type']=='tool/call']; results=[e for e in es if e['type']=='tool/result']; sources=[e['data']['message']['source'] for e in es if e['type']=='assistant/message']; requested=collections.Counter(x['provider']+'/'+x['model'] for x in sources); reported=collections.Counter(x.get('replayState',{}).get('response',{}).get('responseModel','unreported') for x in sources)
 correct_path=len(calls)==1 and calls[0]['data']['name']=='read_image' and pathlib.Path(json.loads(calls[0]['data']['arguments'])['file_path']).name=='screen.png'
 image_ok=len(results)==1 and results[0]['data']['message'].get('isError') is False and any(b['type']=='image' for b in results[0]['data']['message']['content'])
 complete=es[-1]['type']=='turn/end' and es[-1]['data']['reason']['kind']=='completed'
 r.update(journalVerified=bool(correct_path and image_ok and complete),requestedModels=dict(requested),reportedModels=dict(reported),toolFailures=sum(e['data']['message'].get('isError') is not False for e in results),proofSource='native-session-journal')
 r['visionVerified']=bool(r.get('identifierCorrect') and r.get('exitCode')==0 and r.get('outcome')=='completed' and r['journalVerified'] and len(sources)==2 and set(requested)=={r['provider']+'/'+model} and set(reported)=={alias} and r['toolFailures']==0)
 return r

if __name__=='__main__':
 for provider in ('s2-nvidia','s2-nvidia-2'):
  t=time.monotonic();r={'provider':provider,'model':model,'verifiedAt':time.time(),'visionVerified':False};results.append(r)
  with tempfile.TemporaryDirectory(prefix='s2-vision-probe-') as tmp:
   p=pathlib.Path(tmp);token='V'+secrets.token_hex(4).upper();font='/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'
   subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=c=white:s=800x450','-vf',f'drawbox=x=60:y=50:w=680:h=100:color=0x173B65:t=fill,drawtext=fontfile={font}:text=VISUAL CHECK:fontcolor=white:fontsize=40:x=85:y=82,drawtext=fontfile={font}:text={token}:fontcolor=black:fontsize=70:x=90:y=235','-frames:v','1','-threads','1',str(p/'screen.png')],check=True,capture_output=True,timeout=15)
   cfg=next(x['config']['providers'] for x in yaml.safe_load((H/'.dsh/profiles/headless/cordis.patch.yml').read_text()) if x['id']=='llm-pi-ai');route=cfg[provider];route={**route,'models':[{**x,'input':['text','image']} for x in route['models'] if x['id']==model]};assert len(route['models'])==1
   patch=p/'fixture.json';patch.write_text(json.dumps([{'id':'llm-pi-ai','config':{'providers':{provider:route}}},{'id':'agent-default-model','config':{'provider':provider,'model':model}},{'id':'agent-loop','config':{'s2RoutingPolicy':False,'s2ProjectPolicy':True,'maxOutputContinuations':0}}]));patch.chmod(0o600)
   try:
    run=subprocess.run([str(H/'.local/bin/s2-dsh'),'--profile','headless','--patch',str(patch),'--permission-mode','workspace-write','--approval-policy','never','--json','Use the native read_image tool exactly once to inspect screen.png. Return only the alphanumeric identifier shown in large black letters below the blue header. Do not use other tools, OCR programs, shell commands or read the image as text.'],cwd=p,capture_output=True,text=True,timeout=65)
    es=[]
    for l in run.stdout.splitlines():
     try:es.append(json.loads(l))
     except ValueError:pass
    final=next((e for e in reversed(es) if e.get('type')=='final'),{});sid=final.get('sessionId');r.update(sessionId=sid,exitCode=run.returncode,outcome=final.get('reason',{}).get('kind'),identifierCorrect=final.get('text','').strip().strip('`')==token)
    if sid:
     j=next((H/'.dsh/sessions').glob('*/'+sid+'/session.v4.jsonl.zstd'));js=[json.loads(l) for l in subprocess.check_output(['zstd','-dc',str(j)],text=True).splitlines()];calls=[e for e in js if e['type']=='tool/call'];images=[e for e in js if e['type']=='tool/result' and not e['data']['message'].get('isError') and any(b['type']=='image' for b in e['data']['message']['content'])];a=H/'.local/state/s2-deepseek/analytics'/hashlib.sha256(sid.encode()).hexdigest()/'1.json';a=json.loads(a.read_text()) if a.exists() else {};r.update(totalCalls=len(calls),imageCalls=sum(e['data']['name']=='read_image' for e in calls),imageResults=len(images),reportedModels=a.get('reportedModels',{}),requestedModels=a.get('requestedModels',{}),toolFailures=a.get('failures'));r['visionVerified']=run.returncode==0 and r['outcome']=='completed' and r['identifierCorrect'] and r['imageCalls']==r['totalCalls']==r['imageResults']==1 and r['toolFailures']==0 and r['requestedModels'].get(provider+'/'+model,0)>0 and set(r['reportedModels'])=={alias}
    if sid: journal_proof(r)
    if not r['visionVerified']:
     low=(run.stderr+' '+run.stdout[-4000:]).lower();r['errorIndicators']=[x for x in ('400','401','403','413','429','503','image','unsupported','invalid','timeout','max-tokens') if x in low]
   except subprocess.TimeoutExpired:r['errorIndicators']=['timeout']
   except Exception as e:r['exceptionType']=type(e).__name__
  r['seconds']=round(time.monotonic()-t,2);print(json.dumps(r),flush=True)
 m['publish'](H/'.local/state/s2-deepseek/provider-acceptance/nvidia-vision-probes.json',results)
 raise SystemExit(0 if any(r['visionVerified'] for r in results) else 1)
