// Online-first, non-streaming inference for bounded, explicitly authorized jobs.
// A route requires explicit R0 approval. No credential contents, upstream bodies or prompts are logged.
const presets={
  freellm:{base:'https://ai.s2tech.co.za/freellm/v1',model:'auto',key:'S2_FREELLM_API_KEY',online:true},
  router:{base:'http://127.0.0.1:20128/v1',model:'s2-ai',key:'S2_9ROUTER_API_KEY',online:true},
  ollama:{base:'http://127.0.0.1:11434/v1',model:'qwen3.5:4b',online:false}
};
const capabilitySet=new Set(['text','tools','vision']);
const statusCode=n=>Number.isInteger(n)?n:0;
function failure(code,status=0,retryAfter=0){return Object.assign(new Error(code),{code,status,retryAfter})}
function validateRoute(r){
 if(!presets[r.provider])throw Error('Unsupported provider');
 if(r.r0Approved!==true)throw Error('Route requires verified R0 approval');
 if(!Array.isArray(r.capabilities)||!r.capabilities.length||r.capabilities.some(x=>!capabilitySet.has(x)))throw Error('Explicit tested capabilities required');
 if(typeof r.model!=='string'||!/^[A-Za-z0-9_.:/-]{1,160}$/.test(r.model))throw Error('Invalid model');
 if(!Number.isInteger(r.contextWindow)||r.contextWindow<1024)throw Error('Explicit context limit required');
 if(r.provider==='ollama'&&(r.capabilities.some(x=>x!=='text')||r.contextWindow>8192))throw Error('Local fallback limited to small text jobs');
 return {...presets[r.provider],...r,base:presets[r.provider].base,key:presets[r.provider].key,online:presets[r.provider].online};
}
function validMessage(m,tools){
 if(!m||typeof m!=='object')return false;
 if(Array.isArray(m.tool_calls)&&m.tool_calls.length){
  if(!tools?.length)return false;
  return m.tool_calls.every(c=>{try{return c.type==='function'&&typeof c.id==='string'&&tools.some(t=>t.function?.name===c.function?.name)&&typeof c.function.arguments==='string'&&!!JSON.parse(c.function.arguments)&&typeof JSON.parse(c.function.arguments)==='object'&&!Array.isArray(JSON.parse(c.function.arguments))}catch{return false}});
 }
 return typeof m.content==='string'&&m.content.trim().length>0;
}
export class S2CapabilityRouter {
 constructor({routes=[],transport=fetch,credentials=name=>process.env[name],timeoutMs=25000,totalBudgetMs=85000,now=Date.now}={}){
  this.routes=routes.map(validateRoute).sort((a,b)=>Number(b.online)-Number(a.online)||['freellm','router','ollama'].indexOf(a.provider)-['freellm','router','ollama'].indexOf(b.provider));
  this.transport=transport;this.credentials=credentials;this.now=now;
  this.timeoutMs=Math.max(1000,Math.min(timeoutMs,60000));this.totalBudgetMs=Math.max(1000,Math.min(totalBudgetMs,180000));
  this.cooldowns=new Map();
 }
 async route(prompt,options={}){
  if(typeof options!=='object'||options===null)throw Error('Use explicit routing options, not a local model preference');
  const messages=typeof prompt==='string'?[{role:'user',content:prompt}]:prompt;
  if(!Array.isArray(messages)||!messages.length)throw Error('Messages required');
  const tools=options.tools||[],required=new Set(['text',...(options.capabilities||[])]);
  if(tools.length)required.add('tools');
  if(messages.some(m=>Array.isArray(m.content)&&m.content.some(c=>c.type==='image_url'||c.type==='input_image')))required.add('vision');
  if([...required].some(x=>!capabilitySet.has(x)))throw Error('Unsupported inference capability; use a specialist tool');
  // Conservative bound for local input; explicit caller estimate cannot lower it.
  const serialized=JSON.stringify({messages,tools});
  const estimated=Math.max(serialized.length,Number(options.estimatedTokens)||0);
  const maxTokens=Math.max(1,Math.min(Number(options.maxTokens)||512,4096));
  const start=this.now(),trail=[];
  for(const r of this.routes){
   const id=r.provider+':'+r.model;
   if(options.signal?.aborted)throw failure('cancelled');
   if([...required].some(x=>!r.capabilities.includes(x))||estimated+maxTokens>r.contextWindow){trail.push({route:id,result:'incompatible'});continue}
   if(r.provider==='ollama'&&options.allowLocal!==true){trail.push({route:id,result:'local_not_authorized_for_task'});continue}
   if((this.cooldowns.get(id)||0)>this.now()){trail.push({route:id,result:'cooldown'});continue}
   const left=this.totalBudgetMs-(this.now()-start);if(left<=0)break;
   try{
    const key=r.key?this.credentials(r.key):null;
    if(r.key&&!key)throw failure('credential_unavailable');
    const timeout=AbortSignal.timeout(Math.min(this.timeoutMs,left));
    const signal=options.signal?AbortSignal.any([timeout,options.signal]):timeout;
    const body={model:r.model,messages,stream:false,max_tokens:maxTokens,...(tools.length?{tools}:{})};
    const res=await this.transport(r.base+'/chat/completions',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(body),signal});
    if(!res.ok){const s=statusCode(res.status),ra=Number(res.headers?.get('retry-after'));throw failure('http_'+s,s,Number.isFinite(ra)&&ra>0?Math.min(ra*1000,86400000):0)}
    const j=await res.json(),c=j.choices?.[0];
    if(!validMessage(c?.message,tools))throw failure('empty_or_invalid_completion');
    if(c.finish_reason==='length')throw failure('output_limit');
    // Do not execute any tool call here. Return response to caller for schema/authorization checks.
    return {status:'complete',provider:r.provider,model:r.model,reportedModel:typeof j.model==='string'?j.model.slice(0,160):undefined,message:c.message,finishReason:c.finish_reason,attempts:[...trail,{route:id,result:'complete'}]};
   }catch(e){
    if(options.signal?.aborted)throw failure('cancelled');
    const s=statusCode(e.status),code=typeof e.code==='string'&&/^(http_\d+|credential_unavailable|empty_or_invalid_completion|output_limit)$/.test(e.code)?e.code:e.name==='TimeoutError'||e.name==='AbortError'?'timeout':'transport_error';
    trail.push({route:id,result:code});
    const wait=s===401||s===403||s===404||s===402?3600000:s===429?(e.retryAfter||60000):code==='credential_unavailable'?60000:30000;
    this.cooldowns.set(id,this.now()+wait);
   }
  }
  return {status:'blocked',reason:'no_eligible_route_completed',attempts:trail};
 }
}
