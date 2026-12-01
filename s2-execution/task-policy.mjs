import {join,dirname} from 'node:path';
import {availableParallelism} from 'node:os';
import {existsSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {parseReview,reviewObjective} from './review-workflow.mjs';
import {delegationPreference,delegationGuidance} from './delegation-policy.mjs';

const lightAlias='s2-free-fallback';
const lightActual='nvidia/nemotron-3.5-lightning:free';
const hour=3600000;
const complexWork=/\b(?:architecture|architectural|security|audit|debug|diagnos(?:e|is)|refactor|regression|migration|dependencies|dependency|concurrency|race condition|root cause|compare|trade[- ]offs|multiple|across|end.to.end|production|design)\b/i;
const mutations=/\b(?:implement|fix|edit|write|create|delete|remove|install|deploy|restart|modify|update|commit|push|migrate|repair|apply|execute|run|build)\b/i;

export function classifyTask(objective,{routeReceipt,now=Date.now(),home}={}){
 if(typeof objective!=='string'||!objective.trim())throw Error('INVALID_OBJECTIVE');
 const text=objective.trim();
 const explicitRead=/^read[- ]only(?:\s+acceptance\s+check)?\s*[:.]/i.test(text);
 const simpleRead=/^(?:read|inspect|summari[sz]e|explain)\s+(?:the\s+)?(?:file\s+)?[\w./-]+(?:\s+file)?\s*[.?]?$/i.test(text)&&!mutations.test(text.replace(/^read\s+/i,''));
 const review=parseReview(text);
 const explicitPtc=/^ptc\s*:/i.test(text);
 const confined=/^confined(?:-write)?\s*:/i.test(text);
 const explicitGoal=/^(?:autonomous|goal)\s*:/i.test(text);
 const persistentIntent=/\b(?:continue (?:working|executing) until (?:done|complete|finished)|keep working until (?:done|complete|finished)|work through all (?:remaining )?(?:tasks|steps) until (?:done|complete|finished)|without (?:me|my) (?:having to )?(?:prompt|prompting|ask|asking)(?: you)? again)\b/i.test(text);
 const stopIntent=/\b(?:(?:do not|don't|never) (?:create a goal|continue automatically|keep working|continue working|continue executing)|no automatic continuation|one turn only|stop after (?:this|the first) (?:task|step|turn))\b/i.test(text);
 const autonomous=(explicitGoal||persistentIntent)&&!stopIntent&&!explicitRead&&!review&&!explicitPtc&&!confined;

 const creator=/\b(?:create|implement|develop)\b.{0,80}\b(?:harness plugin|cordis plugin)\b/i.test(text);
 const strategy=review?'standard':explicitRead?'minimal-read':confined?'confined-write':explicitPtc?'ptc':'standard';
 const at=Date.parse(routeReceipt?.verifiedAt??'');
 const lightVerified=Number.isFinite(at)&&now>=at&&now-at<=24*hour&&Array.isArray(routeReceipt?.routes)&&routeReceipt.routes.some(r=>r.alias===lightAlias&&r.http===200&&r.toolCallVerified===true&&r.reportedModel===lightActual);
 // Explicit read-only controls access, not task difficulty. Do not send a broad
 // audit or multi-file review to the light route solely because it cannot write.
 const stripped=text.replace(/^read[- ]only(?:\s+acceptance\s+check)?\s*[:.]\s*/i,'');
 const exactRead=/\b(?:read|inspect)\b.{0,100}\b(?:[\w-]+\.[\w-]+)\b/i.test(stripped);
 const narrowInspection=strategy==='minimal-read' && exactRead && !complexWork.test(stripped) && !mutations.test(stripped.replace(/\b(?:do not|never)\b[^.!?\n]*/gi,'')) && stripped.length<=350;
 const lightweight=(simpleRead&&!complexWork.test(text))||narrowInspection;
 const selection=lightweight&&lightVerified?{provider:'s2-r0-gateway',model:lightAlias}:null;
 const routingReason=selection?'fresh verified lightweight tool route':lightweight?'light route not freshly verified; configured default retained':'complex or general task; configured default retained';
 const taskClass=lightweight?'quick-inspection':review?'multi-file-review':creator?'plugin-engineering':autonomous?'autonomous-delivery':complexWork.test(stripped)?'complex-reasoning':'general-development';
 const permission=strategy==='minimal-read'||review?'read-only':confined?'workspace-write':'danger-full-access';
 const delegation=delegationPreference(text,{strategy,review,autonomous,taskClass,permission});
 const lspServer=join(home??process.env.HOME??'/home/faizel','dev/deepseek-harness/packages/lsp/lsp-stdio/node_modules/.bin/typescript-language-server');
 const nativeLsp=permission==='danger-full-access'&&strategy==='standard'&&!review&&!lightweight&&/\b(?:typescript|tsx|symbol|references|refactor|go.to.definition|implementations|lsp)\b/i.test(text)&&existsSync(lspServer);

 return {strategy,review,autonomous,permission,delegation,nativeLspServer:nativeLsp?lspServer:null,
   complexity:review?'bounded-review':strategy==='minimal-read'?'bounded-inspection':confined?'contained-file-edit':creator?'plugin-engineering':strategy==='ptc'?'explicit-programmatic':'general-development',
   selection,routingReason,taskClass,reasoningMode:lightweight?'quick':taskClass==='complex-reasoning'||taskClass==='multi-file-review'?'deep':'default',reasoningEffort:null,deadlineSeconds:null,
   skillRoot:join(home??process.env.HOME??'/home/faizel','.local/share/s2-skills'),
   reason:review?'fixed native review workflow':strategy==='minimal-read'?'narrow inspection':confined?'explicit confined file editing':strategy==='ptc'?'explicit PTC request':creator?'plugin engineering requires normal development tools':'owner default: full access and no approval prompts'};
}
export function makeOverlay(policy){
 const rows=[{id:'skill-filesystem',config:{dshHome:policy.skillRoot,customSkillDirs:[policy.skillRoot]}}, {id:'sandbox-policy',config:{mode:policy.permission,additionalWritableRoots:[]}}, {id:'permission',config:{defaultPreset:policy.permission,presets:{[policy.permission]:{sandbox:policy.permission,approval:'never'}}}}];
 if(policy.selection)rows.push({id:'agent-default-model',config:policy.selection});
 // Native LSP remains optional and lazy; no extra provider or agent runtime.
 if(policy.nativeLspServer&&policy.permission==='danger-full-access'&&policy.strategy==='standard'&&!policy.review){
  rows.push({insert:[
   {id:'s2-native-lsp',name:'@deepseek-ai/dsh-lsp'},
   {id:'s2-native-lsp-stdio',name:'@deepseek-ai/dsh-lsp-stdio',config:{servers:{typescript:{command:policy.nativeLspServer,args:['--stdio'],extensionToLanguage:{'.ts':'typescript','.tsx':'typescriptreact'}}}}},
   {id:'s2-native-tool-lsp',name:'@deepseek-ai/dsh-tool-lsp',config:{maxLocations:100,maxResultChars:16000}}
  ]});
 }

 // Reasoning preference is passed in the child environment; a patch would replace the complete agent-loop config.
 // The native team board is durable and preserves its saved mode on resume.
 if(policy.autonomous && policy.permission==='danger-full-access'&&!policy.resuming)rows.push({id:'agent-team',config:{maxTasks:256,defaultEnabled:true}});
 // Use the native engine's resource-aware scheduling and standard capacity.
 // Fixed exact-file review remains an explicitly selected special-purpose workflow.
 const depth=Math.max(1,availableParallelism()-1);
 rows.push({id:'tool-subagent',config:{provider:'spawn',toolName:'subagent',maxDepth:depth}},{id:'tool-subagent-fork',config:{provider:'fork',toolName:'subagent_fork',maxDepth:depth}},{id:'workflow-ptc',config:{provider:'spawn',maxConcurrentAgents:0}},{id:'tool-workflow',config:{enableRunInBackground:true}},{id:'tool-subagent-control',config:{interrupt:true}});
 if(policy.review){
  Object.assign(rows.find(r=>r.id==='workflow-ptc').config,{maxConcurrentAgents:2,maxTotalAgents:policy.review.files.length,maxItemsPerCall:policy.review.files.length});
  rows.find(r=>r.id==='tool-workflow').config.enableRunInBackground=false;
 }
 if(policy.permission==='read-only'){
  rows.push({insert:[{id:'s2-inspection-guard',name:pathToFileURL(join(dirname(fileURLToPath(import.meta.url)),policy.review?'review-guard.mjs':'workspace-guard.mjs')).href}]});

  rows.push({id:'tool-fs',config:{read:true,readImage:true,readImageCapabilityAware:true,write:false,edit:false,applyPatch:false}});
  for(const id of ['tool-bash','tool-pwsh','tool-jobs','tool-agent-team','tool-subagent-control','tool-subagent','tool-subagent-fork','tool-goal']){const row=rows.find(r=>r.id===id);if(row)row.disabled=true;else rows.push({id,disabled:true});}
  if(!policy.review)rows.find(r=>r.id==='tool-workflow').disabled=true;

 }
 if(policy.strategy==='confined-write'){
  rows.push({insert:[{id:'s2-contained-write-guard',name:pathToFileURL(join(dirname(fileURLToPath(import.meta.url)),'workspace-guard.mjs')).href}]});
  rows.push({id:'tool-fs',config:{read:true,readImage:true,readImageCapabilityAware:true,write:true,edit:true,applyPatch:false}});
  for(const id of ['tool-bash','tool-pwsh','tool-jobs','tool-agent-team','tool-subagent-control','tool-subagent','tool-subagent-fork','tool-goal','tool-workflow']){const row=rows.find(r=>r.id===id);if(row)row.disabled=true;else rows.push({id,disabled:true});}
 }
 if(policy.strategy==='ptc'){
  rows.push({id:'tool-executor-native',disabled:true},{id:'tool-executor-ptc',disabled:false,config:{maxParallelSubCalls:Math.max(1,availableParallelism())}});
 }
 return rows;
}
export function launchArgs(policy,patch,sessionId){return ['--profile','headless','--patch',patch,'--permission-mode',policy.permission,'--approval-policy','never','--json',...(sessionId?['--session-id',sessionId]:[]),'-'];}

export function taskToolGuidance(objective,policy){
 if(policy.permission!=='danger-full-access'||policy.review||policy.taskClass==='quick-inspection')return '';
 const parts=[];
 if(/\b(?:deploy|deployment|docker|release|infrastructure|coolify|registry)\b/i.test(objective))
  parts.push('For infrastructure use the existing s2-deploy plan/doctor and actual release receipts, never a second deployment engine. Use native rg and jq to extract relevant diagnostics before broad searches.');
 if(/\b(?:security|credential|secret|gitleaks|lint|dockerfile|shellcheck|workflow|deployment|deploy)\b/i.test(objective))
  parts.push('For relevant changed files use the existing one-file quality-check.py helper (shellcheck, hadolint, actionlint, gitleaks); it returns only result metadata. Do not dump environment, credentials or scanner raw reports.');
 if(/\b(?:mobile|desktop|browser|playwright|frontend|responsive|ui)\b/i.test(objective))
  parts.push('Use existing native Playwright browser QA in isolated desktop/mobile contexts (390px mobile). Verify requested routes, visible states, actual interactions, console/network failures and overflow; capture evidence. Read-only visibility checks do not prove authenticated write flows: use isolated fixtures for those. Do not start another browser server merely for verification.');
 if(/\b(?:symbol|references|refactor|architecture|debug|dependency|debugging)\b/i.test(objective))
  parts.push('Prefer native scoped search/read and configured LSP symbol navigation; avoid loading external tool suites or broad directory dumps.');
 return parts.join(' ');
}
export function prepareObjective(objective,policy){
 if(policy.review)return reviewObjective(policy.review);
 const toolGuidance=taskToolGuidance(objective,policy);
 if(policy.autonomous&&policy.permission==='danger-full-access'&&!policy.resuming)return 'Use s2-autonomous-delivery and the native persistent goal and shared task board. First call get_goal; if no unfinished goal exists, create one from the authorized objective using create_goal. If an unfinished goal exists, reconcile its objective and revision rather than replacing it. Record genuine task dependencies and independent verification; reconcile existing completed work before continuing. Do not replay committed actions. Keep the goal active while useful work remains. Complete the goal only after verified results. Respect a user pause or stop request.\n\n'+[toolGuidance,objective].filter(Boolean).join('\n\n');
 const guidance=delegationGuidance(policy.delegation);
 const recovery=policy.resuming?'Resume the existing session from its committed evidence. Inspect saved objectives, pending dependencies and actual external or file effects. Never blindly replay completed operations or unresolved calls: determine whether their effects occurred first. Preserve existing scope and use native recovery mechanisms. If native goal tools are available, inspect the saved goal with get_goal; rearm an unfinished goal only when the current user request authorizes continuation of that goal. Never create a replacement for unfinished work.':'';
 return [recovery,guidance,toolGuidance,objective].filter(Boolean).join('\n\n');
}

export const validSessionId=id=>typeof id==='string'&&/^session-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export function resumedPolicy(objective,previousStrategy,opts){
 if(!['minimal-read','standard','ptc','confined-write'].includes(previousStrategy))throw Error('RESUME_STRATEGY_NOT_SUPPORTED');
 return {...classifyTask(({'minimal-read':'Read-only: ','standard':'Continue existing task: ','ptc':'PTC: ','confined-write':'Confined: '})[previousStrategy]+objective,opts),resuming:true};
}
