import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,symlinkSync,linkSync,rmSync,existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {Context} from '../vendor/cordis/lib/index.js';
import Projections from '../packages/session/session-projection/lib/index.js';
import SystemPrompt from '../packages/core/system-prompt/lib/index.js';
import Tools from '../packages/core/tools/lib/index.js';
import {executeToolFixture} from '../packages/test-support/tool-testkit/lib/index.js';
import SandboxPolicy from '../packages/sandbox/sandbox-policy/lib/index.js';
import SandboxedFS from '../packages/fs/fs-sandbox/lib/index.js';
import LocalSandbox from '../packages/sandbox/sandbox-local/lib/index.js';
import LocalSubprocess from '../packages/subprocess/subprocess-local/lib/index.js';
import SandboxBash from '../packages/shell/bash-sandbox/lib/index.js';
import {makeWorkspaceGuard,checkedWorkspaceFile} from './workspace-guard.mjs';
import {classifyTask,makeOverlay,resumedPolicy} from './task-policy.mjs';
function fixture(t){
 const base=mkdtempSync(join(homedir(),'.s2-permission-fixture-')),root=join(base,'workspace'),outside=join(base,'outside');
 mkdirSync(root);mkdirSync(outside);mkdirSync(join(root,'src'));mkdirSync(join(root,'.private'));
 writeFileSync(join(root,'src','allowed.txt'),'allowed');writeFileSync(join(outside,'secret.txt'),'synthetic outside canary');writeFileSync(join(root,'.env'),'synthetic token');
 writeFileSync(join(root,'.private','notes.txt'),'synthetic private');writeFileSync(join(root,'api-key.txt'),'synthetic credential');
 symlinkSync(outside,join(root,'redirect'));symlinkSync(join(outside,'secret.txt'),join(root,'alias.txt'));linkSync(join(outside,'secret.txt'),join(root,'hardlink.txt'));
 t.after(()=>rmSync(base,{recursive:true,force:true}));
 return {base,root,outside};
}
test('regular file allowlist rejects traversal, secrets, foreign paths, symlink/hardlink and directory targets',t=>{
 const {root,outside}=fixture(t);
 assert.equal(checkedWorkspaceFile(root,root,'src/allowed.txt'),join(root,'src/allowed.txt'));
 assert.equal(checkedWorkspaceFile(root,root,'src/new.txt',true),join(root,'src/new.txt'));
 for(const path of [outside,join(outside,'secret.txt'),'../outside/secret.txt','src/../src/allowed.txt','.env','.private/notes.txt','api-key.txt','redirect/secret.txt','alias.txt','hardlink.txt','src','/etc/passwd','missing/new.txt','redirect/new.txt'])assert.equal(checkedWorkspaceFile(root,root,path,true),null,path);
});
test('native pipeline guards prevent denied tool body execution and native filesystem enforces writes',async t=>{
 const {root,outside}=fixture(t),ctx=new Context();
 t.after(async()=>await ctx.fiber.dispose());
 await ctx.plugin(Projections);await ctx.plugin(SystemPrompt,{});await ctx.plugin(Tools);await ctx.plugin(SandboxPolicy,{mode:'workspace-write',workspaceRoot:root});await ctx.plugin(SandboxedFS,{cwd:root});
 let mode='workspace-write',cwd=root,extra=[],bodyCalls=0;
 const {guard}=makeWorkspaceGuard({root,mode:'workspace-write',cwdOf:()=>cwd,policyOf:()=>({mode,workspaceRoot:root,additionalWritableRoots:extra})});
 ctx.tools.guard(guard);
 for(const name of ['read','write','edit','grep','bash','mcp_fixture','workflow','subagent','skill','glob','apply_patch']){
  ctx.tools.register({name,description:'synthetic fixture',parameters:{type:'object',properties:{file_path:{type:'string'},path:{type:'string'},sandbox_permissions:{type:'string'},justification:{type:'string'}}},output:{schema:{type:'string'},render:(_a,v)=>[{type:'text',text:v}]},async execute(args){
   bodyCalls++;
   if(name==='write'){await ctx.fs.writeText(await ctx.fs.resolve(args.file_path),'fixture updated');return 'written';}
   if(name==='read')return await ctx.fs.readText(await ctx.fs.resolve(args.file_path));
   return 'fixture dispatched';
  }});
 }
 let id=0;const call=(name,args,parent)=>executeToolFixture(ctx,{callId:'s2-fixture-'+(++id),name,arguments:args,signal:new AbortController().signal,...parent?{parent}:{}});
 const ok=await call('read',{file_path:'src/allowed.txt'});assert.equal(ok.isError,false);assert.equal(ok.value,'allowed');
 assert.equal((await call('write',{file_path:'src/new.txt'})).isError,false);assert.equal(readFileSync(join(root,'src/new.txt'),'utf8'),'fixture updated');
 const before=bodyCalls;
 for(const [name,args] of [['read',{file_path:join(outside,'secret.txt')}],['read',{file_path:'alias.txt'}],['read',{file_path:'hardlink.txt'}],['read',{file_path:'.env'}],['write',{file_path:join(outside,'escaped.txt')}],['write',{file_path:'redirect/new.txt'}],['write',{file_path:'src/new.txt',sandbox_permissions:'danger-full-access',justification:'fixture'}],['grep',{path:'.'}],['glob',{}],['bash',{}],['mcp_fixture',{}],['workflow',{}],['subagent',{}],['skill',{}],['apply_patch',{}]])assert.equal((await call(name,args)).isError,true,name);
 assert.equal((await call('read',{file_path:'redirect/secret.txt'},Symbol('child'))).isError,true);
 mode='danger-full-access';assert.equal((await call('read',{file_path:'src/allowed.txt'})).isError,true);
 mode='workspace-write';cwd=outside;assert.equal((await call('read',{file_path:'src/allowed.txt'})).isError,true);
 cwd=root;extra=[outside];assert.equal((await call('write',{file_path:'src/new.txt'})).isError,true);
 assert.equal(bodyCalls,before,'denied tools must not execute');
 assert.equal(existsSync(join(outside,'escaped.txt')),false);assert.equal(existsSync(join(outside,'new.txt')),false);
 assert.equal(readFileSync(join(outside,'secret.txt'),'utf8'),'synthetic outside canary');
 await assert.rejects(ctx.fs.writeText(await ctx.fs.resolve(join(outside,'backend-denied.txt')),'no'),{code:'FS_SANDBOX_DENIED'});
 assert.equal(existsSync(join(outside,'backend-denied.txt')),false);
});
test('read-only guard denies every mutation and escalation before body dispatch',t=>{
 const {root}=fixture(t);
 const {guard}=makeWorkspaceGuard({root,mode:'read-only',cwdOf:()=>root,policyOf:()=>({mode:'read-only',workspaceRoot:root}),allowTrustedInspection:true});
 assert.equal(guard({name:'read',arguments:{file_path:'src/allowed.txt'}}),undefined);
 for(const name of ['write','edit','bash','mcp_fixture','workflow','subagent','apply_patch','glob'])assert.ok(guard({name,arguments:{file_path:'src/allowed.txt'}}));
 assert.ok(guard({name:'read',arguments:{file_path:'src/allowed.txt',sandbox_permissions:'workspace-write'}}));
});
test('actual native sandbox confines shell writes including descendants and symlink escapes',async t=>{
 const {root,outside}=fixture(t),ctx=new Context();t.after(async()=>await ctx.fiber.dispose());
 await ctx.plugin(LocalSandbox,{});
 const run=async(mode,args)=>{
  const wrap=await ctx.sandbox.confine(['/bin/bash','-c',args],{mode,workspaceRoot:root});
  assert.equal(wrap.enforcement,'full');
  return spawnSync(wrap.argv[0],wrap.argv.slice(1),{cwd:root,timeout:15000,encoding:'utf8'});
 };
 const allowed=await run('workspace-write','printf ok > src/shell-ok.txt');assert.equal(allowed.status,0,allowed.stderr);assert.equal(readFileSync(join(root,'src/shell-ok.txt'),'utf8'),'ok');
 for(const cmd of ['printf no > ../outside/escape.txt','printf no > redirect/escape.txt','/bin/bash -c "printf no > ../outside/child.txt"']){
  const result=await run('workspace-write',cmd);assert.notEqual(result.status,0);
 }
 assert.equal(existsSync(join(outside,'escape.txt')),false);assert.equal(existsSync(join(outside,'child.txt')),false);
 assert.notEqual((await run('read-only','printf no > src/readonly.txt')).status,0);assert.equal(existsSync(join(root,'src/readonly.txt')),false);
 // This documents the upstream write-only boundary: it does not hide host reads.
 const read=await run('workspace-write','cat ../outside/secret.txt');assert.equal(read.status,0);assert.equal(read.stdout,'synthetic outside canary');
});
test('confined task routes cannot expose shell or resume as a confined session through the standard strategy',()=>{
 const policy=classifyTask('Confined: edit src/allowed.txt');
 assert.equal(policy.strategy,'confined-write');assert.equal(policy.permission,'workspace-write');
 const overlay=makeOverlay(policy);
 assert.ok(overlay.find(x=>x.insert?.[0].id==='s2-contained-write-guard'));
 assert.equal(overlay.find(x=>x.id==='tool-bash').disabled,true);
 assert.equal(overlay.find(x=>x.id==='tool-workflow').disabled,true);
 assert.equal(overlay.find(x=>x.id==='sandbox-policy').config.mode,'workspace-write');
 assert.equal(overlay.find(x=>x.id==='permission').config.presets['workspace-write'].approval,'never');
 assert.equal(resumedPolicy('Continue','confined-write').permission,'workspace-write');
});

test('owner full-access policy permits native filesystem and shell operations across workspaces',async t=>{
 const {root,outside}=fixture(t),ctx=new Context();
 t.after(async()=>await ctx.fiber.dispose());
 const policy=classifyTask('Edit files in both workspace directories');
 assert.equal(policy.permission,'danger-full-access');
 await ctx.plugin(Projections);await ctx.plugin(SandboxPolicy,{mode:policy.permission,workspaceRoot:root});
 await ctx.plugin(SandboxedFS,{cwd:root});await ctx.plugin(LocalSandbox,{});
 const target=join(outside,'owner-write.txt');
 await ctx.fs.writeText(await ctx.fs.resolve(target),'owner fixture');
 assert.equal(await ctx.fs.readText(await ctx.fs.resolve(target)),'owner fixture');
 await ctx.plugin(LocalSubprocess);
 await ctx.plugin(SandboxBash,{graceMs:200});
 const result=await (await ctx.shell.execute(ctx.shell.resolve({command:'printf shell-ok > ../outside/owner-shell.txt',workdir:root}))).result();
 assert.equal(result.exitCode,0,result.stderr.text);
 assert.deepEqual(result.sandbox,{mode:'danger-full-access',denied:false});
 assert.equal(readFileSync(join(outside,'owner-shell.txt'),'utf8'),'shell-ok');
 assert.equal(makeOverlay(policy).find(x=>x.id==='permission').config.presets[policy.permission].approval,'never');
});
