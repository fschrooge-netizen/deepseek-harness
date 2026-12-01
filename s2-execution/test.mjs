import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import readline from 'node:readline';
import path from 'node:path';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const dir=path.dirname(fileURLToPath(import.meta.url));
const c=spawn(process.execPath,[path.join(dir,'server.mjs')],{stdio:['pipe','pipe','pipe'],windowsHide:true});
const lines=readline.createInterface({input:c.stdout});
let seq=0;const pending=new Map();
lines.on('line',l=>{const x=JSON.parse(l);pending.get(x.id)?.(x);pending.delete(x.id)});
function rpc(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;const t=setTimeout(()=>{pending.delete(id);reject(Error('Timeout '+method))},60000);pending.set(id,x=>{clearTimeout(t);if(x.error)reject(Error(x.error.message));else resolve(x.result)});c.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n')})}
const call=async(name,args={},fail=false)=>{const x=await rpc('tools/call',{name,arguments:args});assert.equal(!!x.isError,fail,x.content?.[0]?.text);return fail?x.content[0].text:JSON.parse(x.content[0].text)};
try{
 assert.equal((await rpc('initialize',{protocolVersion:'2025-11-25'})).serverInfo.name,'s2-execution');
 const listed=await rpc('tools/list');assert(listed.tools.length>=11);console.log('MCP tool listing PASS: '+listed.tools.length);
 const id='smoke-'+randomUUID().slice(0,8);
 const cp=await call('checkpoint',{job:id,revision:0,state:'running',objective:'Synthetic tool smoke test',remaining:['Verify result'],evidence:[]});assert.equal(cp.revision,1);
 assert.equal((await call('job_status',{job:id})).revision,1);
 await call('checkpoint',{job:id,revision:0,state:'complete',objective:'Invalid stale revision',remaining:[],evidence:['x']},true);
 await call('checkpoint',{job:id,revision:1,state:'complete',objective:'Invalid completion',remaining:['not done'],evidence:[]},true);
 await call('checkpoint',{job:id,revision:1,state:'complete',objective:'Synthetic tool smoke test',remaining:[],evidence:['Verified checkpoint read and negative cases']});console.log('Checkpoint and invalid completion gates PASS');
 const doc=await call('document_create',{name:id,title:'S2 synthetic proposal test',sections:[{heading:'Scope',body:'This is a synthetic test document.\n- Verify local output.'}]});assert(fs.existsSync(doc.path)&&doc.validated);console.log('DOCX generation and reopen PASS: '+doc.bytes+' bytes');
 const pdf=await call('pdf_create',{name:id,title:'S2 synthetic PDF test',sections:[{heading:'Scope',body:'Verify local PDF output.'}]});assert(fs.existsSync(pdf.path)&&pdf.validated);console.log('PDF generation and reopen PASS: '+pdf.bytes+' bytes');
 const w={name:'Synthetic manual workflow',nodes:[{name:'Manual Trigger',type:'n8n-nodes-base.manualTrigger',typeVersion:1,position:[0,0],parameters:{}}],connections:{},settings:{}};
 const draft=await call('n8n_draft',{name:id,workflow:w});assert.equal(JSON.parse(fs.readFileSync(draft.path,'utf8')).active,false);console.log('n8n inactive draft PASS');
 await call('n8n_draft',{name:id,workflow:{...w,connections:{Missing:{main:[]}}}},true);
 const plugin=await call('plugin_scaffold',{name:id,description:'Synthetic test; not active'});assert.equal(plugin.activated,false);assert.equal(plugin.syntax,'PASS');console.log('Plugin scaffold PASS');
 const cap=await call('capabilities');console.log('Connectivity '+JSON.stringify(Object.fromEntries(Object.entries(cap.services).map(([k,v])=>[k,{reachable:v.reachable,http:v.http}]))));
 console.log('Credential state (no values): '+JSON.stringify({n8n:cap.n8nCredentialConfigured,media:cap.mediaCredentialConfigured}));
 console.log('All local smoke tests PASS. No external generation or workflow activation performed.');
}catch(e){console.error(e);process.exitCode=1}finally{c.stdin.end();lines.close();c.kill()}
