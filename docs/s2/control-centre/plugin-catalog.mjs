/* Read-only compatibility inventory using upstream classification and profile composition. */
import { readFileSync, existsSync, globSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { collectConfigCatalog } from '../../../scripts/gen-config-catalog.ts';
import { PRODUCT_PACKAGE_POLICY } from '../../../scripts/product-package-policy.ts';
import { composeEntries, createRuntimeResolution, loadProfileDirectory } from '../../../packages/boot/app-boot/src/profile.ts';
import { loadOptionalPatches } from '../../../packages/boot/app-boot/src/index.ts';
import { evaluatePluginCompatibility } from '../../../packages/boot/app-boot/src/plugin-compatibility.ts';
import { readProfileCompatibility } from '../../../packages/boot/app-boot/src/profile-compatibility.ts';
import { isJsExpr } from '../../../scripts/cordis-yaml.ts';
const root=resolve(import.meta.dirname,'../../..'), home=join(homedir(),'.dsh');
const state=join(homedir(),'.local/state/s2-deepseek/plugin-acceptance');
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const manifest=globSync('packages/*/*/package.json',{cwd:root}).sort().map(file=>({file,dir:file.replace(/\/package\.json$/,''),data:read(join(root,file))}));
const upstream=new Map(collectConfigCatalog(root).map(x=>[x.pkg,x]));
const runtimeVersion=read(join(root,'packages/boot/app-boot/package.json')).version;
const packages=manifest.map(({file,dir,data:m})=>{
 const c=upstream.get(m.name);
 if(!c&&!m.os&&!m.cpu)throw Error('Unclassified package: '+m.name);
 const plugin=c?.kind==='config'||c?.kind==='no-config';
 const issue=evaluatePluginCompatibility(m,{},runtimeVersion);
 const targets=Object.entries(m.exports??{}).flatMap(([key,value])=>{
  if(key.includes('*'))return [];
  if(typeof value==='string')return [value];
  if(value&&typeof value==='object')return Object.values(value).filter(v=>typeof v==='string');
  return [];
 }).filter(x=>x.startsWith('./lib/'));
 const missing=targets.filter(x=>!existsSync(join(root,dir,x)));
 return {name:m.name,path:dir,version:m.version,kind:m.dsh?.bundle?'bundle':c?.kind??'native-platform',mountable:plugin,
  experimental:dir.startsWith('packages/experimental/'),role:PRODUCT_PACKAGE_POLICY[dir]?.category??null,
  roleReason:PRODUCT_PACKAGE_POLICY[dir]?.reason??null,services:c?.inject??[],requirements:issue?.requirements??{},
  workspaceDependencies:Object.entries({...m.dependencies,...m.peerDependencies}).filter(([,v])=>typeof v==='string'&&v.startsWith('workspace:')).map(([k])=>k),
  artifactMissing:missing,compatibility:issue?'version-mismatch':missing.length?'artifact-missing':'static-compatible',
  approval:'not-individually-reviewed',runtimeTest:'not-exercised',references:[]};
});
const byName=new Map(packages.map(x=>[x.name,x]));
if(byName.size!==packages.length)throw Error('Duplicate manifest identity');
const profiles=[];
const anchor=join(root,'apps/cli/package.json');
function baseName(name){return name.startsWith('@')?name.split('/').slice(0,2).join('/'):name.split('/')[0]}
for(const name of ['web','headless']){
 const dir=join(home,'profiles',name);
 // Existing stored profiles contain no retired bundle names; upstream profile loader may
 // otherwise normalize retired bundles. Only select current web/headless profiles.
 const stored=read(join(dir,'package.json'));
 const allowed=new Set(['@deepseek-ai/dsh-base','@deepseek-ai/dsh-web-app','@deepseek-ai/dsh-headless']);
 if((stored.dsh?.profile?.bundles??[]).some(b=>!allowed.has(b)))throw Error('Review nonstandard profile bundles before scanning');
 const profile=loadProfileDirectory('s2-plugin-audit',dir,anchor);
 const permissions=readProfileCompatibility(dir);
 const warnings=[];
 const rows=composeEntries([...profile.layers.map(l=>l.patches),profile.patches,loadOptionalPatches('s2-plugin-audit',join(home,'cordis.patch.yml'))??[]],()=>warnings.push('patch-target-warning'));
 const resolution=await createRuntimeResolution({installAnchor:anchor,profile,home});
 const table=new Map(resolution.entries.map(e=>[e.name,e]));
 const req=createRequire(anchor), profileReq=createRequire(join(dir,'package.json'));
 const result=[];
 function walk(entries,parent='',inherited='enabled'){
  for(const e of entries??[]){
   if(!e||typeof e!=='object')continue;
   const id=typeof e.id==='string'?e.id:'anonymous', location=parent?parent+'/'+id:id;
   const mode=inherited==='disabled'||e.disabled===true?'disabled':inherited==='conditional'||isJsExpr(e.disabled)?'conditional':'enabled';
   if(typeof e.name==='string'){
    const key=baseName(e.name), pkg=byName.get(key), resolved=table.get(key);
    let status='unresolved',version=null,requirements={};
    if(resolved){
     const m=read(join(resolved.packageDir,'package.json'));version=m.version??null;
     const issue=evaluatePluginCompatibility(m,permissions.exemptions,runtimeVersion);
     requirements=issue?.requirements??{};
     const sub=e.name===key?'.':'./'+e.name.slice(key.length+1);
     const exp=m.exports?.[sub]??(sub==='.'?m.main:undefined);
     const dest=typeof exp==='string'?exp:exp?.import??exp?.default??exp?.node;
     status=issue?(issue.exempted?'explicit-version-exemption':'version-mismatch'):typeof dest==='string'&&existsSync(join(resolved.packageDir,dest))?'resolved-artifact':'export-not-verified';
     if(status==='export-not-verified'){
      try{const p=createRequire(join(resolved.packageDir,'package.json')).resolve(e.name);if(existsSync(p))status='resolved-artifact';}catch{}
     }
    }else{
     try{const p=profileReq.resolve(e.name);if(existsSync(p))status='external-resolved-review-required';}catch{try{const p=req.resolve(e.name);if(existsSync(p))status='external-resolved-review-required';}catch{}}
    }
    const safeSpecifier=/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+(?:\/[a-z0-9._-]+)*$/i.test(e.name)||/^cordis:[a-z0-9._-]+$/.test(e.name);
    if(e.name.startsWith('cordis:'))status='loader-builtin';
    const row={id:location,plugin:safeSpecifier?e.name:'[non-package specifier]',state:mode,resolution:status,version,requirements};
    result.push(row);
    if(pkg)pkg.references.push({profile:name,id:location,state:mode,resolution:status});
   }
   if(Array.isArray(e.config)&&(e.group===true||e.name==='@deepseek-ai/cordis-plugin-group'))walk(e.config,location,mode);
   if(e.name==='@deepseek-ai/dsh-agent-preset'&&Array.isArray(e.config?.plugins))walk(e.config.plugins,location,mode);
  }
 }
 walk(rows);
 profiles.push({name,bundles:profile.layers.map(l=>l.packageName),skippedBundles:profile.skippedBundles.map(b=>b.packageName),patchWarnings:warnings.length,permissionWarnings:permissions.warnings.length,rows:result});
}
const tally=(values,key)=>Object.fromEntries([...values.reduce((m,r)=>m.set(r[key],(m.get(r[key])??0)+1),new Map())].sort());
for(const p of packages){
 const refs=p.references;
 p.approval=p.experimental?'experimental-not-approved':refs.some(r=>r.state==='enabled')?'existing-configured-selection':refs.some(r=>r.state==='conditional')?'conditional-configured-selection':refs.length?'configured-disabled':p.kind==='library'||p.kind==='seam'?'internal-not-independently-activated':'optional-not-individually-reviewed';
}
const allRows=profiles.flatMap(p=>p.rows);
const hash=createHash('sha256');
const inputs=[...manifest.map(x=>x.file),...globSync('packages/*/*/src/**/*.{ts,tsx}',{cwd:root}),...globSync('packages/bundle/**/*.yml',{cwd:root}),'scripts/gen-config-catalog.ts','scripts/product-package-policy.ts','docs/s2/control-centre/plugin-catalog.mjs'].sort();
for(const file of inputs){hash.update(file+'\0');hash.update(readFileSync(join(root,file)));hash.update('\0');}
for(const profile of profiles)for(const file of ['package.json','cordis.patch.yml','compatibility.json']){const path=join(home,'profiles',profile.name,file);if(existsSync(path)){hash.update(profile.name+'/'+file+'\0');hash.update(readFileSync(path));}}
const homePatch=join(home,'cordis.patch.yml');if(existsSync(homePatch))hash.update(readFileSync(homePatch));
const catalog={schema:1,inputSHA256:hash.digest('hex'),at:new Date().toISOString(),revision:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),runtimeVersion,
 counts:{packages:packages.length,kinds:tally(packages,'kind'),compatibility:tally(packages,'compatibility'),approval:tally(packages,'approval'),profileRows:allRows.length,rowStates:tally(allRows,'state'),rowResolution:tally(allRows,'resolution')},
 packages,profiles,limitations:['Static source classification and upstream profile composition, no plugin activation. Conditional expressions not evaluated. External plugins not individually approved. No runtime test inferred from manifest resolution.']};
mkdirSync(state,{recursive:true,mode:0o700});
const path=join(state,'catalog.json'),tmp=path+'.tmp';
writeFileSync(tmp,JSON.stringify(catalog,null,2)+'\n',{mode:0o600});renameSync(tmp,path);
console.log(JSON.stringify(catalog.counts));
for(const p of profiles)console.log(p.name,JSON.stringify({rows:p.rows.length,skipped:p.skippedBundles,patchWarnings:p.patchWarnings,unresolved:p.rows.filter(r=>r.state!=='disabled'&&!['resolved-artifact','loader-builtin'].includes(r.resolution)).map(({id,plugin,state,resolution})=>({id,plugin,state,resolution}))}));
