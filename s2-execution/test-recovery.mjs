import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {S2CapabilityRouter} from './router.mjs';
import {S2JobSupervisor} from './supervisor.mjs';
const routes=[
 {provider:'ollama',model:'qwen3.5:4b',r0Approved:true,capabilities:['text'],contextWindow:8192},
 {provider:'router',model:'s2-ai',r0Approved:true,capabilities:['text','tools'],contextWindow:131072},
 {provider:'freellm',model:'auto',r0Approved:true,capabilities:['text','tools'],contextWindow:131072}
];
const calls=[],ok=()=>new Response(JSON.stringify({choices:[{message:{content:'OK'},finish_reason:'stop'}]}),{status:200});
const router=new S2CapabilityRouter({routes,credentials:()=> 'synthetic-test-only',transport:async(url,init)=>{
 calls.push(url);assert.equal(init.redirect,'error');assert.equal(JSON.parse(init.body).stream,false);
 return url.includes('/freellm/')?new Response('',{status:429,headers:{'retry-after':'60'}}):ok();
}});
const x=await router.route('synthetic', {allowLocal:true});
assert.equal(x.provider,'router');assert.equal(calls.length,2);assert(calls[0].includes('/freellm/'));assert(calls[1].includes(':20128/'));
calls.length=0;assert.equal((await router.route('second')).provider,'router');assert.equal(calls.length,1);console.log('PASS online-first, actual request dispatch, 429 cooldown');
const fallback=new S2CapabilityRouter({routes,credentials:()=> 'synthetic-test-only',transport:async url=>url.includes(':11434/')?ok():new Response('',{status:502})});
assert.equal((await fallback.route('small text',{allowLocal:true})).provider,'ollama');
assert.equal((await fallback.route('private text')).status,'blocked');
const vision=await fallback.route([{role:'user',content:[{type:'image_url',image_url:{url:'data:image/png;base64,AA=='}}]}],{allowLocal:true});
assert.equal(vision.status,'blocked');assert(vision.attempts.every(x=>x.result==='incompatible'));
assert.throws(()=>new S2CapabilityRouter({routes:[{...routes[1],r0Approved:false}]}));console.log('PASS local-last, no implicit local fallback, capability and spend gates');
const empty=new S2CapabilityRouter({routes,credentials:()=> 'synthetic-test-only',transport:async url=>url.includes('/freellm/')?new Response(JSON.stringify({choices:[{message:{content:''}}]})):ok()});
assert.equal((await empty.route('test')).provider,'router');console.log('PASS empty completion failover');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'s2-journal-test-')),s=new S2JobSupervisor('recovery',{root});
assert.equal((await s.load()).revision,0);
await s.save('running','Synthetic job',['step 2'],['step 1'],0);
const child=spawnSync(process.execPath,['--input-type=module','-e',"import {S2JobSupervisor} from './supervisor.mjs'; const s=new S2JobSupervisor('recovery',{root:process.argv[1]}); const r=await s.load(); if(r.revision!==1) process.exit(3); await s.save('running',r.objective,[],['step 1','step 2'],r.revision);",root],{cwd:path.dirname(new URL(import.meta.url).pathname.slice(process.platform==='win32'?1:0)),encoding:'utf8'});
assert.equal(child.status,0,child.stderr);assert.equal((await s.load()).revision,2);
await assert.rejects(s.save('running','Synthetic job',[],['stale'],1),/Revision conflict/);
await assert.rejects(s.save('complete','Synthetic job',['unfinished'],[],2),/Cannot complete/);
const race=await Promise.allSettled([s.save('complete','Synthetic job',[],['verified'],2),s.save('complete','Synthetic job',[],['verified'],2)]);
assert.equal(race.filter(x=>x.status==='fulfilled').length,1);assert.equal((await s.load()).state,'complete');
await assert.rejects(s.save('running','Synthetic job',[],['reopen'],3),/immutable/);
console.log('PASS journal restart recovery, stale revisions, completion gate and concurrent write protection');
console.log('ALL TESTS PASS; synthetic transport only, no live provider requests or external expenditure');
