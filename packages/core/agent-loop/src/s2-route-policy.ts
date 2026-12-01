/** S2 owner-confirmed no-billing inference eligibility and bounded route selection. */
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { ModelSelection } from '@deepseek-ai/dsh-agent'

const gateway='s2-r0-gateway'
const nvidiaModel='nvidia/nemotron-3.5-super-vl-120b-a12b'
const nvidiaReportedAlias='private/nvidia/nemotron-3.5-super-120b-a12b'
const candidates: readonly (ModelSelection & { contextWindow:number;scope:string;sourceOnly?:boolean })[] = [
  { provider:gateway,model:'s2-free-lead',contextWindow:131072,scope:'gateway:openrouter' },
  { provider:'s2-nvidia',model:nvidiaModel,contextWindow:131072,scope:'direct:nvidia' },
  { provider:'s2-nvidia-2',model:nvidiaModel,contextWindow:131072,scope:'direct:nvidia' },
  { provider:'s2-experiential',model:'deepseek-v4.1-flash',contextWindow:131072,scope:'direct:experiential' },
  { provider:'s2-abliteration',model:'abliterated-model-large-flash',contextWindow:131072,scope:'direct:abliteration' },
  { provider:gateway,model:'s2-coding-gemini',contextWindow:131072,scope:'gateway:gemini' },
  { provider:'s2-9router-harness',model:'cf/@cf/zai-org/glm-4.7-flash',contextWindow:32768,scope:'relay:9router' },
  { provider:'s2-9router',model:'cf/@cf/qwen/qwen3.8-27b',contextWindow:32768,scope:'relay:9router' },
  // Shared mixed-purpose combinations remain manually selectable, not coding fallback destinations.
  { provider:'s2-9router',model:'combo1',contextWindow:131072,scope:'relay:9router',sourceOnly:true },
  { provider:'s2-9router',model:'s2-ai',contextWindow:131072,scope:'relay:9router',sourceOnly:true },
  { provider:'s2-9router-harness',model:'s2-ai',contextWindow:131072,scope:'relay:9router',sourceOnly:true },
  { provider:'s2-9router-harness',model:'combo1',contextWindow:131072,scope:'relay:9router',sourceOnly:true },
  { provider:'s2-freellm',model:'auto',contextWindow:131072,scope:'relay:freellm' },
  { provider:gateway,model:'s2-free-fallback',contextWindow:131072,scope:'gateway:openrouter' },
  { provider:gateway,model:'s2-coding-groq',contextWindow:65536,scope:'gateway:groq' },
  { provider:gateway,model:'s2-coding-cerebras',contextWindow:32768,scope:'gateway:cerebras' },
  { provider:'s2-9router',model:'oc/deepseek-v4.1-flash-free',contextWindow:32768,scope:'relay:9router' },
]
const explicit:Record<string,string>={
  's2-free-lead':'nvidia/nemotron-3-ultra-550b-a55b:free',
  's2-free-fallback':'nvidia/nemotron-3.5-lightning:free',
}
export const s2RouteKey=(route:Readonly<ModelSelection>)=>route.provider+'/'+route.model
export function s2AccountRouteKeys(current:Readonly<ModelSelection>):string[]{
  const scope=candidates.find(r=>s2RouteKey(r)===s2RouteKey(current))?.scope
  return scope?candidates.filter(r=>r.scope===scope).map(s2RouteKey):[s2RouteKey(current)]
}
const fresh=(at:number)=>Number.isFinite(at)&&Date.now()-at>=0&&Date.now()-at<=24*60*60*1000
const remaining=(n:unknown)=>n===null||(typeof n==='number'&&n>0)
/** pi-ai can preserve a classified code while losing the numeric HTTP status. */
export function s2RouteFailure(failure:{ code:string;status?:number;message?:string }, current?:Readonly<ModelSelection>):'account'|'transient'|undefined {
  // A structured gateway preflight refusal names the unavailable account.
  // Never retry a sibling alias on that account in this turn, even if its
  // circuit happens to close between the failed request and quota inspection.
  if(current?.provider===gateway&&['SERVER','RATE_LIMIT'].includes(failure.code)){
    const route=candidates.find(r=>s2RouteKey(r)===s2RouteKey(current))
    const match=/^(?:503|429) (\{[\s\S]*\})$/.exec(failure.message?.trim()??'')
    if(route&&match?.[1]){
      try{
        const detail=JSON.parse(match[1]).detail
        const provider=route.scope.slice('gateway:'.length)
        if(detail?.message==='No configured AI provider is currently available.'
          &&Array.isArray(detail.upstream_failures)&&detail.upstream_failures.length===0
          &&Array.isArray(detail.attempts)&&detail.attempts.length===1
          &&[provider+': circuit open',provider+': local quota ledger exhausted'].includes(detail.attempts[0]))return 'account'
      }catch{/* Preserve the normal classified failure policy for ambiguous text. */}
    }
  }
  if(['AUTH','INVALID_CREDENTIAL','MISSING_CREDENTIAL','ACCOUNT_QUOTA','QUOTA','RATE_LIMIT'].includes(failure.code)
    || [401,402,403,429].includes(failure.status??0))return 'account'
  if(['SERVER','TIMEOUT','TRANSPORT','STREAM_CLOSED','EMPTY_RESPONSE','MALFORMED_RESPONSE'].includes(failure.code)
    || [408,500,502,503,504].includes(failure.status??0))return 'transient'
  return undefined
}
interface ProbeRow {
  provider?: string
  model?: string
  alias?: string
  http?: number
  reportedModel?: string
  toolCallVerified?: boolean
  selectionVerified?: boolean
  nativeReadVerified?: boolean
  visionVerified?: boolean
  journalVerified?: boolean
  identifierCorrect?: boolean
  reportedAliasObserved?: boolean
  capability?: string
  exitCode?: number
  outcome?: string
  imageCalls?: number
  totalCalls?: number
  imageResults?: number
  readCalls?: number
  toolFailures?: number
  verifiedAt?: number | string
  requestedModels?: Record<string, number>
  reportedModels?: Record<string, number>
}
interface ProbeFile { routes?: ProbeRow[]; verifiedAt?: string }
interface QuotaCounter { daily_remaining?: number | null; minute_remaining?: number | null }
interface GatewayQuota {
  paid_models_allowed?: boolean
  coding_routes?: { alias: string; model: string; account_scope: string; local_fallback: boolean; provider?: string }[]
  providers?: Record<string, QuotaCounter & { configured?: boolean; r0_allowed?: boolean; circuit_open?: boolean }>
  client?: QuotaCounter
}
interface ClientFile {
  clients?: Record<string, { key?: unknown }>
  's2-dsh-runtime'?: { key?: unknown }
}
function readJson<T>(path:string):T | undefined {
  try{return JSON.parse(readFileSync(path,'utf8')) as T}catch{return undefined}
}

/** Image-specific admission; a text-tool receipt cannot establish vision. */
export function eligibleS2Vision(
  current:Readonly<ModelSelection>|undefined, excluded:ReadonlySet<string>=new Set(),
  minContextTokens=0, excludeCurrentScope=false,
):ModelSelection|undefined {
  const proof=readJson<ProbeFile>(join(homedir(),'.local/state/s2-deepseek/provider-acceptance/nvidia-vision-probes.json'))
  const rows=Array.isArray(proof?.routes)?proof.routes:[]
  const currentKey=current&&s2RouteKey(current)
  const scope=current&&candidates.find(r=>s2RouteKey(r)===currentKey)?.scope
  for(const route of candidates){
    const key=s2RouteKey(route)
    if(route.scope!=='direct:nvidia'
      || route.sourceOnly
      || key===currentKey
      || excluded.has(key)
      || route.contextWindow<minContextTokens
      || (excludeCurrentScope && route.scope===scope))continue
    if(rows.some(r=>r.provider===route.provider
      && r.model===route.model
      && r.visionVerified===true
      && r.journalVerified===true
      && r.identifierCorrect===true
      && r.exitCode===0
      && r.outcome==='completed'
      && r.imageCalls===1
      && r.totalCalls===1
      && r.imageResults===1
      && r.toolFailures===0
      && fresh(Number(r.verifiedAt)*1000)
      && Object.keys(r.requestedModels??{}).length===1
      && r.requestedModels?.[key]===2
      && Object.keys(r.reportedModels??{}).length===1
      && r.reportedModels?.[nvidiaReportedAlias]===2))return { provider:route.provider,model:route.model }
  }
  return undefined
}

/** Relay routes do not imply independent upstream quotas. The relays enforce
 * their own upstream limits; the central ledger covers only gateway requests. */
export async function eligibleS2Fallback(
  current: Readonly<ModelSelection>|undefined, signal: AbortSignal, excluded:ReadonlySet<string>=new Set(),
  minContextTokens=0, excludeCurrentScope=false,
): Promise<ModelSelection|undefined> {
  if(!current||signal.aborted)return undefined
  const currentKey=s2RouteKey(current)
  const currentRoute=candidates.find(r=>s2RouteKey(r)===currentKey)
  if(!currentRoute)return undefined
  const root=join(homedir(),'.config/s2-ai-gateway')
  const legacy=readJson<ProbeFile>(join(root,'dsh-route-probes.json'))
  const owner=readJson<ProbeFile>(join(homedir(),'.local/state/s2-deepseek/owner-route-probes.json'))
  const ownerRows=Array.isArray(owner?.routes)?owner.routes:[]
  const nvidia=readJson<ProbeFile>(join(homedir(),'.local/state/s2-deepseek/provider-acceptance/nvidia-route-probes.json'))
  const nvidiaRows=Array.isArray(nvidia?.routes)?nvidia.routes:[]
  const direct=readJson<ProbeFile>(join(homedir(),'.local/state/s2-deepseek/provider-acceptance/direct-route-probes.json'))
  const directRows=Array.isArray(direct?.routes)?direct.routes:[]
  const legacyRows=Array.isArray(legacy?.routes)&&fresh(Date.parse(legacy.verifiedAt ?? ''))?legacy.routes:[]
  const verified=(route:typeof candidates[number], actual?:string)=>{
    if(route.provider===gateway
      && explicit[route.model]
      && legacyRows.some(r=>r.alias===route.model
      && r.http===200
      && r.toolCallVerified===true
      && r.reportedModel===explicit[route.model]))return true
    return ownerRows.some(r=>r.provider===route.provider
      && r.model===route.model
      && r.toolCallVerified===true
      && r.exitCode===0
      && fresh(Number(r.verifiedAt)*1000)
      &&(r.selectionVerified===true||(r.requestedModels?.[s2RouteKey(route)]??0)>0)
      &&(actual===undefined||Object.keys(r.reportedModels??{}).includes(actual)))
  }
  let q:GatewayQuota | undefined
  try{
    const data=readJson<ClientFile>(join(root,'clients.json'))
    const key=(data?.clients??data)?.['s2-dsh-runtime']?.key
    if(typeof key==='string'&&key){
      const res=await fetch('http://127.0.0.1:8788/v1/quota',{ headers:{ Authorization:'Bearer '+key },redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(3000)]) })
      if(res.ok)q=await res.json() as GatewayQuota
    }
  }catch{/* Native relay eligibility does not depend on a failed gateway. */}
  signal.throwIfAborted()
  // Prefer another route scope, not another alias on the same account.
  // Stable priority within each group preserves cache locality.
  const ordered=[...candidates.filter(r=>r.scope!==currentRoute.scope),...candidates.filter(r=>r.scope===currentRoute.scope)]
  for(const route of ordered){
    const key=s2RouteKey(route)
    if(route.sourceOnly
      || key===currentKey
      || excluded.has(key)
      || route.contextWindow<minContextTokens
      || (excludeCurrentScope && route.scope===currentRoute.scope))continue
    if(route.provider===gateway){
      const meta=q?.coding_routes?.find(r=>r.alias===route.model&&r.account_scope===route.scope&&r.local_fallback===false)
      const p=meta&&q?.providers?.[meta.provider??String(meta.account_scope).slice(8)]
      const c=q?.client
      if(q?.paid_models_allowed!==false||!meta||!p||p.configured!==true||p.r0_allowed!==true||p.circuit_open!==false)continue
      if(![p.daily_remaining,p.minute_remaining,c?.daily_remaining,c?.minute_remaining].every(remaining))continue
      if(explicit[route.model]&&meta.model!==explicit[route.model])continue
      if(!verified(route,meta.model))continue
    }else if(route.scope==='direct:nvidia'){
      // Owner-authorized NVIDIA free developer endpoint. Two keys are not
      // assumed to have separate quotas. Provider-reported alias is evidence
      // of text/tool execution only, not exact identity or visual capability.
      if(!nvidiaRows.some(r=>r.provider===route.provider
        && r.model===route.model
        && r.nativeReadVerified===true
        && r.capability==='text-tools'
        && r.reportedAliasObserved===true
        && r.exitCode===0
        && r.outcome==='completed'
        && (r.readCalls??0)>0
        && r.toolFailures===0
        && fresh(Number(r.verifiedAt)*1000)
        && (r.requestedModels?.[key]??0)>0
        && Object.keys(r.reportedModels??{}).length===1
        && (r.reportedModels?.[nvidiaReportedAlias]??0)>0))continue
    }else if(route.scope==='direct:experiential'||route.scope==='direct:abliteration'){
      // Existing owner-confirmed no-billing accounts. Admission is for the
      // verified requested text-tool route, not a claim of backend identity,
      // independent quota or vision support. Missing/changed evidence fails closed.
      if(!directRows.some(r=>r.provider===route.provider
        && r.model===route.model
        && r.toolCallVerified===true
        && r.selectionVerified===true
        && r.exitCode===0
        && r.outcome==='completed'
        && (r.readCalls??0)>0
        && r.toolFailures===0
        && fresh(Number(r.verifiedAt)*1000)
        && (r.requestedModels?.[key]??0)>0
        && Object.keys(r.requestedModels??{}).length===1
        && Object.keys(r.reportedModels??{}).length===1
        && ((r.reportedModels?.unreported??0)>0
        || (r.reportedModels?.[route.model]??0)>0)))continue
    }else if(route.scope==='relay:9router'&&route.model.startsWith('cf/')){
      const actual=route.model.slice(3)
      if(!ownerRows.some(r=>r.provider===route.provider
        && r.model===route.model
        && r.toolCallVerified===true
        && r.selectionVerified===true
        && r.exitCode===0
        && r.outcome==='completed'
        && (r.readCalls??0)>0
        && r.toolFailures===0
        && fresh(Number(r.verifiedAt)*1000)
        && (r.requestedModels?.[key]??0)>0
        && Object.keys(r.requestedModels??{}).length===1
        && Object.keys(r.reportedModels??{}).length===1
        && (r.reportedModels?.[actual]??0)>0))continue
    }else if(!verified(route))continue
    return { provider:route.provider,model:route.model }
  }
  return undefined
}
