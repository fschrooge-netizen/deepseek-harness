import { describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionId } from '@deepseek-ai/dsh-session'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import { mountAgentLoopTestDependencies } from '@deepseek-ai/dsh-agent-loop-testkit'
import { defineContentToolFixture } from '@deepseek-ai/dsh-tool-testkit'
import * as RepeatToolGuard from '@deepseek-ai/dsh-repeat-tool-reminder'
import { MockAdapter, textResponse, toolCallResponse, maxTokensResponse } from './mock-adapter.ts'
import { eligibleS2Fallback, s2RouteFailure, s2AccountRouteKeys, eligibleS2Vision } from '../src/s2-route-policy.ts'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const lead={ provider:'s2-r0-gateway',model:'s2-free-lead' }
const fallback={ provider:'s2-r0-gateway',model:'s2-free-fallback' }
const actual='nvidia/nemotron-3.5-lightning:free'
function fixture(remaining:number|null=5, age=0) {
  const home=mkdtempSync(join(tmpdir(),'s2-route-'))
  const root=join(home,'.config/s2-ai-gateway')
  mkdirSync(root,{ recursive:true })
  writeFileSync(join(root,'clients.json'),JSON.stringify({ 's2-dsh-runtime':{ key:'fixture' } }))
  writeFileSync(join(root,'dsh-route-probes.json'),JSON.stringify({ verifiedAt:new Date(Date.now()-age).toISOString(),routes:[{ alias:fallback.model,http:200,toolCallVerified:true,reportedModel:actual }] }))
  vi.stubEnv('HOME',home)
  vi.stubGlobal('fetch',vi.fn(async ()=>Response.json({ paid_models_allowed:false,
    providers:{ openrouter:{ configured:true,r0_allowed:true,circuit_open:false,daily_remaining:remaining,minute_remaining:remaining } },
    client:{ daily_remaining:remaining,minute_remaining:remaining },
    coding_routes:[{ alias:fallback.model,model:actual,account_scope:'gateway:openrouter',local_fallback:false }],
  })))
  return ()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();rmSync(home,{ recursive:true,force:true })}
}
async function run(
  script: ConstructorParameters<typeof MockAdapter>[0], limit=2, maxOutputContinuations=1,
  install?: (ctx: Context)=>void, image=false,
) {
  const ctx=new Context()
  await mountAgentLoopTestDependencies(ctx)
  await ctx.plugin(AgentLoop,{ agents:[],s2RoutingPolicy:true,maxOutputContinuations })
  await ctx.plugin(RepeatToolGuard,{ noProgressLimit:limit })
  ctx.tools.register(defineContentToolFixture({ name:'read',description:'fixture read',parameters:{},async execute(){return [{ type:'text',text:'unchanged' }]} }))
  install?.(ctx)
  const adapter=image?new class extends MockAdapter {
    override async resolveModel(provider:string,model:string){return { ...await super.resolveModel(provider,model),inputModalities:provider.startsWith('s2-nvidia')?(['text','image'] as const):(['text'] as const),context:{ contextWindow:131072 } }}
  }(script):new MockAdapter(script)
  ctx.llm.registerAdapter([lead.provider,'s2-9router','s2-9router-harness','s2-freellm','s2-nvidia','s2-nvidia-2','s2-experiential','s2-abliteration'],adapter)
  const agent=await ctx.agentLoop.create(brandString<SessionId>('route-fixture'),lead)
  agent.followup(createUserMessage({ content:[{ type:'text',text:'go' },...(image?[{ type:'image' as const,attachment:{ attachmentId:brandString<never>('sha256:'+'a'.repeat(64)),mediaType:'image/png' as const,bytes:128,width:16,height:16 } }]:[])],source:{ kind:'user' } }))
  await agent.whenIdle()
  return { ctx,agent,adapter }
}
describe('S2 verified bounded model switching',()=>{
  it('uses classified provider errors without requiring the missing HTTP status',async()=>{
    expect(s2RouteFailure({ code:'SERVER' })).toBe('transient')
    expect(s2RouteFailure({ code:'RATE_LIMIT' })).toBe('account')
    expect(s2RouteFailure({ code:'AUTH' })).toBe('account')
    expect(s2RouteFailure({ code:'ABORTED' })).toBeUndefined()
    expect(s2RouteFailure({ code:'INVALID_REQUEST' })).toBeUndefined()
    const clean=fixture()
    try{expect(await eligibleS2Fallback(lead,new AbortController().signal,new Set(),0,true)).toBeUndefined()}finally{clean()}
  })
  it('does not revisit another alias on the account named by a circuit refusal',async()=>{
    const message='503 '+JSON.stringify({ detail:{ message:'No configured AI provider is currently available.',attempts:['openrouter: circuit open'],upstream_failures:[] } })
    const failure={ code:'SERVER',message }
    expect(s2RouteFailure(failure,lead)).toBe('account')
    expect(s2RouteFailure(failure,{ provider:'s2-9router',model:'combo1' })).toBe('transient')
    expect(s2RouteFailure({ ...failure,message:message.replace('openrouter: circuit open','groq: circuit open') },lead)).toBe('transient')
    const clean=fixture();let runtime:Awaited<ReturnType<typeof run>>|undefined
    try{
      runtime=await run([[{ type:'finish',reason:{ kind:'error',failure } }] as never,textResponse('must not execute')])
      expect(runtime.adapter.requests.map(r=>r.model)).toEqual([lead.model])
      expect(runtime.agent.session.snapshotEvents().findLast(e=>e.type==='turn/end')?.data).toMatchObject({ reason:{ kind:'error' } })
    }finally{if(runtime)await runtime.ctx.fiber.dispose();clean()}
  })
  it('switches on a native SERVER error even when its HTTP status was discarded',async()=>{
    const clean=fixture();let runtime:Awaited<ReturnType<typeof run>>|undefined
    try{
      runtime=await run([[{ type:'finish',reason:{ kind:'error',failure:{ code:'SERVER',message:'isolated fixture' } } }] as never,textResponse('done')])
      expect(runtime.adapter.requests.map(r=>r.model)).toEqual([lead.model,fallback.model])
      expect(runtime.agent.session.snapshotEvents().findLast(e=>e.type==='turn/end')?.data).toMatchObject({ reason:{ kind:'completed' } })
    }finally{if(runtime)await runtime.ctx.fiber.dispose();clean()}
  })
  it('rejects exhausted or stale shared quota without inventing another account',async()=>{
    let clean=fixture(0)
    try{expect(await eligibleS2Fallback(lead,new AbortController().signal)).toBeUndefined()}finally{clean()}
    clean=fixture(5,25*3600000)
    try{expect(await eligibleS2Fallback(lead,new AbortController().signal)).toBeUndefined()}finally{clean()}
  })
  it('treats an owner-confirmed uncapped local budget as available, not exhausted',async()=>{
    const clean=fixture(null)
    try{expect(await eligibleS2Fallback(lead,new AbortController().signal)).toEqual(fallback)}finally{clean()}
  })
  it('uses a live-verified owner relay when the gateway account is exhausted',async()=>{
    const clean=fixture(0)
    try{
      const root=join(process.env.HOME!,'.local/state/s2-deepseek')
      mkdirSync(root,{ recursive:true })
      const relay={ provider:'s2-freellm',model:'auto' }
      writeFileSync(join(root,'owner-route-probes.json'),JSON.stringify({ routes:[{ ...relay,toolCallVerified:true,exitCode:0,selectionVerified:true,verifiedAt:Date.now()/1000 }] }))
      expect(await eligibleS2Fallback(lead,new AbortController().signal)).toEqual(relay)
      expect(await eligibleS2Fallback(lead,new AbortController().signal,new Set(['s2-freellm/auto']))).toBeUndefined()
      expect(await eligibleS2Fallback(lead,new AbortController().signal,new Set(),200000)).toBeUndefined()
    }finally{clean()}
  })
  it('switches exactly once at a real no-progress result and resumes native inference',async()=>{
    const clean=fixture();let runtime:Awaited<ReturnType<typeof run>>|undefined
    try{
      runtime=await run([toolCallResponse('r1','read',{}),toolCallResponse('r2','read',{}),textResponse('done')])
      expect(runtime.adapter.requests.map(r=>r.model)).toEqual([lead.model,lead.model,fallback.model])
      expect(runtime.agent.session.snapshotEvents().some(e=>e.type==='model/selection'&&e.data.model===fallback.model)).toBe(true)
      expect(runtime.agent.session.snapshotEvents().findLast(e=>e.type==='turn/end')?.data).toMatchObject({ reason:{ kind:'completed' } })
    }finally{if(runtime)await runtime.ctx.fiber.dispose();clean()}
  })
  it('blocks instead of switching when the shared quota is exhausted',async()=>{
    const clean=fixture(0);let runtime:Awaited<ReturnType<typeof run>>|undefined
    try{
      runtime=await run([toolCallResponse('r1','read',{}),toolCallResponse('r2','read',{}),textResponse('must not execute')])
      expect(runtime.adapter.requests).toHaveLength(2)
      expect(runtime.agent.session.snapshotEvents().findLast(e=>e.type==='turn/end')?.data).toMatchObject({ reason:{ kind:'blocked' } })
    }finally{if(runtime)await runtime.ctx.fiber.dispose();clean()}
  })
  it('switches after repeated output truncation but preserves the max-tokens evidence',async()=>{
    const clean=fixture();let runtime:Awaited<ReturnType<typeof run>>|undefined
    try{
      runtime=await run([maxTokensResponse('first'),maxTokensResponse('second'),textResponse('done')])
      expect(runtime.adapter.requests.map(r=>r.model)).toEqual([lead.model,lead.model,fallback.model])
      expect(runtime.agent.session.snapshotEvents().findLast(e=>e.type==='turn/end')?.data).toMatchObject({ reason:{ kind:'max-tokens' } })
    }finally{if(runtime)await runtime.ctx.fiber.dispose();clean()}
  })
})

it('exhausts distinct verified alternatives beyond the former two-switch limit',async()=>{
  const clean=fixture();let runtime:Awaited<ReturnType<typeof run>>|undefined
  try{
    const root=join(process.env.HOME!,'.local/state/s2-deepseek')
    mkdirSync(root,{ recursive:true })
    writeFileSync(join(root,'owner-route-probes.json'),JSON.stringify({ routes:[
      { provider:'s2-9router-harness',model:'cf/@cf/zai-org/glm-4.7-flash',toolCallVerified:true,exitCode:0,selectionVerified:true,outcome:'completed',readCalls:1,toolFailures:0,requestedModels:{ 's2-9router-harness/cf/@cf/zai-org/glm-4.7-flash':2 },reportedModels:{ '@cf/zai-org/glm-4.7-flash':2 },verifiedAt:Date.now()/1000 },
      { provider:'s2-freellm',model:'auto',toolCallVerified:true,exitCode:0,selectionVerified:true,verifiedAt:Date.now()/1000 },
    ] }))
    const fail=[{ type:'finish',reason:{ kind:'error',failure:{ code:'SERVER',message:'isolated fixture' } } }] as never
    runtime=await run([fail,fail,fail,textResponse('done')])
    expect(runtime.adapter.requests.map(r=>r.model)).toEqual([lead.model,'cf/@cf/zai-org/glm-4.7-flash','auto',fallback.model])
    expect(runtime.agent.session.snapshotEvents().findLast(e=>e.type==='turn/end')?.data).toMatchObject({ reason:{ kind:'completed' } })
  }finally{if(runtime)await runtime.ctx.fiber.dispose();clean()}
})


it('admits only fresh NVIDIA text-tool proof for the observed alias and treats both keys as one quota scope',async()=>{
  const clean=fixture(0)
  try{
    const root=join(process.env.HOME!,'.local/state/s2-deepseek/provider-acceptance');mkdirSync(root,{ recursive:true })
    const n={ provider:'s2-nvidia',model:'nvidia/nemotron-3.5-super-vl-120b-a12b' },n2={ ...n,provider:'s2-nvidia-2' }
    const row=(r:typeof n)=>({ ...r,nativeReadVerified:true,capability:'text-tools',reportedAliasObserved:true,exitCode:0,outcome:'completed',readCalls:1,toolFailures:0,verifiedAt:Date.now()/1000,requestedModels:{ [r.provider+'/'+r.model]:2 },reportedModels:{ 'private/nvidia/nemotron-3.5-super-120b-a12b':2 } })
    const save=(routes:unknown[])=>writeFileSync(join(root,'nvidia-route-probes.json'),JSON.stringify({ routes }))
    save([row(n),row(n2)])
    expect(await eligibleS2Fallback(lead,new AbortController().signal,new Set(),0,true)).toEqual(n)
    expect(await eligibleS2Fallback(n,new AbortController().signal,new Set(),0,true)).toBeUndefined()
    expect(s2AccountRouteKeys(n)).toEqual([n.provider+'/'+n.model,n2.provider+'/'+n2.model])
    expect(await eligibleS2Fallback(lead,new AbortController().signal,new Set(),132000)).toBeUndefined()
    save([{ ...row(n),reportedModels:{ 'unverified-model':2 } },{ ...row(n2),verifiedAt:Date.now()/1000-25*3600 }])
    expect(await eligibleS2Fallback(lead,new AbortController().signal)).toBeUndefined()
  }finally{clean()}
})


it('admits only verified direct text-tool routes, preserves unknown backend identity, and recovers across account failures',async()=>{
  const clean=fixture(0);let runtime:Awaited<ReturnType<typeof run>>|undefined
  try{
    const root=join(process.env.HOME!,'.local/state/s2-deepseek/provider-acceptance');mkdirSync(root,{ recursive:true })
    const exp={ provider:'s2-experiential',model:'deepseek-v4.1-flash' },abl={ provider:'s2-abliteration',model:'abliterated-model-large-flash' }
    const row=(r:typeof exp)=>({ ...r,toolCallVerified:true,selectionVerified:true,exitCode:0,outcome:'completed',readCalls:1,toolFailures:0,verifiedAt:Date.now()/1000,requestedModels:{ [r.provider+'/'+r.model]:2 },reportedModels:{ unreported:2 } })
    const save=(routes:unknown[])=>writeFileSync(join(root,'direct-route-probes.json'),JSON.stringify({ routes }))
    save([row(exp),row(abl)])
    expect(await eligibleS2Fallback(lead,new AbortController().signal,new Set(),0,true)).toEqual(exp)
    expect(await eligibleS2Fallback(exp,new AbortController().signal,new Set(),0,true)).toEqual(abl)
    expect(await eligibleS2Fallback(lead,new AbortController().signal,new Set(),132000)).toBeUndefined()
    const fail=[{ type:'finish',reason:{ kind:'error',failure:{ code:'RATE_LIMIT',message:'fixture account limit' } } }] as never
    runtime=await run([fail,fail,toolCallResponse('read-fixture','read',{}),textResponse('done')])
    expect(runtime.adapter.requests.map(r=>r.model)).toEqual([lead.model,exp.model,abl.model,abl.model])
    expect(runtime.agent.session.snapshotEvents().findLast(e=>e.type==='turn/end')?.data).toMatchObject({ reason:{ kind:'completed' } })
    save([{ ...row(exp),reportedModels:{ unexpected:2 } },{ ...row(abl),verifiedAt:Date.now()/1000-25*3600 }])
    expect(await eligibleS2Fallback(lead,new AbortController().signal)).toBeUndefined()
    save([{ ...row(exp),requestedModels:{ [exp.provider+'/'+exp.model]:1,unexpected:1 } },{ ...row(abl),selectionVerified:false }])
    expect(await eligibleS2Fallback(lead,new AbortController().signal)).toBeUndefined()
  }finally{if(runtime)await runtime.ctx.fiber.dispose();clean()}
})


it('admits exact verified coding relay models, excludes mixed combos and shares account scope',async()=>{
  const clean=fixture(0)
  try{
    const root=join(process.env.HOME!,'.local/state/s2-deepseek');mkdirSync(root,{ recursive:true })
    const glm={ provider:'s2-9router-harness',model:'cf/@cf/zai-org/glm-4.7-flash' },qwen={ provider:'s2-9router',model:'cf/@cf/qwen/qwen3.8-27b' }
    const row=(r:typeof glm)=>({ ...r,toolCallVerified:true,selectionVerified:true,exitCode:0,outcome:'completed',readCalls:1,toolFailures:0,verifiedAt:Date.now()/1000,requestedModels:{ [r.provider+'/'+r.model]:2 },reportedModels:{ [r.model.slice(3)]:2 } })
    const combo={ provider:'s2-9router',model:'combo1',toolCallVerified:true,exitCode:0,selectionVerified:true,verifiedAt:Date.now()/1000 }
    const save=(routes:unknown[])=>writeFileSync(join(root,'owner-route-probes.json'),JSON.stringify({ routes }))
    save([row(glm),row(qwen),combo])
    expect(await eligibleS2Fallback(lead,new AbortController().signal,new Set(),0,true)).toEqual(glm)
    expect(await eligibleS2Fallback(glm,new AbortController().signal,new Set(),0,true)).toBeUndefined()
    expect(await eligibleS2Fallback(lead,new AbortController().signal,new Set(),32769)).toBeUndefined()
    save([{ ...row(glm),reportedModels:{ unexpected:2 } },row(qwen),combo])
    expect(await eligibleS2Fallback(lead,new AbortController().signal)).toEqual(qwen)
    save([combo,{ ...row(qwen),verifiedAt:Date.now()/1000-25*3600 }])
    expect(await eligibleS2Fallback(lead,new AbortController().signal)).toBeUndefined()
  }finally{clean()}
})


it('retries the smaller verified route only when context recovery reports a reduced budget',async()=>{
  const clean=fixture(0);let runtime:Awaited<ReturnType<typeof run>>|undefined
  try{
    const root=join(process.env.HOME!,'.local/state/s2-deepseek');mkdirSync(root,{ recursive:true })
    const relay={ provider:'s2-9router-harness',model:'cf/@cf/zai-org/glm-4.7-flash' }
    writeFileSync(join(root,'owner-route-probes.json'),JSON.stringify({ routes:[{ ...relay,toolCallVerified:true,selectionVerified:true,exitCode:0,outcome:'completed',readCalls:1,toolFailures:0,verifiedAt:Date.now()/1000,requestedModels:{ [relay.provider+'/'+relay.model]:2 },reportedModels:{ '@cf/zai-org/glm-4.7-flash':2 } }] }))
    const first=toolCallResponse('first','read',{}).map(c=>c.type==='usage'?{ ...c,usage:{ inputTokens:100000,outputTokens:5 } }:c)
    const fail=[{ type:'finish',reason:{ kind:'error',failure:{ code:'SERVER',message:'isolated fixture' } } }] as never
    const recover=vi.fn(async()=>24000)
    runtime=await run([first,fail,textResponse('done')],2,1,(ctx)=>{ctx.on('agent/s2-fallback-context',recover)})
    expect(recover).toHaveBeenCalledTimes(1)
    expect(runtime.adapter.requests.map(r=>r.model)).toEqual([lead.model,lead.model,relay.model])
    expect(runtime.agent.session.snapshotEvents().findLast(e=>e.type==='turn/end')?.data).toMatchObject({ reason:{ kind:'completed' } })
  }finally{if(runtime)await runtime.ctx.fiber.dispose();clean()}
})


it('routes fresh verified images before inference and does not downgrade visual history on account failure',async()=>{
  const clean=fixture(5);let runtime:Awaited<ReturnType<typeof run>>|undefined
  try{
    const root=join(process.env.HOME!,'.local/state/s2-deepseek/provider-acceptance');mkdirSync(root,{ recursive:true })
    const n={ provider:'s2-nvidia',model:'nvidia/nemotron-3.5-super-vl-120b-a12b' },n2={ ...n,provider:'s2-nvidia-2' }
    const row=(r:typeof n)=>({ ...r,visionVerified:true,journalVerified:true,identifierCorrect:true,exitCode:0,outcome:'completed',imageCalls:1,imageResults:1,totalCalls:1,toolFailures:0,verifiedAt:Date.now()/1000,requestedModels:{ [r.provider+'/'+r.model]:2 },reportedModels:{ 'private/nvidia/nemotron-3.5-super-120b-a12b':2 } })
    const save=(routes:unknown[])=>writeFileSync(join(root,'nvidia-vision-probes.json'),JSON.stringify({ routes }))
    save([row(n),row(n2)])
    expect(eligibleS2Vision(lead)).toEqual(n)
    expect(eligibleS2Vision(n,new Set(),0,true)).toBeUndefined()
    expect(eligibleS2Vision(n,new Set())).toEqual(n2)
    expect(eligibleS2Vision(lead,new Set(),132000)).toBeUndefined()
    save([{ ...row(n),verifiedAt:Date.now()/1000-25*3600 },{ ...row(n2),identifierCorrect:false }])
    expect(eligibleS2Vision(lead)).toBeUndefined()
    save([row(n),row(n2)])
    runtime=await run([[{ type:'finish',reason:{ kind:'error',failure:{ code:'RATE_LIMIT',message:'fixture account limit' } } }] as never],2,1,undefined,true)
    expect(runtime.adapter.requests.map(r=>r.provider)).toEqual([n.provider])
    expect(runtime.adapter.requests[0]?.messages.some(m=>m.content.some(b=>b.type==='image'))).toBe(true)
    expect(runtime.agent.session.snapshotEvents().findLast(e=>e.type==='turn/end')?.data).toMatchObject({ reason:{ kind:'error' } })
  }finally{if(runtime)await runtime.ctx.fiber.dispose();clean()}
})
