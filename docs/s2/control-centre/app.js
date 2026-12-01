'use strict';
const $=id=>document.getElementById(id);
let token=location.hash.slice(1);
if(token){sessionStorage.setItem('s2-control-token',token);history.replaceState(null,'',location.pathname);}
else token=sessionStorage.getItem('s2-control-token')||'';
let data=null,loading=false,actionPending=false,pluginCatalog=null,captainData=null,captainLoading=false;
const openIds=new Set();
const labels={web:'Accepted web',localWeb:'Local development web',worker:'Captain worker',gateway:'AI gateway',memory:'Hindsight tunnel',routeRefresh:'Free route timer'};
const actions={
 pluginScan:['Scan compatibility','Read manifests and composed profiles using the upstream classifier; no installation or activation.','Scan compatibility'],
 fetch:['Check for updates','Fetch official upstream reference; never merge, pull into the working tree or restart.','Check upstream'],
 localBuild:['Build latest for testing','Compile current native source and start local preview. Full aggregate checks and production approval are not required. Stop the existing preview first.','Build latest for testing'],
 build:['Build candidate','Explicit native build and source check. Does not approve or activate a release.','Build candidate'],
 benchmark:['Benchmark startup','Measure real native Web UI in an isolated keyless profile, cold/warm and launcher preflight.','Benchmark startup'],
 full:['Full regression','Run the existing full test suite with a unique private receipt. Can take hours.','Run full regression'],
 repair:['Retry failed suites','Rerun the exact failed files from the recorded full-01 regression.','Run targeted repair'],
 update:['Apply update','Reviewed merge and dependency changes. Requires the completed upstream workflow.','Apply reviewed update'],
 promote:['Activate release','Separate release acceptance. No dashboard override.','Promote release']
};
function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=String(text);return x;}
function pill(v){return el('span','pill '+String(v).replace(/[^a-zA-Z_-]/g,''),v);}
function notice(msg){$('notice').hidden=!msg;$('notice').textContent=msg||'';}
async function api(path,method='GET'){
 const r=await fetch(path,{method,headers:{Authorization:'Bearer '+token},cache:'no-store'});
 const j=await r.json();if(!r.ok)throw Error(j.error||'Request failed');return j;
}
function renderRequirements(){
 if(!data)return;
 const root=$('requirements'),q=$('search').value.trim().toLowerCase(),f=$('filter').value,u=$('usability-filter').value;
 root.replaceChildren();
 const rows=data.rows.filter(r=>(f==='all'||r.status===f)&&(u==='all'||r.usability===u)&&(!q||[r.id,r.title,r.evidence,r.plan,r.what_works,r.limitations,r.workaround].join(' ').toLowerCase().includes(q)));
 for(const r of rows){
  const d=el('details','req');d.open=openIds.has(r.id);
  const s=el('summary');s.append(el('span','req-id',r.id),el('span','req-title',r.title),el('span','req-statuses'));s.lastChild.append(pill(r.status),pill(r.usability));
  const b=el('div','detail');b.append(el('p','eyebrow','WHAT WORKS NOW'),el('p','',r.what_works),el('p','eyebrow','LIMITATIONS'),el('p','',r.limitations),el('p','eyebrow','RECOMMENDED WORKAROUND'),el('p','',r.workaround),el('p','eyebrow','CURRENT EVIDENCE'),el('p','',r.evidence),el('p','eyebrow','IMPLEMENTATION PLAN'),el('pre','',r.plan));
  d.append(s,b);s.addEventListener('click',()=>{if(d.open)openIds.delete(r.id);else openIds.add(r.id);});root.append(d);
 }
 if(!rows.length)root.append(el('p','muted','No requirements match your search.'));
}
function render(){
 const d=data,c=d.counts,total=d.rows.length,pass=c.PASS||0;
 const covered=pass+(c.PARTIAL||0),usable=(d.usabilityCounts.READY||0)+(d.usabilityCounts.USABLE||0);
 function metric(value,percentId,barId,captionId,label){
  $(percentId).textContent=total?(100*value/total).toFixed(1)+'%':'—';
  $(barId).max=total||1;$(barId).value=value;
  $(captionId).textContent=value+' of '+total+' requirements '+label;
 }
 $('progress-total').textContent=total+' requirements';
 metric(covered,'coverage-percent','coverage-progress','coverage-caption','accepted or partial');
 metric(usable,'usability-percent','usability-progress','usability-caption','ready or usable');
 metric(pass,'percent','progress','acceptance-caption','formally accepted');
 $('counts').replaceChildren(...[['Accepted',pass],['Partial',c.PARTIAL||0],['Open',c.OPEN||0],['Blocked',c.BLOCKED||0]].map(([k,v])=>{const b=el('div','stat');b.append(el('strong','',v),el('span','',k));return b;}));
 $('usability-counts').replaceChildren(...['READY','USABLE','RESTRICTED','NOT READY'].map(k=>{const b=el('div','stat');b.append(el('strong','',d.usabilityCounts[k]||0),pill(k));return b;}));
 $('runtime').textContent=d.root+' · '+(d.revision||'unknown').slice(0,12);
 $('release').textContent=d.release?'Production approval present':'Local testing available';$('release').classList.toggle('approved',d.release);
 $('release-note').textContent=d.release?'Production approval is separate from your local preview.':'Open the existing runtime or build the latest source for testing. Production and Captain remain independent.';
 $('launch').disabled=!d.actions.launch.enabled||actionPending;$('launch').title=d.actions.launch.reason;$('launch').textContent=d.services.localWeb==='active'?'Open DeepSeek ↗':'Launch DeepSeek (local) ↗';$('stop-local').disabled=!d.actions.stopLocal.enabled||actionPending;$('build-local').disabled=!d.actions.localBuild.enabled||actionPending;$('build-local').title=d.actions.localBuild.reason;$('plugin-scan').disabled=!d.actions.pluginScan.enabled||actionPending;$('plugin-scan').title=d.actions.pluginScan.reason;
 $('services').replaceChildren(...Object.entries(d.services).map(([k,v])=>{const b=el('div','service');b.append(el('strong','',labels[k]||k),pill(v));return b;}));
 $('operations').replaceChildren(...Object.entries(actions).map(([k,[title,desc,label]])=>{
  const b=el('div','action'),a=d.actions[k],btn=el('button','',label);btn.disabled=!a.enabled||actionPending;btn.addEventListener('click',()=>perform(k,title));
  b.append(el('h3','',title),el('p','',desc),btn);if(a.reason)b.append(el('p','reason',a.reason));return b;
 }));
 $('job').replaceChildren(el('p','eyebrow','LAST MAINTENANCE ACTION'),el('p','',d.job.id?(d.job.action+' · '+d.job.state+' · '+(d.job.message||'')+(d.job.exit!==undefined?' · exit '+d.job.exit:'')):'No dashboard action recorded.'));
 const fields=[['Native source',d.root],['Current revision',d.revision||'Unknown'],['Fetched upstream',d.upstream||'Not fetched'],['Local / upstream commits',d.divergence||'Not measured'],['Working tree',d.dirty?'Modified / unreviewed':'No changes reported'],['Regression lock',d.locks.regression?'Busy':'Idle'],['Headless lock',d.locks.headless?'Busy':'Idle'],['Existing readiness marker',d.buildMarker?'Present (legacy revision marker)':'Missing'],['Upstream client record',d.clientRecord?'Present, not independently validated here':'Missing'],['Build receipt',(d.buildReceipt.state||'Not recorded')+(d.auditEvidence?.activation.supersedesFullBuild?' (historical; scoped changes activated afterward)':'')],['Build scope',d.buildReceipt.scope||'Previous complete-build attempt'],['Last build finished',d.buildReceipt.finished||'Not recorded'],['Build steps',(d.buildReceipt.steps||[]).map(x=>x.name+' exit '+x.exit+' ('+x.seconds+'s)').join(' · ')||'None completed'],['Verified source / artifact files',(d.buildReceipt.sourceFiles??'—')+' / '+(d.buildReceipt.artifactFiles??'—')],['Build gates',(d.buildReceipt.gates||[]).join(' · ')||'No current gate receipt'],['Startup medians',d.startup?.medians?Object.entries(d.startup.medians).map(([k,v])=>k+' '+v.toFixed(2)+'s').join(' · '):'Not yet measured'],['Release approval',d.release?'Marker present':'Hold']];
 $('build').replaceChildren(...fields.flatMap(([k,v])=>[el('div','',k),el('div','',v)]));
 $('regressions').replaceChildren(...d.regressions.map(r=>{
  const b=el('div','run'),h=el('div','row');h.append(el('strong','',r.id+' · '+r.scope),pill(r.state));b.append(h,el('p','',r.finished||r.started||''));
  for(const l of r.lanes)b.append(el('p','',[l.name,l.state,'files '+(l.reported_files??'?')+'/'+(l.expected_files??'?'),'passed '+(l.passed??'?'),'failed '+(l.failed??'?'),'skipped '+(l.skipped??'?')].join(' · ')));return b;
 }));
 $('capability-list').replaceChildren(...d.capabilities.map(([title,id,desc])=>{const r=d.rows.find(x=>x.id===id),b=el('div','cap');b.append(el('h3','',title),pill(r?r.status:'unknown'),pill(r?r.usability:'unknown'),el('p','',desc),el('p','muted',id));return b;}));
 $('route-date').textContent=d.routes.verifiedAt||'No timestamp recorded';
 $('routes').replaceChildren(...d.routes.routes.map(r=>{const b=el('div','run'),h=el('div','row');h.append(el('strong','',(r.provider||'')+' / '+(r.model||'')),pill(r.outcome||'unknown'));b.append(h,el('p','',r.toolCallVerified?'Tool call verified':'Tool call not verified'));return b;}));
 const a=d.auditEvidence;
 if(a?.available){
  $('audit-metrics').replaceChildren(...[['Events',a.metrics.events],['Tool calls',a.metrics.calls],['Exact repeats',a.metrics.exactDuplicates],['Provider retries',a.metrics.retries]].map(([k,v])=>{const b=el('div','stat');b.append(el('strong','',v??'Unknown'),el('span','',k));return b;}));
  $('audit-tokens').textContent='Reported tokens: '+Number(a.tokens.total).toLocaleString()+' · Cache-read: '+Number(a.tokens.cacheRead).toLocaleString()+' · Not billing. Baseline, not measured post-fix speedup.';
  const rows=[['Focused regression',a.focused.passed+' passed / '+a.focused.failed+' failed · '+a.focused.suites+' suites'],['Scoped host activation',a.activation.verified?'Verified artifact hashes: '+a.activation.packages+'/3':'Not verified'],['Local Web',d.services.localWeb],['Full build identity',a.activation.supersedesFullBuild?'Historical; full acceptance not rerun':'See build receipt'],['Activated at',a.activation.at||'Not recorded']];
  $('audit-activation').replaceChildren(...rows.flatMap(([k,v])=>[el('div','',k),el('div','',v)]));
  $('audit-fixes').replaceChildren(...a.fixes.map(([id,title])=>{const b=el('div','run');b.append(el('strong','',id+' · '+title),el('p','',a.activation.verified?'Scoped host artifacts verified':'Source evidence only'));return b;}));
  $('audit-pending').replaceChildren(...a.pending.map(x=>el('p','',x)));
  $('audit-memory').replaceChildren(...a.memory.map(x=>{const b=el('div','run');b.append(el('strong','',x.bank+' · '+x.record),el('p','',x.state));return b;}));
 }
 $('last-update').textContent='Updated '+new Date(d.at).toLocaleTimeString();
 renderRequirements();
}
function renderPlugins(){
 const j=pluginCatalog;if(!j)return;
 const q=$('plugin-search').value.trim().toLowerCase(),f=$('plugin-filter').value;
 const items=(j.packages||[]).filter(r=>(f==='all'||(f==='experimental'?r.experimental:r.compatibility===f||r.runtimeTest===f))&&(!q||[r.name,r.kind,(r.services||[]).join(' ')].join(' ').toLowerCase().includes(q)));
 $('plugin-summary').textContent=j.at?(items.length+' of '+j.counts.packages+' packages · runtime '+j.runtimeVersion+' · '+new Date(j.at).toLocaleString()+' · '+(j.liveEvidence?.verified?j.liveEvidence.counts.active+' active host entries verified '+new Date(j.liveEvidence.at).toLocaleString():(j.liveEvidence?.historical?'Historical live mount evidence; current artifacts not reaccepted':'Static evidence; current build not live-verified'))):'Scan compatibility to generate the catalog.';
 $('plugin-profiles').replaceChildren(...(j.profiles||[]).map(p=>{const b=el('div','run');b.append(el('strong','',p.name+' profile'),el('p','',p.rows.length+' composed rows · '+p.rows.filter(r=>r.state==='enabled').length+' enabled declarations · '+p.rows.filter(r=>r.state==='conditional').length+' conditional · '+p.skippedBundles.length+' skipped bundles'));return b;}));
 $('plugin-results').replaceChildren(...items.map(r=>{const b=el('details','req'),h=el('summary');h.append(el('span','req-title',r.name),pill(r.compatibility));const d=el('div','detail');d.append(el('p','',r.kind+' · '+r.version+(r.experimental?' · experimental':'')),el('p','',r.approval+' · '+r.runtimeTest),el('p','',r.provenance),el('p','',r.references.length+' profile references'),el('p','',(r.services||[]).join(', ')||'No declared injected services'));b.append(h,d);return b;}));
}
function renderExternalPlugins(){
 const j=pluginCatalog?.external,rows=j?.rows||[];
 const q=$('external-search').value.trim().toLowerCase(),f=$('external-filter').value;
 const filtered=rows.filter(r=>(f==='all'||r.compatibility===f)&&[r.name,r.category,r.tools,r.configuration].join(' ').toLowerCase().includes(q));
 $('external-summary').textContent=filtered.length+' of '+rows.length+' external candidates · installed is not enabled · '+(j?.at?new Date(j.at).toLocaleString():'No receipt');
 $('external-results').replaceChildren(...filtered.map(r=>{
  const b=el('details','external-entry req'),h=el('summary'),d=el('div','detail');
  h.append(el('span','req-title',r.name),pill(r.compatibility));
  for(const [k,v] of Object.entries({Source:r.source,Version:r.version??'Not installed',Category:r.category,Origin:r.origin,License:r.license,Activation:r.activation,Dependencies:r.dependencies,Tools:r.tools,Configuration:r.configuration,'Binary bytes':r.resourceBytes??'Not measured','Last verification':r.lastVerification??'Not individually verified',Benchmark:r.benchmark?JSON.stringify(r.benchmark):'Not measured',Update:r.update,Rollback:r.rollback}))d.append(el('p','',k+': '+v));
  b.append(h,d);return b;
 }));
}
function renderCaptainLedger(){
 const q=$('captain-search').value.trim().toLowerCase();
 $('captain-ledger').replaceChildren(...(captainData?.ledger||[]).filter(r=>[r.id,r.title,r.record].join(' ').toLowerCase().includes(q)).map(r=>{
  const b=el('details','req'),h=el('summary'),d=el('div','detail');h.append(el('span','req-id',r.id),el('span','req-title',r.title));d.append(el('p','',r.record),el('p','muted',r.basis));b.append(h,d);return b;
 }));
}
function renderCaptain(){
 const j=captainData;if(!j)return;
 $('captain-date').textContent='Checked '+new Date(j.at).toLocaleString()+' · Read-only probes; not execution acceptance.';
 $('captain-health').replaceChildren(...j.checks.map(r=>{
  const b=el('div','run'),h=el('div','row');h.append(el('strong','',r.title),pill(r.state));b.append(h,el('p','',r.http===null?'No response':'HTTP '+r.http));
  if(r.data?.version)b.append(el('p','', 'Version '+r.data.version));
  if(r.data?.revision)b.append(el('p','muted','Revision '+r.data.revision));
  if(r.data?.status)b.append(el('p','muted',r.data.status));
  return b;
 }));
 const w=j.worker,src=j.source||{},publicHealth=j.checks.find(x=>x.id==='captainPublic')?.data||{},rows=[['Canonical source',src.revision||'Unknown'],['Local source version',src.version||'Unknown'],['Online revision',publicHealth.revision||'Unknown'],['Online version',publicHealth.version||'Unknown'],['Source / online parity',src.parity||'unknown'],['Pending source changes',src.pendingSource??'Unknown'],['Pending documentation changes',src.pendingDocs??'Unknown'],['Worker authentication',w.authenticated?'Verified':'Unverified'],['Execution gate',w.gate],['Release approval',w.releaseMarker?'Marker present':'Held'],['R0 eligibility',w.eligible===true?'Eligible':w.eligible===false?'Not eligible':'Unknown'],['Active native jobs',w.activeJobs??'Unknown'],['Registered projects',w.projects.join(', ')||'Unknown'],['Captain → worker end-to-end','Signed-in job test pending']];
 $('captain-gate').replaceChildren(...rows.flatMap(([k,v])=>[el('div','',k),el('div','',v)]));
 const storage=j.storageEvidence||{};
 $('captain-limits').replaceChildren(el('p','',storage.verified?'Conversation database: migration 005 and owner-scoped CRUD verified; signed-in save/reopen pending.':'Conversation database acceptance not verified.'),el('p','muted',storage.at?'Database receipt '+storage.at:''),...j.limits.map(x=>el('p','muted',x)));
 $('captain-priorities').replaceChildren(...(j.ownerPriorities||[]).map(r=>{
 const b=el('details','req'),h=el('summary'),d=el('div','detail');
 h.append(el('span','req-title',r.workstream),pill(r.status));d.append(el('p','',r.nextGate));b.append(h,d);return b;
 }));
 $('captain-prompts').replaceChildren(...j.prompts.map(r=>{
  const b=el('div','cap prompt-card'),btn=el('button','secondary','Copy prompt');
  btn.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(r.prompt);btn.textContent='Copied';}catch{const a=b.querySelector('textarea');a.focus();a.select();btn.textContent='Selected — copy manually';}});
  const a=el('textarea','prompt-text');a.value=r.prompt;a.readOnly=true;a.setAttribute('aria-label',r.title+' test prompt');a.rows=5;
  b.append(el('p','eyebrow',r.id+' · '+r.kind),el('h3','',r.title),el('p','muted',r.links),a,btn,el('p','eyebrow','EXPECTED RESULT'),el('p','',r.expected),el('p','muted',r.prerequisite));return b;
 }));
 renderCaptainLedger();
}
async function loadCaptain(){
 if(captainLoading)return;captainLoading=true;
 try{captainData=await api('/api/captain');renderCaptain();}catch(e){$('captain-date').textContent=e.message;}
 finally{captainLoading=false;}
}
$('captain-search').addEventListener('input',renderCaptainLedger);
async function loadPlugins(){try{pluginCatalog=await api('/api/plugins');renderPlugins();renderExternalPlugins();}catch(e){notice(e.message);}}
async function refresh(){
 if(loading)return;loading=true;
 try{data=await api('/api/status');$('connection').textContent='Local runtime online';$('connection').className='connection online';render();}
 catch(e){$('connection').textContent='Disconnected';$('connection').className='connection';notice(e.message);}
 finally{loading=false;}
}
async function perform(name,title){
 if(actionPending)return;
 if(name!=='fetch'&&!confirm(title+'? This runs a real native maintenance operation. It will not activate a release.'))return;
 actionPending=true;render();
 try{const j=await api('/api/actions/'+name,'POST');notice(j.message+' · '+j.id);}
 catch(e){notice(e.message);}
 finally{actionPending=false;await refresh();}
}
$('launch').addEventListener('click',async()=>{
 if(actionPending)return;
 const win=window.open('about:blank','S2DeepSeekRuntime');actionPending=true;render();notice('Opening local DeepSeek. Existing artifacts only; no build or update.');
 try{const j=await api('/api/launch','POST');const u=new URL(j.url);if(u.origin!=='http://127.0.0.1:3080')throw Error('Unexpected native URL');if(win){win.opener=null;win.location.replace(u.href);}else location.assign(u.href);notice('Local DeepSeek opened. Production acceptance unchanged.');}
 catch(e){if(win)win.close();notice(e.message);}
 finally{actionPending=false;await refresh();}
});
$('plugin-scan').addEventListener('click',()=>perform('pluginScan','Scan plugin compatibility'));
$('external-search').addEventListener('input',renderExternalPlugins);$('external-filter').addEventListener('change',renderExternalPlugins);$('plugin-search').addEventListener('input',renderPlugins);$('plugin-filter').addEventListener('change',renderPlugins);
$('build-local').addEventListener('click',()=>perform('localBuild','Build latest for personal testing'));
$('stop-local').addEventListener('click',async()=>{
 if(actionPending||!confirm('Stop local DeepSeek? Finish or cancel any active conversation first.'))return;
 actionPending=true;render();try{const j=await api('/api/stop-local','POST');notice(j.message);}catch(e){notice(e.message);}finally{actionPending=false;await refresh();}
});
$('refresh').addEventListener('click',()=>{notice('');refresh();});
$('search').addEventListener('input',renderRequirements);$('filter').addEventListener('change',renderRequirements);$('usability-filter').addEventListener('change',renderRequirements);
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',async()=>{
 for(const x of document.querySelectorAll('[data-tab]'))x.classList.toggle('selected',x===b);
 for(const x of document.querySelectorAll('.tabview'))x.hidden=x.id!==b.dataset.tab;
 if(b.dataset.tab==='plugins')await loadPlugins();
 if(b.dataset.tab==='captain')await loadCaptain();
 if(b.dataset.tab==='history'){try{$('history-text').textContent=(await api('/api/history')).history;}catch(e){$('history-text').textContent=e.message;}}
});
refresh();setInterval(refresh,12000);setInterval(()=>{if(!$('captain').hidden)loadCaptain();},30000);
