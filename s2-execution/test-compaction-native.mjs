/* Keyless production-loop acceptance against compiled artifacts, with synthetic provider responses. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,appendFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Context} from '../vendor/cordis/lib/index.js';
import AgentLoop from '../packages/core/agent-loop/lib/index.js';
import {mountAgentLoopTestDependencies} from '../packages/test-support/agent-loop-testkit/lib/index.js';
import {LlmAdapter,LlmError,CONTEXT_WINDOW_EXCEEDED_CODE,createUserMessage,resolveRetryPolicy} from '../packages/llm/llm/lib/index.js';
import * as LlmRetry from '../packages/llm/llm-retry/lib/index.js';
import TokenMeter from '../packages/llm/token-meter/lib/index.js';
const {default:BasicCompaction}=await import(process.env.S2_COMPACTION_SOURCE==='1'?'../packages/compaction/compaction-basic/src/index.ts':'../packages/compaction/compaction-basic/lib/index.js');
import {defineContentToolFixture} from '../packages/test-support/tool-testkit/lib/index.js';

const goal='USER_GOAL: retain the release objective; do not repeat the completed write.';
const current='LATEST_INTENT: perform the one authorized fixture write then finish.';
const textChunks=text=>[{type:'block-start',index:0,blockType:'text'},{type:'block-end',index:0,block:{type:'text',text}},{type:'finish',reason:{kind:'stop'}}];
class FixtureAdapter extends LlmAdapter{
 chat=[]; summaries=[]; cancel=null;
 constructor(scenario){super();this.scenario=scenario;}
 resolveModel(provider,model){return Promise.resolve({provider,id:model,name:model,context:{contextWindow:131072}});}
 providerRetryPolicy(){return resolveRetryPolicy({mode:'normal',maxRetries:1,backoff:{initialDelayMs:1,maxDelayMs:1,jitterRatio:0}},'native-fixture');}
 async *stream(options){
  const trailing=options.messages.at(-1)?.content.filter(b=>b.type==='text').map(b=>b.text).join('')??'';
  if(trailing.includes('acting as a compaction engine')){
   this.summaries.push(JSON.stringify(options.messages));
   if(this.scenario==='cancel'){this.cancel();yield* textChunks('CANCELLED_SUMMARY');return;}
   if(this.scenario==='summary-failure')throw new LlmError('fixture summary unavailable','SERVER');
   yield* textChunks(goal+' CHECKPOINT: prior work recorded; the authorized write must not be repeated.');
   return;
  }
  const n=this.chat.push(JSON.stringify(options.messages));
  if(n<=2){yield* textChunks('Historical answer '+n+' '+('synthetic prior detail '.repeat(180)));return;}
  if(n===3){
   yield {type:'block-start',index:0,blockType:'tool-call'};
   yield {type:'block-end',index:0,block:{type:'tool-call',id:'s2-write-once',name:'fixture_write',arguments:'{}'}};
   yield {type:'finish',reason:{kind:'tool-calls'}};return;
  }
  if(n===4||(this.scenario==='repeat'&&n===5)){
   if(this.scenario==='in-band'){yield {type:'finish',reason:{kind:'error',failure:{code:CONTEXT_WINDOW_EXCEEDED_CODE,message:'synthetic context overflow'}}};return;}
   throw new LlmError('synthetic context overflow',CONTEXT_WINDOW_EXCEEDED_CODE);
  }
  if(this.scenario==='transient'&&n===5)throw new LlmError('synthetic provider interruption','SERVER');
  yield* textChunks('RECOVERY_OK');
 }
}
async function scenario(t,kind){
 const dir=mkdtempSync(join(tmpdir(),'s2-native-compact-')),file=join(dir,'effect.txt'),ctx=new Context();
 t.after(async()=>{await ctx.fiber.dispose();rmSync(dir,{recursive:true,force:true});});
 await mountAgentLoopTestDependencies(ctx);
 await ctx.plugin(LlmRetry);
 await ctx.plugin(AgentLoop,{agents:[],maxOutputContinuations:1});
 await ctx.plugin(TokenMeter);
 const adapter=new FixtureAdapter(kind);ctx.llm.registerAdapter(['fixture'],adapter);
 await ctx.plugin(BasicCompaction,{auto:true,thresholdRatio:1,headroomTokens:0,retainTokens:100,maxTokens:256,compactionRetries:0,maxOverflowRetries:1});
 let effects=0;
 ctx.tools.register(defineContentToolFixture({name:'fixture_write',description:'Append a synthetic fixture marker exactly once',parameters:{},async execute(){effects++;appendFileSync(file,'written\n');return [{type:'text',text:'WRITE_COMMITTED_ONCE'}];}}));
 const agent=await ctx.agentLoop.create('session-00000000-0000-4000-8000-000000000008',{provider:'fixture',model:'fixture'},{cwd:dir});
 adapter.cancel=()=>agent.cancel({kind:'user'});
 const send=async text=>{agent.followup(createUserMessage({content:[{type:'text',text}],source:{kind:'user'}}));await agent.whenIdle();};
 await send(goal+' OLD_HISTORY_SENTINEL '+('synthetic history '.repeat(300)));
 await send('Second historical request '+('synthetic context '.repeat(300)));
 await send(current);
 const events=agent.session.snapshotEvents();
 const count=type=>events.filter(e=>e.type===type).length;
 const last=events.findLast(e=>e.type==='turn/end')?.data.reason.kind;
 assert.equal(effects,1);assert.equal(readFileSync(file,'utf8'),'written\n');
 assert.equal(count('tool/result'),1);
 assert.equal(count('compaction/start'),1);
 assert.equal(count('compaction/end'),1);
 assert.equal(adapter.summaries.length,1);
 if(['thrown','in-band','transient'].includes(kind)){
  assert.equal(last,'completed');assert.equal(count('compaction/summary'),1);
  assert.equal(adapter.chat.length,kind==='transient'?6:5);
  const retry=adapter.chat[4];
  assert.ok(retry.includes(goal),'goal absent from checkpoint');
  assert.ok(retry.includes(current),'latest user intent absent from retry');
  assert.ok(retry.includes('WRITE_COMMITTED_ONCE'),'committed tool result absent from retry');
  assert.ok(retry.includes('s2-write-once'),'tool-call pair absent from retry');
  assert.ok(!retry.includes('OLD_HISTORY_SENTINEL'),'old history was not replaced');
  if(kind==='transient')assert.equal(count('llm/retry'),1);
 }else{
  assert.equal(adapter.chat.length,kind==='repeat'?5:4);
  assert.notEqual(last,'completed');
  if(kind==='cancel')assert.equal(last,'aborted');
  if(kind==='repeat')assert.equal(count('compaction/summary'),1);
  else assert.equal(count('compaction/summary'),0);
 }
 return {kind,requests:adapter.chat.length,summaries:adapter.summaries.length,toolEffects:effects,final:last,retries:count('llm/retry')};
}
for(const kind of ['thrown','in-band','transient','repeat','cancel','summary-failure'])test('compiled loop: '+kind,{timeout:20000},async t=>{const result=await scenario(t,kind);t.diagnostic(JSON.stringify(result));});
