import {test} from 'node:test';
import {availableParallelism} from 'node:os';
import assert from 'node:assert/strict';
import {classifyTask,makeOverlay,launchArgs,prepareObjective} from './task-policy.mjs';
import {inspectGuard,apply} from './task-guard.mjs';
const now=Date.now(), home='/home/fixture';
const receipt={verifiedAt:new Date(now).toISOString(),routes:[{alias:'s2-free-fallback',http:200,toolCallVerified:true,reportedModel:'nvidia/nemotron-3.5-lightning:free'}]};
const p=(s,r=receipt)=>classifyTask(s,{routeReceipt:r,now,home});
test('ordinary read retains full access and uses the proven light route without narrowing tools',()=>{const v=p('Read package.json');assert.equal(v.strategy,'standard');assert.equal(v.permission,'danger-full-access');assert.equal(v.selection.model,'s2-free-fallback');assert.equal(v.reasoningEffort,null);assert.ok(launchArgs(v,'/tmp/fixture').includes('danger-full-access'));const rows=makeOverlay(v);assert.deepEqual(rows.find(x=>x.id==='permission').config.presets['danger-full-access'],{sandbox:'danger-full-access',approval:'never'});assert.equal(rows.find(x=>x.id==='sandbox-policy').config.mode,'danger-full-access');assert.ok(!rows.some(x=>x.insert?.some(y=>y.id==='s2-inspection-guard')));assert.ok(!rows.some(x=>x.id==='tool-bash'&&x.disabled));});
test('ordinary development and PTC use full access; restricted modes require explicit selection',()=>{for(const objective of ['Fix files across projects','Implement tests','PTC: inspect independent files','Inspect src','Run build']){const v=p(objective);assert.equal(v.permission,'danger-full-access');assert.equal(makeOverlay(v).find(x=>x.id==='permission').config.presets['danger-full-access'].approval,'never');assert.ok(launchArgs(v,'/tmp/fixture').includes('never'));}assert.equal(p('Read-only: inspect package.json').permission,'read-only');assert.equal(p('Confined: edit src/file.ts').permission,'workspace-write');});
test('mixed or ambiguous objectives never narrow mutation authority silently',()=>{for(const task of ['Read package.json and fix errors','Inspect src and update tests','Create a report','Review all components'])assert.equal(p(task).strategy,'standard');});
test('explicit read-only acceptance is restricted even with long objective',()=>{assert.equal(p('Read-only acceptance check. Read package.json. Do not write files.').strategy,'minimal-read');});
test('stale, future, failed and mismatched route evidence does not change configured lead',()=>{for(const r of [{...receipt,verifiedAt:new Date(now-25*3600000).toISOString()},{...receipt,verifiedAt:new Date(now+1000).toISOString()},{...receipt,routes:[{...receipt.routes[0],toolCallVerified:false}]},{...receipt,routes:[{...receipt.routes[0],reportedModel:'wrong'}]}])assert.equal(p('Read package.json',r).selection,null);});
test('explicit PTC selects exactly one native executor and bounds batching',()=>{const v=p('PTC: inspect independent files');assert.equal(v.strategy,'ptc');const rows=makeOverlay(v);assert.equal(rows.find(x=>x.id==='tool-executor-native').disabled,true);assert.equal(rows.find(x=>x.id==='tool-executor-ptc').config.maxParallelSubCalls,Math.max(1,availableParallelism()));assert.equal(rows.find(x=>x.id==='tool-executor-ptc').config.maxSubCallsPerMinute,undefined);});
test('creator work keeps normal development tool composition and skill root',()=>{const v=p('Implement a Cordis plugin');assert.equal(v.complexity,'plugin-engineering');assert.equal(v.strategy,'standard');assert.deepEqual(makeOverlay(v)[0].config.customSkillDirs,['/home/fixture/.local/share/s2-skills']);});
test('reject invalid objectives and keep user text outside config',()=>{assert.throws(()=>p(''));assert.equal(p('x'.repeat(64001)).deadlineSeconds,null);assert.ok(!JSON.stringify(makeOverlay(p('Read-only: secret fixture objective'))).includes('secret fixture'));});

test('inspection guard denies mutating or unknown tools including remote memory writes',()=>{for(const name of ['write','edit','bash','subagent','s2_project_retain','mcp_unknown','run_code'])assert.match(inspectGuard({name}),/inspection policy/);for(const name of ['read','glob','grep','skill','s2_project_recall','s2_project_memory_status'])assert.equal(inspectGuard({name}),undefined);});
test('agent creation narrows global schemas and guard stays monotonic',()=>{let guard,created,mask;apply({tools:{guard:f=>{guard=f},definitions:()=>[{name:'read'},{name:'bash'},{name:'s2_project_retain'}]},on:(name,f)=>{assert.equal(name,'agent/created');created=f}});created({agent:{ctx:{tools:{restrict:filter=>{mask=filter}}}}});assert.deepEqual(mask,{allow:['read']});assert.ok(guard({name:'s2_project_retain'}));});
test('native discovery avoids the legacy Windows user root while retaining project roots',()=>{const config=makeOverlay(p('Implement tests'))[0].config;assert.equal(config.dshHome,'/home/fixture/.local/share/s2-skills');assert.deepEqual(config.customSkillDirs,[config.dshHome]);assert.notEqual(config.includeDefaultRoots,false);});

test('resume cannot promote a read-only session and uses exact native session argument',async()=>{
 const {resumedPolicy,validSessionId}=await import('./task-policy.mjs');
 const id='session-11111111-2222-3333-4444-555555555555';
 assert.equal(validSessionId(id),true);assert.equal(validSessionId('../bad'),false);
 const read=resumedPolicy('Write a file','minimal-read',{routeReceipt:receipt,now,home});
 assert.equal(read.permission,'read-only');
 const normal=resumedPolicy('Continue work','standard',{routeReceipt:receipt,now,home});
 assert.equal(normal.permission,'danger-full-access');
 assert.deepEqual(launchArgs(read,'/tmp/fixture',id).slice(-3),['--session-id',id,'-']);
 assert.equal(resumedPolicy('Anything','ptc',{}).strategy,'ptc');assert.equal(resumedPolicy('Anything','confined-write',{}).permission,'workspace-write');assert.throws(()=>resumedPolicy('Anything','unknown',{}));
});

test('ordinary work restores native capacity and background workflow capability without a job deadline',()=>{const v=p('Implement a long task'),rows=makeOverlay(v);assert.equal(v.deadlineSeconds,null);assert.equal(rows.find(x=>x.id==='workflow-ptc').config.maxConcurrentAgents,0);assert.equal(rows.find(x=>x.id==='workflow-ptc').config.maxTotalAgents,undefined);assert.equal(rows.find(x=>x.id==='workflow-ptc').config.maxItemsPerCall,undefined);assert.equal(rows.find(x=>x.id==='tool-workflow').config.enableRunInBackground,true);assert.equal(rows.find(x=>x.id==='tool-subagent').config.maxDepth,Math.max(1,availableParallelism()-1));});

test('explicit autonomous goal uses native durable board without restricting ordinary tools',()=>{
 const objective='Autonomous: implement and verify feature';
 const v=p(objective),rows=makeOverlay(v);
 assert.equal(v.autonomous,true);assert.equal(v.permission,'danger-full-access');
 assert.equal(v.deadlineSeconds,null);
 assert.equal(rows.find(x=>x.id==='agent-team').config.defaultEnabled,true);
 assert.ok(prepareObjective(objective,v).endsWith(objective));
 assert.ok(prepareObjective(objective,v).includes('persistent goal and shared task board'));
 assert.ok(!makeOverlay(p('Read package.json')).some(x=>x.id==='agent-team'));
 assert.equal(prepareObjective('Read package.json',p('Read package.json')),'Read package.json');
 assert.ok(!makeOverlay(p('Read-only: inspect goal')).some(x=>x.id==='agent-team'));
});


test('broad read-only investigations retain configured model while exact inspection uses light route',()=>{
 for(const task of ['Read-only: audit security architecture across packages','Read-only: diagnose root cause in package.json','Read-only: compare package.json dependencies and explain trade-offs','Read-only: inspect all project files']){
  const v=p(task);assert.equal(v.selection,null);assert.equal(v.permission,'read-only');assert.match(v.routingReason,/configured default/);
 }
 const quick=p('Read-only: use the native read tool with the exact file_path /home/fixture/package.json. Return the package name exactly. Do not search directories or modify anything.');
 assert.equal(quick.selection?.model,'s2-free-fallback');assert.equal(quick.taskClass,'quick-inspection');assert.equal(quick.reasoningEffort,null);
});
test('routing classification does not change configured model for complex development or review',()=>{
 for(const task of ['Review workflow: package.json, README.md','Implement security architecture','Autonomous: fix dependencies and test','Inspect architecture.md']){
  const v=p(task);assert.equal(v.selection,null);assert.equal(makeOverlay(v).some(x=>x.id==='agent-default-model'),false);assert.match(v.routingReason,/configured default/);
 }
});

test('adaptive reasoning mode is selected independently of permissions and does not invent effort IDs',()=>{
 for(const [task,mode] of [['Read package.json','quick'],['Read-only: audit security architecture','deep'],['Review workflow: package.json, README.md','deep'],['Implement tests','default']]){const v=p(task);assert.equal(v.reasoningMode,mode);assert.equal(v.reasoningEffort,null);assert.equal(makeOverlay(v).some(x=>x.id==='agent-loop'),false);}
});

test('restricted file tool overlays preserve image capability awareness',()=>{for(const task of ['Read-only: inspect package.json','Confined: edit src/file.ts'])assert.equal(makeOverlay(p(task)).find(x=>x.id==='tool-fs').config.readImageCapabilityAware,true)});


test('specialist selection is advisory and small tasks stay direct',()=>{
 const simple=p('Read package.json');assert.equal(simple.delegation.mode,'direct');assert.equal(prepareObjective('Read package.json',simple),'Read package.json');
 const objective='Diagnose the security regression across modules and implement tests';const v=p(objective);
 assert.equal(v.delegation.mode,'evaluate-delegation');assert.deepEqual(v.delegation.roles,['diagnostics','security-review','implementation','verification']);
 assert.match(prepareObjective(objective,v),/non-overlapping objective/);assert.ok(prepareObjective(objective,v).endsWith(objective));
 assert.equal(v.permission,'danger-full-access');assert.equal(makeOverlay(v).some(x=>x.id==='agent-team'),false);
});
test('delegation guidance preserves explicit scopes and no-delegation requests',()=>{
 for(const task of ['Read-only: audit security architecture across modules','Confined: fix and test src/file.ts','Implement security architecture and tests; do not delegate','Fix regression; single agent only'])assert.equal(p(task).delegation.mode,'direct');
 assert.equal(p('PTC: inspect independent files').delegation.mode,'native-ptc');
 assert.equal(p('Review workflow: package.json, README.md').delegation.mode,'native-review');
 assert.equal(p('Autonomous: implement and verify feature').delegation.mode,'evaluate-delegation');
});


test('explicit resume keeps scope and reconciles previous effects before continuing',async()=>{const {resumedPolicy}=await import('./task-policy.mjs');for(const strategy of ['minimal-read','standard','ptc','confined-write']){const v=resumedPolicy('Continue the existing work',strategy,{routeReceipt:receipt,now,home});assert.equal(v.strategy,strategy);assert.equal(v.resuming,true);assert.match(prepareObjective('Continue the existing work',v),/Never blindly replay/);assert.ok(prepareObjective('Continue the existing work',v).endsWith('Continue the existing work'));}assert.equal(prepareObjective('Read package.json',p('Read package.json')),'Read package.json');});


test('natural explicit persistence intent uses the native goal path while ordinary work remains unchanged',()=>{
 for(const objective of ['Implement feature and keep working until complete','Fix regression; continue working until done','Work through all remaining tasks until finished']){const v=p(objective);assert.equal(v.autonomous,true);assert.equal(makeOverlay(v).find(x=>x.id==='agent-team').config.maxTasks,256);const prompt=prepareObjective(objective,v);assert.match(prompt,/First call get_goal/);assert.match(prompt,/Respect a user pause or stop/);assert.ok(prompt.endsWith(objective));}
 for(const objective of ['Implement feature','Autonomous: fix feature; do not continue automatically','Implement feature; do not keep working until complete','Read-only: inspect package.json and keep working until complete','PTC: read files and keep working until complete','Confined: edit src/file.ts and keep working until complete']){const v=p(objective);assert.equal(makeOverlay(v).some(x=>x.id==='agent-team'),false);}
});
test('resume never replaces the saved team mode or blindly creates a new goal',async()=>{const {resumedPolicy}=await import('./task-policy.mjs');const v=resumedPolicy('Keep working until complete','standard',{routeReceipt:receipt,now,home});assert.equal(makeOverlay(v).some(x=>x.id==='agent-team'),false);assert.match(prepareObjective('Keep working until complete',v),/rearm an unfinished goal only/);});

test('selects only relevant native quality and browser guidance without extra model schemas',async()=>{
 const {taskToolGuidance}=await import('./task-policy.mjs');
 const obj='Deploy Docker release and verify mobile browser';
 const v=p(obj),g=taskToolGuidance(obj,v);
 assert.match(g,/s2-deploy/);assert.match(g,/quality-check.py/);assert.match(g,/Playwright/);
 assert.match(g,/390px mobile/);assert.match(g,/actual interactions/);assert.match(g,/isolated fixtures/);
 assert.equal(taskToolGuidance('Read package.json',p('Read package.json')),'');
 assert.equal(taskToolGuidance('Read-only: inspect deployment architecture',p('Read-only: inspect deployment architecture')),'');
 assert.ok(prepareObjective(obj,v).endsWith(obj));
});

test('native TypeScript LSP is admitted only for suitable full-access tasks with installed server',()=>{
 const actualHome=process.env.HOME;
 const v=classifyTask('Refactor TypeScript symbol references',{home:actualHome});
 if(v.nativeLspServer){
  const rows=makeOverlay(v).flatMap(r=>r.insert??[]);
  assert.equal(rows.filter(r=>r.name==='@deepseek-ai/dsh-tool-lsp').length,1);
  assert.equal(rows.find(r=>r.id==='s2-native-lsp-stdio').config.servers.typescript.command,v.nativeLspServer);
 }
 for(const task of ['Read package.json','Read-only: inspect TypeScript references','Confined: refactor TypeScript','PTC: refactor TypeScript']){
  assert.equal(classifyTask(task,{home:actualHome}).nativeLspServer,null);
 }
 assert.equal(classifyTask('Refactor TypeScript',{home:'/nonexistent/fixture'}).nativeLspServer,null);
});
