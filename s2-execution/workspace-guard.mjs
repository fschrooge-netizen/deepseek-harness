/* Fixed-root policy for unattended file operations. No shell/MCP in strict mode. */
import {lstatSync,realpathSync} from 'node:fs';
import {isAbsolute,join,relative,resolve,sep} from 'node:path';
const reads=new Set(['read','read_image','grep']);
const writes=new Set(['write','edit']);
const inspectionExtras=new Set(['skill','s2_project_recall','s2_project_memory_status']);
const protectedPart=p=>p.startsWith('.')||/^(?:node_modules|credentials?|secrets?|private|local-auth|id_rsa|id_ed25519)(?:[._-]|$)/i.test(p)||/(?:^|[._-])(?:passwords?|tokens?|credentials?|secrets?|api[-_]?keys?)(?:[._-]|$)/i.test(p)||/\.(?:pem|key|p12|pfx|env|kdbx|sqlite|db)$/i.test(p);
function within(root,path){const rel=relative(root,path);return rel!==''&&!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep);}
export function physicalRoot(root){
 if(typeof root!=='string'||!isAbsolute(root)||realpathSync(root)!==root||!lstatSync(root).isDirectory())throw Error('S2_WORKSPACE_ROOT_INVALID');
 return root;
}
export function checkedWorkspaceFile(root,cwd,input,creating=false){
 try{
  if(typeof input!=='string'||!input.trim()||input.length>4096||/[\x00-\x1f\\]/.test(input)||input.split('/').includes('..'))return null;
  if(physicalRoot(root)!==root||!isAbsolute(cwd)||realpathSync(cwd)!==cwd||(cwd!==root&&!within(root,cwd)))return null;
  const target=resolve(cwd,input);
  if(!within(root,target))return null;
  const parts=relative(root,target).split(sep);
  if(parts.some(protectedPart))return null;
  let at=root;
  for(let i=0;i<parts.length;i++){
   at=join(at,parts[i]);
   let st;try{st=lstatSync(at);}catch(e){if(e.code==='ENOENT'&&creating&&i===parts.length-1)return target;return null;}
   if(st.isSymbolicLink())return null;
   if(i===parts.length-1){if(!st.isFile()||st.nlink!==1)return null;}
   else if(!st.isDirectory())return null;
  }
  return realpathSync(target)===target?target:null;
 }catch{return null;}
}
export function makeWorkspaceGuard({root,mode,cwdOf,policyOf,allowTrustedInspection=false}){
 physicalRoot(root);
 if(!['read-only','workspace-write'].includes(mode))throw Error('S2_WORKSPACE_MODE_INVALID');
 const allowed=new Set([...reads,...(mode==='workspace-write'?writes:[]),...(allowTrustedInspection?inspectionExtras:[])]);
 const deny=reason=>({reason:'S2 workspace policy: '+reason,info:{name:'S2WorkspacePolicyError',code:'S2_WORKSPACE_DENIED'}});
 const guard=execution=>{
  if(!allowed.has(execution.name))return deny('capability unavailable for this unattended task.');
  const args=execution.arguments;
  if(!args||typeof args!=='object'||Array.isArray(args))return deny('invalid tool arguments.');
  if('sandbox_permissions' in args||'justification' in args||args.run_in_background===true)return deny('escalation and background execution are forbidden.');
  let cwd;try{cwd=cwdOf(execution);const p=policyOf(execution);
   if(p.mode!==mode||p.workspaceRoot!==root||(p.additionalWritableRoots?.length??0)>0)return deny('native sandbox mode or workspace differs from the admitted task.');
   if(cwd!==root)return deny('workspace changed after task admission.');
  }catch{return deny('cannot verify native sandbox and workspace.');}
  if(inspectionExtras.has(execution.name))return; // Installed skill and canonical-bank recall are trusted inspection services, not strict mode.
  const path=execution.name==='grep'?args.path:args.file_path;
  if(!checkedWorkspaceFile(root,cwd,path,execution.name==='write'))return deny('file must be a regular, unprotected file within the admitted workspace; recursive searches, symlinks and traversal are not allowed.');
 };
 return {allowed,guard};
}
export const inject=['tools','workingDirectory','sandboxPolicy'];
export function apply(ctx){
 const root=physicalRoot(process.cwd());
 const mode=process.env.S2_WORKSPACE_GUARD_MODE;
 const {allowed,guard}=makeWorkspaceGuard({root,mode,allowTrustedInspection:mode==='read-only',
  cwdOf:e=>e.agent?ctx.workingDirectory.get(e.agent.session):root,
  policyOf:e=>ctx.sandboxPolicy.resolve(e.agent?{session:e.agent.session}:{})});
 ctx.tools.guard(guard);
 ctx.on('agent/created',({agent})=>{
  const names=ctx.tools.definitions().map(t=>t.name).filter(n=>allowed.has(n));
  agent.ctx.tools.restrict({allow:names});
 });
}
