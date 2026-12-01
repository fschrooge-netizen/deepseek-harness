// Private, native WSL DeepSeek execution worker. Never accepts shell or cwd.
import {createServer} from 'node:http';
import {createHash,randomUUID,timingSafeEqual} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync,readdirSync,existsSync,realpathSync} from 'node:fs';
import {homedir,availableParallelism,freemem} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {pathToFileURL} from 'node:url';
import {redactS2Text} from '../packages/core/agent-loop/src/s2-redaction.ts';

const HOME=homedir();
const digest=s=>createHash('sha256').update(s).digest('hex');
const projects={'deepseek-harness':'deepseek-harness','s2-ai-captain':'S2-AI-Captain','ilmun-noor':'ilmun-noor'};
const validSessionId=s=>typeof s==='string'&&/^session-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const validId=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,70}$/.test(s);
const activeStates=new Set(['queued','running','cancelling']);
const strategyNames=new Set(['minimal-read','standard','ptc','confined-write']);
const numberOrNull=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:null;
const modelCounts=x=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).filter(([k,v])=>/^[a-zA-Z0-9._:/-]{1,180}$/.test(k)&&Number.isInteger(v)&&v>=0).slice(0,40)):{};
function strategyView(e){
 if(!strategyNames.has(e.strategy)||!['read-only','workspace-write','danger-full-access'].includes(e.permission))return null;
 const model=e.requestedModel;
 return {strategy:e.strategy,permission:e.permission,complexity:typeof e.complexity==='string'?e.complexity.slice(0,80):null,
  requestedModel:model&&typeof model.provider==='string'&&typeof model.model==='string'?{provider:model.provider.slice(0,100),model:model.model.slice(0,180)}:null,
  reasoningEffort:typeof e.reasoningEffort==='string'?e.reasoningEffort.slice(0,40):null,deadlineSeconds:numberOrNull(e.deadlineSeconds)};
}
function readMetrics(root,sessionId){
 if(typeof sessionId!=='string'||!sessionId||sessionId.length>180)return null;
 try{
  const dir=join(root,digest(sessionId));
  const files=readdirSync(dir).filter(f=>/^[0-9]+[.]json$/.test(f)).sort((a,b)=>Number(b.slice(0,-5))-Number(a.slice(0,-5)));
  if(!files.length)return null;
  const r=JSON.parse(readFileSync(join(dir,files[0]),'utf8'));
  if(r.sessionHash!==digest(sessionId))return null;
  const usage=Object.fromEntries(['withUsage','reportedTotals','reportedTotalTokens','inputTokens','outputTokens','cacheReadTokens','cacheWriteTokens'].map(k=>[k,numberOrNull(r.usage?.[k])]));
  return {turn:numberOrNull(r.turn),outcome:typeof r.outcome==='string'?r.outcome.slice(0,40):null,wallMs:numberOrNull(r.wallMs),calls:numberOrNull(r.calls),
   repeatedCalls:numberOrNull(r.exactRepeatedCalls),failures:numberOrNull(r.failures),messages:numberOrNull(r.messages),requestedModels:modelCounts(r.requestedModels),reportedModels:modelCounts(r.reportedModels),usage,
   steps:numberOrNull(r.counts?.['step/start']),registeredJobs:numberOrNull(r.counts?.['job/registered']),
   compactions:numberOrNull(r.counts?.['compaction/start']),modelSelectionChanges:numberOrNull(r.counts?.['model/selection']),
   retryAttempts:numberOrNull(r.counts?.['llm/retry-started']),
   providerLatencyMs:null,activeExecutionMs:null,
   truncatedTurn:typeof r.truncatedTurn==='boolean'?r.truncatedTurn:null,costZar:null};
 }catch{return null;}
}
const safeText=s=>redactS2Text(String(s??'')).slice(0,8192);
const response=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
function equal(a,b){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
async function body(req){
 let n=0;const chunks=[];
 for await(const c of req){n+=c.length;if(n>1048576)throw Error('BODY_TOO_LARGE');chunks.push(c)}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function defaultLaunch(project,job){
 const folder=join(HOME,'dev',projects[project]);
 if(!existsSync(join(folder,'.git'))||realpathSync(folder)!==folder)throw Error('PROJECT_NOT_READY');
 return spawn(join(HOME,'.local/bin/s2-dsh-job'),[project,...(job?.resumeSessionId?['--resume',job.resumeSessionId,job.resumeStrategy]:[])],{cwd:folder,detached:true,stdio:['pipe','pipe','pipe'],env:process.env});
}
async function defaultReadiness(){
 try{
  if(!existsSync(join(HOME,'dev/deepseek-harness/.s2-linux-headless-ready')))return false;
  const j=JSON.parse(readFileSync(join(HOME,'.config/s2-ai-gateway/clients.json'),'utf8'));
  const key=(j.clients??j)['s2-dsh-runtime'].key;
  const r=await fetch('http://127.0.0.1:8788/v1/quota',{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(3000)});
  if(!r.ok)return false;
  const q=await r.json(),c=q.client;
  const remaining=n=>n===null||(typeof n==='number'&&n>0);
  return q.paid_models_allowed===false&&c&&[c.daily_remaining,c.minute_remaining].every(remaining)
    &&q.coding_routes?.some(route=>{
      const p=q.providers?.[route.provider];
      return route.local_fallback===false&&p?.r0_allowed===true&&p?.configured===true&&p?.circuit_open===false
        &&[p.daily_remaining,p.minute_remaining].every(remaining);
    })===true;
 }catch{return false}
}
export function createWorker({token,stateDir=join(HOME,'.local/state/s2-deepseek/captain-jobs'),launch=defaultLaunch,readiness=defaultReadiness,analyticsDir=join(HOME,'.local/state/s2-deepseek/analytics'),capacityOverride,allowJobs=()=>existsSync(join(HOME,'dev/deepseek-harness/.s2-captain-worker-approved'))}={}){
 if(typeof token!=='string'||token.length<24)throw Error('WORKER_TOKEN_REQUIRED');
 mkdirSync(stateDir,{recursive:true,mode:0o700});
 const active=new Map();
 // Admission uses real host capacity rather than a global one-job restriction.
 // Do not terminate admitted work when CPU/RAM becomes busy.
 const capacity=()=>{if(capacityOverride)return capacityOverride(active.size);let available=freemem();try{const match=/^MemAvailable:\s+(\d+)\s+kB/m.exec(readFileSync('/proc/meminfo','utf8'));if(match)available=Number(match[1])*1024;}catch{}
  return active.size<availableParallelism() && available>=1024**3;
 };
 const busyProject=project=>[...active.values()].some(a=>a.job.project===project);

 const file=id=>join(stateDir,id+'.json');
 const load=id=>existsSync(file(id))?JSON.parse(readFileSync(file(id),'utf8')):null;
 const save=j=>{j.updatedAt=new Date().toISOString();const temp=join(stateDir,'.'+randomUUID()+'.tmp');writeFileSync(temp,JSON.stringify(j,null,2)+String.fromCharCode(10),{mode:0o600});renameSync(temp,file(j.id));};
 for(const f of readdirSync(stateDir).filter(f=>f.endsWith('.json'))){
  const id=f.slice(0,-5);if(!validId(id))continue;
  const j=load(id);if(j&&activeStates.has(j.state)){j.state='interrupted';j.detail='Worker restarted; prior job not replayed.';save(j)}
 }
 const hasChild=id=>readdirSync(stateDir).filter(f=>f.endsWith('.json')&&validId(f.slice(0,-5))).some(f=>{try{return load(f.slice(0,-5))?.resumeFrom===id}catch{return false}});
 const resumable=j=>!activeStates.has(j.state)&&validSessionId(j.sessionId)&&strategyNames.has(j.strategy?.strategy)&&j.strategy?.complexity!=='bounded-review'&&['workspace-write','read-only','danger-full-access'].includes(j.strategy?.permission)&&!hasChild(j.id);
 const view=j=>({id:j.id,project:j.project,resumeFrom:j.resumeFrom??null,resumable:resumable(j),state:j.state,createdAt:j.createdAt,updatedAt:j.updatedAt,sessionId:j.sessionId??null,toolCalls:j.toolCalls??0,toolResults:j.toolResults??0,lastEvent:j.lastEvent??null,reason:j.reason??null,exitCode:j.exitCode??null,detail:j.detail??null,result:j.result??null,
  strategy:j.strategy??null,metrics:j.metrics??null,elapsedMs:numberOrNull(j.elapsedMs),verification:{nativeProcessCompleted:j.state==='completed'&&j.exitCode===0&&j.reason==='completed',projectAcceptance:'not-verified-by-worker'}});
 const history=owner=>readdirSync(stateDir).filter(f=>f.endsWith('.json')&&validId(f.slice(0,-5))).flatMap(f=>{try{const j=load(f.slice(0,-5));return j?.owner===owner?[j]:[]}catch{return []}})
  .sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,50).map(j=>{const {result,...summary}=view(j);return summary});
 function terminate(a){try{process.kill(-a.child.pid,'SIGTERM')}catch{try{a.child.kill('SIGTERM')}catch{}}
  const timer=setTimeout(()=>{if(active.get(a.job.id)===a){try{process.kill(-a.child.pid,'SIGKILL')}catch{}}},10000);timer.unref();}
 function start(job,objective){
  const child=launch(job.project,job);
  const a={job,child,cancelled:false,finished:false,final:null};active.set(job.id,a);
  job.state='running';job.startedAt=new Date().toISOString();save(job);
  const lines=createInterface({input:child.stdout,crlfDelay:Infinity});
  lines.on('line',line=>{
   if(line.length>100000)return;
   try{
    const e=JSON.parse(line);const t=e.type??e.event;
    if(!['s2_strategy','session','tool_call','tool_result','status','text','final'].includes(t))return;
    job.lastEvent=t;
    if(t==='s2_strategy')job.strategy=strategyView(e);
    if(t==='session'&&typeof e.sessionId==='string')job.sessionId=e.sessionId;
    if(t==='tool_call')job.toolCalls++;
    if(t==='tool_result')job.toolResults++;
    if(t==='final'){a.final=e;job.reason=e.reason?.kind??'unknown';job.result=safeText(e.text)}
    save(job);
   }catch{}
  });
  // Do not persist raw stderr, prompts, tool arguments, or tool result bodies.
  child.stderr.resume();
  const finish=(code,err)=>{
   if(a.finished)return;a.finished=true;
   job.exitCode=typeof code==='number'?code:null;
   job.elapsedMs=Math.max(0,Date.now()-Date.parse(job.startedAt));
   job.metrics=readMetrics(analyticsDir,job.sessionId);
   if(a.cancelled){job.state='cancelled';job.detail='Cancellation requested.'}
   else if(code===0&&a.final?.reason?.kind==='completed'&&(!job.resumeSessionId||job.sessionId===job.resumeSessionId)){job.state='completed';job.detail='Native process exit 0 and durable completed turn.'}
   else if(code===124||code===137){job.state='blocked';job.detail='Native execution terminated or killed; completion not verified.'}
   else if(['blocked','max-tokens'].includes(a.final?.reason?.kind)){job.state='blocked';job.detail='Native turn blocked or output limited.'}
   else {job.state='failed';job.detail=err?'Native worker launch failed.':'Native execution did not produce a completed receipt.'}
   save(job);if(active.get(a.job.id)===a)active.delete(a.job.id);
  };
  child.on('error',()=>finish(null,true));
  child.on('close',code=>finish(code,false));
  child.stdin.on('error',()=>{});child.stdin.end(objective+String.fromCharCode(10));
 }
 const server=createServer(async(req,res)=>{
  try{
   if(!equal(String(req.headers.authorization??''),'Bearer '+token))return response(res,401,{error:'Unauthorized'});
   const path=new URL(req.url,'http://localhost').pathname;
   if(req.method==='GET'&&path==='/health'){
    const eligible=await readiness();return response(res,200,{engine:'deepseek-native-wsl',freeOnly:true,ready:eligible&&allowJobs(),eligible,active:active.size>0,activeJobs:active.size,projects:Object.keys(projects)});
   }
   const subject=req.headers['x-s2-subject'];
   if(typeof subject!=='string'||!subject.trim()||subject.length>160)return response(res,403,{error:'Verified subject required'});
   const owner=digest(subject);
   if(req.method==='GET'&&path==='/plugins'){
    try{
      const file=join(HOME,'.local/state/s2-deepseek/external-plugin-evaluation/20261130/catalog.json');
      const raw=readFileSync(file,'utf8');if(raw.length>131072)throw Error('catalog-size');
      const catalog=JSON.parse(raw);if(catalog.schema!==1||!Array.isArray(catalog.rows)||catalog.rows.length>100)throw Error('catalog-format');
      return response(res,200,catalog);
    }catch{return response(res,503,{error:'External evaluation catalog unavailable'});}
   }
   if(req.method==='GET'&&path==='/jobs')return response(res,200,{jobs:history(owner)});
   if(req.method==='POST'&&path==='/jobs'){
    const b=await body(req);const {id,project,objective,resumeFrom}=b??{};
    if(!validId(id)||!Object.hasOwn(projects,project)||typeof objective!=='string'||objective.trim().length<3)return response(res,400,{error:'Invalid job or project'});
    if(Object.keys(b).some(k=>!['id','project','objective','resumeFrom'].includes(k)))return response(res,400,{error:'Unknown job fields'});
    const existingResponse=prior=>{if(prior.owner!==owner||prior.project!==project||prior.objectiveHash!==digest(objective)||(prior.resumeFrom??null)!==(resumeFrom??null))return response(res,409,{error:'Job identity conflict'});return response(res,200,view(prior))};
    const prior=load(id);
    if(prior)return existingResponse(prior);
    let previous=null;
    if(resumeFrom!==undefined){
     if(!validId(resumeFrom))return response(res,400,{error:'Invalid resume job ID'});
     previous=load(resumeFrom);
     if(!previous||previous.owner!==owner)return response(res,404,{error:'Unknown previous job'});
     if(previous.project!==project||!resumable(previous))return response(res,409,{error:'Previous job cannot be resumed'});
    }
    if(!allowJobs())return response(res,503,{error:'Release acceptance gate closed'});
    if(busyProject(project)||!capacity())return response(res,409,{error:'Workspace busy or current host capacity unavailable; retry when resources are available'});
    if(!await readiness())return response(res,503,{error:'Verified free quota unavailable'});
    // Recheck after awaiting readiness to avoid concurrent admission.
    const admitted=load(id);
    if(admitted)return existingResponse(admitted);
    if(busyProject(project)||!capacity()||(previous&&!resumable(previous)))return response(res,409,{error:'Concurrent job admission; check job status'});
    const job={id,owner,project,objectiveHash:digest(objective),state:'queued',...(previous?{resumeFrom:previous.id,resumeSessionId:previous.sessionId,resumeStrategy:previous.strategy.permission==='read-only'?'minimal-read':previous.strategy.strategy}:{}),createdAt:new Date().toISOString(),toolCalls:0,toolResults:0};save(job);
    try{start(job,objective)}catch{job.state='failed';job.detail='Native launch rejected';save(job);return response(res,503,view(job))}
    return response(res,202,view(job));
   }
   const m=path.match(/^[/]jobs[/]([a-z0-9][a-z0-9-]{0,70})([/]cancel)?$/);
   if(m){const job=load(m[1]);if(!job||job.owner!==owner)return response(res,404,{error:'Unknown job'});
    if(req.method==='GET'&&!m[2])return response(res,200,view(job));
    if(req.method==='POST'&&m[2]){const running=active.get(job.id);if(running){running.cancelled=true;running.job.state='cancelling';save(running.job);terminate(running);return response(res,202,view(running.job))}return response(res,200,view(job));}
   }
   response(res,404,{error:'Unknown route'});
  }catch(e){response(res,e.message==='BODY_TOO_LARGE'?413:400,{error:'Request rejected'})}
 });
 return {server,stop(){for(const running of active.values()){running.cancelled=true;terminate(running)}server.close();}};
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
 const key=readFileSync(join(HOME,'.config/s2/captain/dsh-bridge.key'),'utf8').trim();
 const worker=createWorker({token:key});
 worker.server.listen(18791,'127.0.0.1',()=>console.log('S2 native private worker listening on loopback 18791'));
 for(const sig of ['SIGTERM','SIGINT'])process.on(sig,()=>worker.stop());
}
