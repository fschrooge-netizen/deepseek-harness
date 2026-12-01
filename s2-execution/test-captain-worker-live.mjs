import {createWorker} from './captain-worker.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const stateDir=mkdtempSync(join(tmpdir(),'s2-worker-live-'));
const token=randomUUID()+randomUUID();
const subject='isolated-owner-fixture';
const id=randomUUID();
const worker=createWorker({token,stateDir,allowJobs:()=>true});
await new Promise(r=>worker.server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+worker.server.address().port;
const headers={Authorization:'Bearer '+token,'X-S2-Subject':subject,'Content-Type':'application/json'};
let finished=false;
try{
 const h=await fetch(base+'/health',{headers});const health=await h.json();
 assert.equal(health.ready,true,'live gateway eligibility');
 const r=await fetch(base+'/jobs',{method:'POST',headers,body:JSON.stringify({id,project:'s2-ai-captain',objective:'Read-only acceptance check. Use s2_project_recall to verify the canonical S2 AI Captain repository path, use a native read tool to inspect package.json, and load the native s2-pnpm-single-store skill by name. Do not modify files, do not run shell commands, do not deploy. Report CAPTAIN_NATIVE_OK and the verified path and package name.'})});
 assert.equal(r.status,202,await r.text().catch(()=>''));
 for(let i=0;i<80;i++){
  await new Promise(r=>setTimeout(r,1500));
  const j=await (await fetch(base+'/jobs/'+id,{headers})).json();
  if(['queued','running','cancelling'].includes(j.state))continue;
  finished=true;
  console.log(JSON.stringify({state:j.state,project:j.project,sessionId:j.sessionId,toolCalls:j.toolCalls,toolResults:j.toolResults,exitCode:j.exitCode,strategy:j.strategy,metrics:j.metrics,verification:j.verification,marker:j.result?.includes('CAPTAIN_NATIVE_OK')}));
  assert.equal(j.state,'completed');assert.equal(j.exitCode,0);assert.ok(j.toolCalls>=2);assert.ok(j.result.includes('CAPTAIN_NATIVE_OK'));
  assert.equal(j.strategy?.strategy,'minimal-read');assert.equal(j.verification?.nativeProcessCompleted,true);assert.ok(j.metrics?.reportedModels&&Object.keys(j.metrics.reportedModels).length>0);
  const history=await(await fetch(base+'/jobs',{headers})).json();assert.equal(history.jobs[0].id,id);assert.equal(Object.hasOwn(history.jobs[0],'result'),false);
  const foreign=await(await fetch(base+'/jobs',{headers:{...headers,'X-S2-Subject':'other-fixture'}})).json();assert.deepEqual(foreign.jobs,[]);
  break;
 }
 assert.ok(finished,'bounded live worker test timed out');
}finally{
 if(!finished)await fetch(base+'/jobs/'+id+'/cancel',{method:'POST',headers}).catch(()=>{});
 worker.stop();
 if(finished)rmSync(stateDir,{recursive:true,force:true});
}
