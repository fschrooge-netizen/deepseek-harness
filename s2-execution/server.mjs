// S2 execution tools: local stdio MCP bridge. No automatic activation of generated code.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import readline from 'node:readline';
const run=promisify(execFile);
const root=path.join(process.env.USERPROFILE||process.env.HOME,'.dsh','s2-execution');
const here=path.dirname(fileURLToPath(import.meta.url));
const n8n='https://automation.s2tech.co.za/api/v1';
const media='https://ai.s2tech.co.za/v1';
const endpoints={freellm:'https://ai.s2tech.co.za/freellm/v1/models',router:'http://127.0.0.1:20128/v1/models',ollama:'http://127.0.0.1:11434/v1/models',n8n:'https://automation.s2tech.co.za/healthz',media:'https://ai.s2tech.co.za/health'};
const err=m=>{throw Error(m)};
const text=(v,max=16000)=>{if(typeof v!=='string'||!v.trim()||v.length>max)err('Invalid text length');return v};
const slug=v=>{if(typeof v!=='string'||!/^[a-z0-9][a-z0-9-]{0,70}$/.test(v)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(v))err('Invalid name');return v};
const obj=v=>{if(!v||typeof v!=='object'||Array.isArray(v))err('Expected object');return v};
const folder=(type,id)=>{const d=path.join(root,type,slug(id));fs.mkdirSync(d,{recursive:true});return d};
const json=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const getJSON=async(url,init={},timeout=8000)=>{const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(timeout)});if(!r.ok)err('HTTP '+r.status+'; no automatic mutation retry');return r.json()};
function key(name){const k=process.env[name];if(!k)err(name+' not configured in the MCP launch environment');return k}
function nHeaders(){return {'X-N8N-API-KEY':key('N8N_API_KEY'),'Content-Type':'application/json'}}
function mediaHeaders(){return {Authorization:'Bearer '+key('CAPTAIN_GATEWAY_SERVICE_KEY'),'Content-Type':'application/json'}}
import {credentialRegistry} from './credential-registry.mjs';
import {S2JobSupervisor} from './supervisor.mjs';

const defs=[];
function tool(name,description,properties,required,fn){defs.push({name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},fn})}
const str={type:'string'},int={type:'integer'},anyObj={type:'object'};
tool('capabilities','Read-only connectivity inventory. A reachable endpoint does not prove authenticated inference, zero cost, or model capability.',{},[],async()=>{
 const out={};
 await Promise.all(Object.entries(endpoints).map(async([k,u])=>{try{const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(5000)});out[k]={http:r.status,reachable:true,authenticated:false};if(k==='router'||k==='ollama'){if(r.ok){const j=await r.json();out[k].models=(j.data||[]).map(x=>x.id).slice(0,100)}}}catch(e){out[k]={reachable:false,error:e.name}}}));
 return {services:out,n8nCredentialConfigured:!!process.env.N8N_API_KEY,mediaCredentialConfigured:!!process.env.CAPTAIN_GATEWAY_SERVICE_KEY,policy:'Online FreeLLM first; 9Router only approved free routes; local last. No automatic paid fallback.'};
});
tool('checkpoint','Append a durable, revision-checked job checkpoint. Store non-secret status, acceptance criteria, and evidence only. Use native Goal mode for continuation.',{job:str,revision:int,state:{enum:['planned','running','blocked','complete']},objective:str,remaining:{type:'array',items:str},evidence:{type:'array',items:str}},['job','revision','state','objective','remaining','evidence'],async a=>{
 const supervisor=new S2JobSupervisor(slug(a.job),{root});
 return supervisor.save(a.state,a.objective,a.remaining,a.evidence,a.revision);
});
tool('job_status','Read latest durable job checkpoint.',{job:str},['job'],async a=>
 new S2JobSupervisor(slug(a.job),{root}).load());
tool('release_evidence','Read an actual exact-commit native deployment receipt. Does not prove project or functional completion.',{project:str,commit:str,path:str},['project','commit','path'],async a=>{
 try {
  const result=await run('python3',[path.join(here,'performance-evidence.py'),'receipt',a.project,a.commit,a.path],{timeout:10000,maxBuffer:65536});
  return JSON.parse(result.stdout);
 } catch {err('Native release evidence unavailable or invalid');}
});
tool('document_create','Create a real editable DOCX proposal/report locally from supplied title and sections. Validates the output by reopening it.',{name:str,title:str,sections:{type:'array',items:{type:'object',properties:{heading:str,body:str},required:['heading','body'],additionalProperties:false}}},['name','title','sections'],async a=>{
 if(!Array.isArray(a.sections)||!a.sections.length||a.sections.length>80)err('Invalid sections');
 const d=folder('artifacts',slug(a.name)+'-'+randomUUID().slice(0,8));
 const spec={title:text(a.title,300),sections:a.sections.map(s=>({heading:text(s.heading,300),body:text(s.body,24000)}))};
 const input=path.join(d,'content.json'),out=path.join(d,a.name+'.docx');json(input,spec);
 await run('python',[path.join(here,'document.py'),input,out],{timeout:45000,windowsHide:true,maxBuffer:4096});
 if(!fs.existsSync(out)||fs.statSync(out).size<1000)err('No valid DOCX produced');
 return {path:out,bytes:fs.statSync(out).size,validated:true};
});
tool('pdf_create','Create a paginated local PDF proposal/report from supplied sections; reopens and checks the actual PDF.',{name:str,title:str,sections:{type:'array',items:{type:'object',properties:{heading:str,body:str},required:['heading','body'],additionalProperties:false}}},['name','title','sections'],async a=>{
 if(!Array.isArray(a.sections)||!a.sections.length||a.sections.length>80)err('Invalid sections');
 const d=folder('artifacts',slug(a.name)+'-'+randomUUID().slice(0,8));
 const spec={title:text(a.title,300),sections:a.sections.map(s=>({heading:text(s.heading,300),body:text(s.body,24000)}))};
 const input=path.join(d,'content.json'),out=path.join(d,a.name+'.pdf');json(input,spec);
 await run('python',[path.join(here,'pdf.py'),input,out],{timeout:45000,windowsHide:true,maxBuffer:4096});
 if(!fs.existsSync(out)||fs.statSync(out).size<500)err('No valid PDF produced');
 return {path:out,bytes:fs.statSync(out).size,validated:true};
});
function workflow(a){
 const w=obj(a.workflow);if(typeof w.name!=='string'||!Array.isArray(w.nodes)||!w.nodes.length||w.nodes.length>100||!w.connections||Array.isArray(w.connections))err('Invalid n8n workflow structure');
 const names=new Set();for(const n of w.nodes){obj(n);text(n.name,200);text(n.type,200);if(names.has(n.name))err('Duplicate node name');names.add(n.name);if(n.credentials)err('Attach credentials in authorized n8n UI, not draft JSON');}
 for(const [from,ports] of Object.entries(w.connections)){if(!names.has(from))err('Connection source missing');for(const groups of Object.values(obj(ports))){if(!Array.isArray(groups))err('Invalid connection group');for(const group of groups){if(!Array.isArray(group))err('Invalid edge group');for(const edge of group)if(!names.has(edge.node))err('Connection target missing');}}}
 return {name:w.name,nodes:w.nodes,connections:w.connections,settings:w.settings||{}};
}
tool('n8n_draft','Validate and write an inactive n8n workflow JSON locally; never activates it.',{name:str,workflow:anyObj},['name','workflow'],async a=>{
 const d=folder('workflows',slug(a.name)+'-'+randomUUID().slice(0,8)),f=path.join(d,a.name+'.json');json(f,{...workflow(a),active:false});return {path:f,active:false,validated:'structure-only'};
});
tool('n8n_list','Read existing n8n workflow names, IDs and active state with an already configured key; no mutation.',{},[],async()=>{
 const j=await getJSON(n8n+'/workflows?limit=100',{headers:nHeaders()});return {data:(j.data||[]).map(w=>({id:w.id,name:w.name,active:w.active})),hasMore:!!j.nextCursor};
});
tool('n8n_create_inactive','Create a structurally validated inactive workflow in the existing n8n instance. Only invoke for an authorized workflow creation request; does not activate or execute.',{workflow:anyObj},['workflow'],async a=>{
 const w=workflow(a);const j=await getJSON(n8n+'/workflows',{method:'POST',headers:nHeaders(),body:JSON.stringify(w)},15000);
 if(j.active!==false)err('Unexpected workflow state; inspect in n8n. Do not resubmit.');return {id:j.id,name:j.name,active:false};
});
async function ready(kind){
 const [s,h]=await Promise.all([getJSON(media+'/control/status',{headers:mediaHeaders()}),getJSON('https://ai.s2tech.co.za/health')]);
 if(s.spend_policy?.max_external_spend_zar!==0&&s.max_external_spend_zar!==0)err('Gateway zero-spend policy not verified');
 const policy=h.spend_policy||{};if(policy.max_external_spend_zar!==0||policy.paid_models_allowed!==false||policy.unknown_pricing_allowed!==false)err('Gateway R0 health policy not verified');
 const status=kind==='video'?h.video:h.image;const chain=status?.generation_chain;
 if(!Array.isArray(chain)||!chain.some(v=>v.configured===true&&v.r0_allowed===true))err('No configured R0 media provider');
 if(kind==='video'&&(status.worker_base_url_configured!==true||status.paid_fallback_enabled!==false))err('No verified R0 video worker');
 return {ready:true,kind,providers:chain.filter(v=>v.configured===true&&v.r0_allowed===true).map(v=>v.provider||v.name||v.id||'configured')};
}
tool('media_ready','Check authenticated S2 gateway readiness and explicit R0 image/video policy before rendering.',{kind:{enum:['image','video']}},['kind'],a=>ready(a.kind));
tool('image_generate','Submit one authorized R0 image generation through the existing S2 gateway. Save and validate actual image bytes. No retry after submission.',{name:str,prompt:str},['name','prompt'],async a=>{
 await ready('image');const j=await getJSON(media+'/images/generations',{method:'POST',headers:mediaHeaders(),body:JSON.stringify({model:'image-generate',prompt:text(a.prompt,3000),n:1})},90000);
 const d=j.data?.[0],m=j._s2tech;if(m?.r0_allowed!==true||typeof d?.b64_json!=='string'||d.b64_json.length>12000000)err('No verified R0 image');
 const b=Buffer.from(d.b64_json,'base64');let ext;
 if(d.mime_type==='image/png'&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))ext='png';
 else if(d.mime_type==='image/jpeg'&&b[0]===255&&b[1]===216&&b[2]===255)ext='jpg';
 else if(d.mime_type==='image/webp'&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')ext='webp';
 else err('Image signature invalid');
 const f=path.join(folder('artifacts',slug(a.name)+'-'+randomUUID().slice(0,8)),a.name+'.'+ext);fs.writeFileSync(f,b,{flag:'wx'});return {path:f,bytes:b.length,provider:m.provider,model:m.model};
});
const videoId=v=>{if(typeof v!=='string'||!/^[A-Za-z0-9_-]{12,100}$/.test(v))err('Invalid video job ID');return v};
tool('video_submit','Submit one authorized asynchronous R0 video job and persist the real receipt. Never resubmit automatically.',{prompt:str},['prompt'],async a=>{
 await ready('video');const j=await getJSON(media+'/videos/generations',{method:'POST',headers:mediaHeaders(),body:JSON.stringify({model:'video-wan22',prompt:text(a.prompt,3000),async:true,n:1})},25000);
 if(j._s2tech?.r0_allowed!==true||j._s2tech?.paid_fallback_enabled!==false)err('No verified R0 video receipt');
 const id=videoId(j.id),f=path.join(folder('video',randomUUID().slice(0,12)),'receipt.json');const v={id,provider:j._s2tech.provider,model:j._s2tech.model,receipt:f};json(f,v);return v;
});
tool('video_status','Poll an existing video job by receipt ID without resubmitting.',{id:str},['id'],async a=>{
 const id=videoId(a.id),j=await getJSON(media+'/videos/jobs/'+encodeURIComponent(id),{headers:mediaHeaders()},12000);if(j.id!==id||j._s2tech?.r0_allowed!==true||j._s2tech?.paid_fallback_enabled!==false)err('Invalid R0 video status');return {id,status:j.status,progress:j.progress,hasOutput:!!j.output};
});
tool('video_download','Save an existing completed authorized R0 video as MP4. Validates job status, type, size and file signature; never submits another render.',{id:str,name:str},['id','name'],async a=>{
 const id=videoId(a.id),j=await getJSON(media+'/videos/jobs/'+encodeURIComponent(id),{headers:mediaHeaders()},12000);
 if(j.id!==id||j.status!=='completed'||!j.output||j._s2tech?.r0_allowed!==true||j._s2tech?.paid_fallback_enabled!==false)err('No completed verified R0 video');
 const r=await fetch(media+'/videos/jobs/'+encodeURIComponent(id)+'/content',{headers:mediaHeaders(),redirect:'error',signal:AbortSignal.timeout(90000)});
 if(!r.ok||!r.headers.get('content-type')?.startsWith('video/mp4')||!r.body)err('No verified MP4 response');
 const chunks=[];let total=0;for await(const c of r.body){total+=c.length;if(total>100000000)err('Video exceeds 100 MB local download bound');chunks.push(Buffer.from(c));}
 const b=Buffer.concat(chunks);if(b.length<12||b.toString('ascii',4,8)!=='ftyp')err('MP4 signature invalid');
 const f=path.join(folder('artifacts',slug(a.name)+'-'+randomUUID().slice(0,8)),a.name+'.mp4');fs.writeFileSync(f,b,{flag:'wx'});return {path:f,bytes:b.length,jobId:id};
});
tool('plugin_scaffold','Write a review-only native Cordis tool plugin template into a staged folder. Syntax validation only; never installs, activates or executes new plugin code.',{name:str,description:str},['name','description'],async a=>{
 const n=slug(a.name),d=folder('plugins',n+'-'+randomUUID().slice(0,8)),f=path.join(d,'index.mjs');
 const src="import { defineTool } from '@deepseek-ai/dsh-tools';\nexport const name = "+JSON.stringify(n)+";\nexport const inject = ['tools'];\nexport function apply(ctx) {\n  ctx.tools.register(defineTool({name: "+JSON.stringify(n.replaceAll('-','_'))+", description: "+JSON.stringify(text(a.description,1000))+", parameters: {}, output: {schema:{type:'string'}, render:(_,value)=>[{type:'text',text:value}]}, async execute(){return 'Not implemented';}}));\n}\n";
 fs.writeFileSync(f,src,{flag:'wx'});await run('node',['--check',f],{timeout:10000,windowsHide:true});return {path:f,syntax:'PASS',activated:false,implemented:false};
});
tool('list_credentials','List all registered credential references (non-secret metadata only).',{},[],async()=>credentialRegistry.listCredentials());
tool('add_credential_reference','Register a new credential reference. Does not store secrets.',{
  name:str,
  type:{enum:['API_KEY','DATABASE_PASSWORD','BEARER_TOKEN']},
  source:str,
  provider:str,
  environment:str,
  originalPath:str
},['name','type','source','provider','environment'],async a=>credentialRegistry.addCredential(a));
tool('validate_credential','Trigger a service connection check for a credential reference.',{credentialId:str},['credentialId'],async a=>credentialRegistry.validateCredential(a.credentialId));
const rl=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
const send=x=>process.stdout.write(JSON.stringify(x)+'\n');
for await(const line of rl){
 let req;try{req=JSON.parse(line)}catch{continue}
 if(req.id===undefined)continue;
 try{let result;switch(req.method){
 case 'initialize':result={protocolVersion:req.params?.protocolVersion||'2025-11-25',capabilities:{tools:{}},serverInfo:{name:'s2-execution',version:'0.1.0'}};break;
 case 'ping':result={};break;
 case 'tools/list':result={tools:defs.map(({fn,...d})=>d)};break;
 case 'tools/call':{const t=defs.find(t=>t.name===req.params?.name);if(!t)err('Unknown tool');try{const a=obj(req.params.arguments||{});for(const k of t.inputSchema.required)if(!(k in a))err('Missing '+k);for(const k of Object.keys(a))if(!(k in t.inputSchema.properties))err('Unexpected '+k);const v=await t.fn(a);result={content:[{type:'text',text:JSON.stringify(v)}]}}catch(e){result={isError:true,content:[{type:'text',text:String(e.message).slice(0,400)}]}}break;}
 default:send({jsonrpc:'2.0',id:req.id,error:{code:-32601,message:'Method not found'}});continue;
 }send({jsonrpc:'2.0',id:req.id,result});}catch(e){send({jsonrpc:'2.0',id:req.id,error:{code:-32602,message:String(e.message).slice(0,200)}})}
}
