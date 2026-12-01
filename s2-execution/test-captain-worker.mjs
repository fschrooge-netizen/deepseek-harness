import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {createWorker} from './captain-worker.mjs';
test('private worker authenticates, scopes projects/owners, records real terminal evidence and idempotency',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'s2-worker-')),token='fixture-token-0123456789abcdef';
 let launches=0;
 const worker=createWorker({token,stateDir:dir,readiness:async()=>true,allowJobs:()=>true,launch:()=>{
  launches++;
  return spawn(process.execPath,['-e','process.stdin.resume();process.stdin.on("end",()=>{console.log(JSON.stringify({type:"session",sessionId:"fixture-session"}));console.log(JSON.stringify({type:"tool_call",tool:"read"}));console.log(JSON.stringify({type:"tool_result"}));console.log(JSON.stringify({type:"final",reason:{kind:"completed"},text:"fixture done"}))})'],{detached:true,stdio:['pipe','pipe','pipe']})
 }});
 await new Promise(r=>worker.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+worker.server.address().port;
 const call=(path,method='GET',payload,subject='owner-a',auth=token)=>fetch(base+path,{method,headers:{Authorization:'Bearer '+auth,'X-S2-Subject':subject,'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})});
 try{
  assert.equal((await call('/health','GET',undefined,'owner-a','wrong')).status,401);
  assert.equal((await call('/jobs','POST',{id:'fixture-1',project:'../outside',objective:'read file'})).status,400);
  const task={id:'fixture-1',project:'deepseek-harness',objective:'read a harmless fixture'};
  assert.equal((await call('/jobs','POST',task)).status,202);
  assert.equal((await call('/jobs','POST',task)).status,200);
  assert.equal((await call('/jobs/fixture-1','GET',undefined,'owner-b')).status,404);
  assert.equal((await call('/jobs','POST',{...task,objective:'different'})).status,409);
  let j;for(let i=0;i<40;i++){j=await (await call('/jobs/fixture-1')).json();if(j.state==='completed')break;await new Promise(r=>setTimeout(r,50))}
  assert.equal(j.state,'completed');assert.equal(j.exitCode,0);assert.equal(j.toolCalls,1);assert.equal(j.sessionId,'fixture-session');assert.equal(launches,1);
 }finally{worker.stop();await new Promise(r=>worker.server.close(r));rmSync(dir,{recursive:true,force:true})}
});

test('strategy, owner-scoped history and real receipt metadata survive reconnect',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'s2-worker-history-')), token='fixture-token-0123456789abcdef';
 const hash=createHash('sha256').update('fixture-history').digest('hex'),analytics=join(dir,'analytics');mkdirSync(join(analytics,hash),{recursive:true});writeFileSync(join(analytics,hash,'1.json'),JSON.stringify({sessionHash:hash,turn:1,outcome:'completed',wallMs:125,calls:1,exactRepeatedCalls:0,failures:0,requestedModels:{'fixture/lead':1},reportedModels:{'fixture/actual':1},counts:{'step/start':2,'job/registered':1,'compaction/start':1,'model/selection':1,'llm/retry-started':2},usage:{inputTokens:10,outputTokens:5},costZar:999,rawPrompt:'must not appear'}));
 const worker=createWorker({token,stateDir:dir,analyticsDir:analytics,readiness:async()=>true,allowJobs:()=>true,launch:()=>spawn(process.execPath,['-e','process.stdin.resume();process.stdin.on("end",()=>{console.log(JSON.stringify({type:"s2_strategy",strategy:"standard",permission:"danger-full-access",complexity:"general-development",deadlineSeconds:900}));console.log(JSON.stringify({type:"session",sessionId:"fixture-history"}));console.log(JSON.stringify({type:"final",reason:{kind:"completed"},text:"private fixture"}))})'],{detached:true,stdio:['pipe','pipe','pipe']})});
 await new Promise(r=>worker.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+worker.server.address().port;
 const call=(path,method='GET',payload,subject='owner-a')=>fetch(base+path,{method,headers:{Authorization:'Bearer '+token,'X-S2-Subject':subject,'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})});
 try{
  assert.equal((await call('/jobs','POST',{id:'history-1',project:'s2-ai-captain',objective:'Read a fixture'})).status,202);
  let row;for(let i=0;i<60;i++){row=await(await call('/jobs/history-1')).json();if(row.state==='completed')break;await new Promise(r=>setTimeout(r,50));}
  assert.equal(row.state,'completed');assert.equal(row.strategy.strategy,'standard');assert.equal(row.strategy.permission,'danger-full-access');assert.equal(row.verification.nativeProcessCompleted,true);assert.equal(row.verification.projectAcceptance,'not-verified-by-worker');assert.equal(row.metrics.wallMs,125);assert.equal(row.metrics.usage.inputTokens,10);assert.equal(row.metrics.costZar,null);assert.equal(row.metrics.steps,2);assert.equal(row.metrics.registeredJobs,1);assert.equal(row.metrics.compactions,1);assert.equal(row.metrics.modelSelectionChanges,1);assert.equal(row.metrics.retryAttempts,2);assert.equal(row.metrics.providerLatencyMs,null);assert.deepEqual(row.metrics.reportedModels,{'fixture/actual':1});assert.equal(Object.hasOwn(row.metrics,'rawPrompt'),false);
  const own=await(await call('/jobs')).json();assert.equal(own.jobs.length,1);assert.equal(own.jobs[0].id,'history-1');assert.equal(Object.hasOwn(own.jobs[0],'result'),false);
  const other=await(await call('/jobs','GET',undefined,'owner-b')).json();assert.deepEqual(other.jobs,[]);
 }finally{worker.stop();await new Promise(r=>worker.server.close(r));rmSync(dir,{recursive:true,force:true});}
});

test('cancellation and release hold do not manufacture a completed receipt',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'s2-worker-cancel-')), token='fixture-token-0123456789abcdef';
 let enabled=false, launches=0;
 const worker=createWorker({token,stateDir:dir,readiness:async()=>true,allowJobs:()=>enabled,launch:()=>{launches++;return spawn(process.execPath,['-e','process.stdin.resume();setInterval(()=>{},1000)'],{detached:true,stdio:['pipe','pipe','pipe']});}});
 await new Promise(r=>worker.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+worker.server.address().port;
 const call=(path,method='GET',payload)=>fetch(base+path,{method,headers:{Authorization:'Bearer '+token,'X-S2-Subject':'owner-a','Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})});
 try{
  const task={id:'cancel-1',project:'deepseek-harness',objective:'Fixture only'};
  assert.equal((await call('/jobs','POST',task)).status,503);assert.equal(launches,0);
  enabled=true;assert.equal((await call('/jobs','POST',task)).status,202);
  assert.equal((await call('/jobs/cancel-1/cancel','POST')).status,202);
  let row;for(let i=0;i<60;i++){row=await(await call('/jobs/cancel-1')).json();if(row.state==='cancelled')break;await new Promise(r=>setTimeout(r,50));}
  assert.equal(row.state,'cancelled');assert.equal(row.verification.nativeProcessCompleted,false);assert.equal(launches,1);
 }finally{worker.stop();await new Promise(r=>worker.server.close(r));rmSync(dir,{recursive:true,force:true});}
});

test('resume uses the owner-bound native session without widening authority or branching',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'s2-worker-resume-')),token='fixture-token-0123456789abcdef',sid='session-11111111-2222-3333-4444-555555555555';
 const launches=[];
 const worker=createWorker({token,stateDir:dir,readiness:async()=>true,allowJobs:()=>true,launch:(project,job)=>{
  launches.push({project,resumeSessionId:job.resumeSessionId,resumeStrategy:job.resumeStrategy});
  const events=[{type:'s2_strategy',strategy:'minimal-read',permission:'read-only',complexity:'bounded-inspection'},{type:'session',sessionId:sid},{type:'final',reason:{kind:'completed'},text:'fixture'}];
  return spawn(process.execPath,['-e','process.stdin.resume();process.stdin.on("end",()=>{for(const e of '+JSON.stringify(events)+')console.log(JSON.stringify(e))})'],{detached:true,stdio:['pipe','pipe','pipe']});
 }});
 await new Promise(r=>worker.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+worker.server.address().port;
 const call=(path,method='GET',payload,subject='owner-a')=>fetch(base+path,{method,headers:{Authorization:'Bearer '+token,'X-S2-Subject':subject,'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})});
 async function done(id){for(let n=0;n<60;n++){const j=await(await call('/jobs/'+id)).json();if(j.state==='completed')return j;await new Promise(r=>setTimeout(r,50));}throw Error('fixture did not complete');}
 try{
  const task={id:'first',project:'deepseek-harness',objective:'Read fixture'};
  assert.equal((await call('/jobs','POST',task)).status,202);
  assert.equal((await done('first')).resumable,true);
  const next={...task,id:'second',objective:'Continue reading fixture',resumeFrom:'first'};
  assert.equal((await call('/jobs','POST',next,'owner-b')).status,404);
  assert.equal((await call('/jobs','POST',{...next,project:'s2-ai-captain'})).status,409);
  assert.equal((await call('/jobs','POST',next)).status,202);
  const j=await done('second');assert.equal(j.resumeFrom,'first');assert.equal(j.sessionId,sid);assert.equal(j.verification.nativeProcessCompleted,true);
  assert.deepEqual(launches[1],{project:'deepseek-harness',resumeSessionId:sid,resumeStrategy:'minimal-read'});
  assert.equal((await call('/jobs','POST',next)).status,200);
  assert.equal((await call('/jobs','POST',{...next,id:'branch'})).status,409);
  assert.equal((await(await call('/jobs/first')).json()).resumable,false);
 }finally{worker.stop();await new Promise(r=>worker.server.close(r));rmSync(dir,{recursive:true,force:true});}
});

test('independent projects may execute together; same workspace is serialized and a long objective is accepted',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'s2-worker-parallel-')),token='fixture-token-0123456789abcdef';
 const launches=[];
 const worker=createWorker({token,stateDir:dir,capacityOverride:()=>true,readiness:async()=>true,allowJobs:()=>true,launch:(project)=>{
  launches.push(project);
  return spawn(process.execPath,['-e','process.stdin.resume();setInterval(()=>{},1000)'],{detached:true,stdio:['pipe','pipe','pipe']});
 }});
 await new Promise(r=>worker.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+worker.server.address().port;
 const call=(path,method='GET',payload)=>fetch(base+path,{method,headers:{Authorization:'Bearer '+token,'X-S2-Subject':'owner-a','Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})});
 try{
  const task={id:'parallel-1',project:'deepseek-harness',objective:'x'.repeat(50000)};
  assert.equal((await call('/jobs','POST',task)).status,202);
  assert.equal((await call('/jobs','POST',{...task,id:'parallel-2',project:'ilmun-noor'})).status,202);
  assert.equal((await call('/jobs','POST',{...task,id:'same-workspace'})).status,409);
  assert.equal((await(await call('/health')).json()).activeJobs,2);
  assert.deepEqual(launches,['deepseek-harness','ilmun-noor']);
  await call('/jobs/parallel-1/cancel','POST');
  await call('/jobs/parallel-2/cancel','POST');
  for(let n=0;n<60;n++){if((await(await call('/health')).json()).activeJobs===0)break;await new Promise(r=>setTimeout(r,50));}
  assert.equal((await(await call('/health')).json()).activeJobs,0);
 }finally{worker.stop();await new Promise(r=>worker.server.close(r));rmSync(dir,{recursive:true,force:true});}
});

test('concurrent identical submissions return one durable job; conflicting identity remains rejected',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'s2-worker-race-')),token='fixture-token-0123456789abcdef';
 let launches=0, arrivals=0, release;
 const barrier=new Promise(r=>{release=r});
 const worker=createWorker({token,stateDir:dir,capacityOverride:()=>true,allowJobs:()=>true,readiness:async()=>{if(++arrivals===2)release();await barrier;return true;},launch:()=>{
  launches++;return spawn(process.execPath,['-e','process.stdin.resume();setInterval(()=>{},1000)'],{detached:true,stdio:['pipe','pipe','pipe']});
 }});
 await new Promise(r=>worker.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+worker.server.address().port;
 const call=(path,method='GET',payload,subject='owner-a')=>fetch(base+path,{method,headers:{Authorization:'Bearer '+token,'X-S2-Subject':subject,'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})});
 try{
  const task={id:'race-1',project:'deepseek-harness',objective:'Fixture objective'};
  const [a,b]=await Promise.all([call('/jobs','POST',task),call('/jobs','POST',task)]);
  assert.deepEqual([a.status,b.status].sort(),[200,202]);
  assert.equal((await call('/jobs','POST',task,'owner-b')).status,409);
  assert.equal(launches,1);
  assert.equal((await call('/jobs','POST',{...task,objective:'Changed fixture'})).status,409);
  const owner='owner-a';
  await call('/jobs/race-1/cancel','POST',undefined,owner);
  for(let i=0;i<60;i++){const j=await(await call('/jobs/race-1','GET',undefined,owner)).json();if(j.state==='cancelled')break;await new Promise(r=>setTimeout(r,50));}
  assert.equal((await(await call('/jobs/race-1','GET',undefined,owner)).json()).state,'cancelled');
 }finally{release();worker.stop();await new Promise(r=>worker.server.close(r));rmSync(dir,{recursive:true,force:true});}
});

test('worker restart retains interrupted identity and never silently replays it',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'s2-worker-restart-')),token='fixture-token-0123456789abcdef',sid='session-11111111-2222-3333-4444-555555555555';
 const hash=s=>createHash('sha256').update(s).digest('hex');
 const task={id:'restart-1',project:'deepseek-harness',objective:'Fixture interrupted objective'};
 writeFileSync(join(dir,task.id+'.json'),JSON.stringify({id:task.id,project:task.project,owner:hash('owner-a'),objectiveHash:hash(task.objective),state:'running',sessionId:sid,strategy:{strategy:'minimal-read',permission:'read-only',complexity:'bounded-inspection'},createdAt:new Date().toISOString(),toolCalls:2,toolResults:1}));
 let launches=0;
 const worker=createWorker({token,stateDir:dir,readiness:async()=>true,allowJobs:()=>true,launch:()=>{launches++;throw Error('Unexpected fixture launch')}});
 await new Promise(r=>worker.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+worker.server.address().port;
 const call=(path,method='GET',payload,subject='owner-a')=>fetch(base+path,{method,headers:{Authorization:'Bearer '+token,'X-S2-Subject':subject,'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})});
 try{
  const row=await(await call('/jobs/'+task.id)).json();
  assert.equal(row.state,'interrupted');assert.equal(row.sessionId,sid);assert.equal(row.toolCalls,2);assert.equal(row.toolResults,1);assert.equal(row.verification.nativeProcessCompleted,false);
  assert.equal(row.resumable,true);
  assert.equal((await call('/jobs/'+task.id,'GET',undefined,'owner-b')).status,404);
  const retry=await call('/jobs','POST',task);assert.equal(retry.status,200);assert.equal((await retry.json()).state,'interrupted');assert.equal(launches,0);
 }finally{worker.stop();await new Promise(r=>worker.server.close(r));rmSync(dir,{recursive:true,force:true});}
});

test('external catalog is read-only and requires authenticated subject',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'s2-worker-catalog-')),token='fixture-token-0123456789abcdef';
 const worker=createWorker({token,stateDir:dir,readiness:async()=>true,allowJobs:()=>true});
 await new Promise(r=>worker.server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+worker.server.address().port+'/plugins';
 try{
  assert.equal((await fetch(url)).status,401);
  assert.equal((await fetch(url,{headers:{Authorization:'Bearer '+token}})).status,403);
  const res=await fetch(url,{headers:{Authorization:'Bearer '+token,'X-S2-Subject':'fixture-owner'}});
  assert.equal(res.status,200);
  const data=await res.json();assert.equal(data.schema,1);assert.equal(data.rows.length,24);
  assert.ok(data.rows.every(r=>typeof r.name==='string'&&typeof r.source==='string'&&typeof r.compatibility==='string'));
  const post=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'X-S2-Subject':'fixture-owner'}});
  assert.equal(post.status,404);
 }finally{worker.stop();await new Promise(r=>worker.server.close(r));rmSync(dir,{recursive:true,force:true});}
});
