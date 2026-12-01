// Actual compiled goal driver, durable JSONL and native tools; synthetic model,
// disposable files. No network calls. No changes to the owner session store.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,appendFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Context} from '../../../vendor/cordis/lib/index.js';
import AgentLoop from '../../../packages/core/agent-loop/lib/index.js';
import {mountAgentLoopTestDependencies} from '../../../packages/test-support/agent-loop-testkit/lib/index.js';
import {LlmAdapter,resolveRetryPolicy} from '../../../packages/llm/llm/lib/index.js';
import GoalService from '../../../packages/goal/goal/lib/index.js';
import * as GoalDriver from '../../../packages/goal/goal-round-driver/lib/index.js';
import * as Persistence from '../../../packages/session/session-persistence-jsonl/lib/index.js';
import * as Checkpoint from '../../../packages/session/session-checkpoint-policy/lib/index.js';
import {defineContentToolFixture} from '../../../packages/test-support/tool-testkit/lib/index.js';
const until=async(fn)=>{for(let i=0;i<200;i++){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,25));}throw Error('Fixture state did not settle');};
const objective='Commit the first fixture operation once, then resume and independently verify completion.';
const sessionId='session-00000000-0000-4000-8000-000000000019';
class Adapter extends LlmAdapter{
 requests=[];constructor(phase){super();this.phase=phase}
 providerRetryPolicy(){return resolveRetryPolicy({mode:'normal',maxRetries:0},'fixture')}
 resolveModel(provider,model){return Promise.resolve({provider,id:model,name:model,context:{contextWindow:131072}})}
 async *stream(options){
  this.requests.push(JSON.stringify(options.messages));
  if(this.phase===1&&this.requests.length>1){
   await new Promise((_,reject)=>{if(options.signal?.aborted)reject(Error('interrupted'));else options.signal?.addEventListener('abort',()=>reject(Error('interrupted')),{once:true})});return;
  }
  const tool=this.phase===1?'fixture_commit':'fixture_finish';
  if(this.phase===2&&this.requests.length>1){yield {type:'block-start',index:0,blockType:'text'};yield {type:'block-end',index:0,block:{type:'text',text:'VERIFIED_GOAL_COMPLETE'}};yield {type:'finish',reason:{kind:'stop'}};return;}
  yield {type:'block-start',index:0,blockType:'tool-call'};
  yield {type:'block-end',index:0,block:{type:'tool-call',id:'fixture-'+this.phase,name:tool,arguments:'{}'}};
  yield {type:'finish',reason:{kind:'tool-calls'}};
 }
}
test('compiled durable goal survives teardown and resumes exactly once without replaying committed effects',{timeout:30000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'s2-goal-recovery-')),effect=join(dir,'effect.txt');let ctx;
 t.after(async()=>{await ctx?.fiber.dispose();rmSync(dir,{recursive:true,force:true});});
 let commits=0,finishes=0;
 const setup=async phase=>{
  ctx=new Context();await mountAgentLoopTestDependencies(ctx);
  await ctx.plugin(GoalService);await ctx.plugin(GoalDriver);await ctx.plugin(AgentLoop,{agents:[]});
  await ctx.plugin(Persistence,{root:join(dir,'sessions'),compression:'none'});await ctx.plugin(Checkpoint);
  const adapter=new Adapter(phase);ctx.llm.registerAdapter(['fixture'],adapter);
  ctx.tools.register(defineContentToolFixture({name:'fixture_commit',description:'Commit fixture effect',parameters:{},async execute(){commits++;appendFileSync(effect,'committed\n');return [{type:'text',text:'FIRST_EFFECT_COMMITTED'}];}}));
  ctx.tools.register(defineContentToolFixture({name:'fixture_finish',description:'Verify prior effect and complete the fixture goal',parameters:{},async execute(_args,execution){
   assert.equal(readFileSync(effect,'utf8'),'committed\n');finishes++;
   const g=ctx.goals.get(execution.agent);ctx.goals.complete(execution.agent,{id:g.id,revision:g.revision});
   return [{type:'text',text:'VERIFIED_GOAL_COMPLETE'}];
  }}));
  return adapter;
 };
 const first=await setup(1);
 const handle=await ctx.agents.create({sessionId,agentOptions:{provider:'fixture',model:'fixture'},meta:{cwd:dir}});
 const agent=handle.agent;const initial=ctx.goals.create(agent,{objective,maxGoalRounds:8});
 try{await until(()=>first.requests.length>=2&&commits===1);}catch(e){t.diagnostic(JSON.stringify({requests:first.requests.length,commits,goal:ctx.goals.get(agent),events:agent.session.snapshotEvents().map(x=>({type:x.type,...x.type==='turn/end'?{reason:x.data.reason}:x.type==='tool/result'?{error:x.data.error}: {}}))}));throw e;}
 await ctx.sessions.flush(agent.session);
 assert.equal(readFileSync(effect,'utf8'),'committed\n');
 await ctx.fiber.dispose();ctx=undefined;
 const second=await setup(2);
 const resumed=(await ctx.agents.resume({resumeSessionId:sessionId,agentOptions:{provider:'fixture',model:'fixture'}})).agent;
 const prior=ctx.goals.get(resumed);
 assert.equal(resumed.session.id,sessionId);assert.equal(prior.id,initial.id);assert.equal(prior.objective,objective);
 assert.equal(prior.phase,'active');assert.equal(prior.activation,'disarmed');assert.equal(prior.roundsStarted,1);
 assert.equal(second.requests.length,0);
 assert.ok(JSON.stringify(resumed.session.snapshotEvents()).includes('FIRST_EFFECT_COMMITTED'));
 ctx.goals.resume(resumed,{id:prior.id,revision:prior.revision});
 const done=await until(()=>{const g=ctx.goals.get(resumed);return g?.phase==='complete'?g:null;});
 await resumed.whenIdle();await ctx.sessions.flush(resumed.session);
 assert.equal(done.id,initial.id);assert.equal(done.roundsStarted,2);
 assert.equal(commits,1);assert.equal(finishes,1);assert.equal(readFileSync(effect,'utf8'),'committed\n');
 assert.ok(second.requests[0].includes('FIRST_EFFECT_COMMITTED'));
 const events=resumed.session.snapshotEvents();
 const ops=events.filter(e=>e.type==='goal/change').map(e=>e.data.operation);
 assert.deepEqual(ops,['create','resume','complete']);
 const rounds=events.filter(e=>e.type==='user/message'&&e.data.source.kind==='goal').map(e=>e.data.source.round);
 assert.deepEqual(rounds,[1,2]);
 t.diagnostic(JSON.stringify({sessionId,goalId:done.id,operations:ops,rounds,commits,finishes,phase:done.phase,firstRequests:first.requests.length,resumedRequests:second.requests.length,syntheticModel:true}));
});
