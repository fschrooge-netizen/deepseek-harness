/* Use the actual shipped native provider and registry; never execute skill scripts. */
import {Context} from '../../../vendor/cordis/lib/index.js';
import SkillRegistry from '../../../packages/skill/skill/lib/index.js';
import * as SkillFilesystem from '../../../packages/skill/skill-filesystem/lib/index.js';
import {realpathSync,readdirSync,existsSync,readFileSync,writeFileSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join,dirname,relative} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const home=homedir(),native=join(home,'.local/share/s2-skills'),state=join(home,'.local/state/s2-deepseek/skill-acceptance');
const root=process.argv[2]??native;
const temp=mkdtempSync(join(tmpdir(),'s2-skill-audit-'));
const checks=[],rows=[];
async function run(config,fn){
 const ctx=new Context();
 try{await ctx.plugin(SkillRegistry);await ctx.plugin(SkillFilesystem,{watch:false,...config});return await fn(ctx.skills);}
 finally{await ctx.fiber.dispose();}
}
try{
 const dirs=readdirSync(root,{withFileTypes:true}).filter(x=>x.isDirectory()&&existsSync(join(root,x.name,'SKILL.md'))).map(x=>x.name).sort();
 await run({includeDefaultRoots:false,customSkillDirs:[root]},async registry=>{
  const snap=await registry.snapshot({});
  const summary=snap.skills;
  for(const s of summary){
   const loaded=await registry.get(s.name,{});
   const path=realpathSync(loaded.path);
   assert.ok(path.startsWith(realpathSync(root)+'/'),'skill escaped canonical root');
   assert.ok(loaded.content.length>0,'empty skill body');
   rows.push({name:s.name,folder:relative(realpathSync(root),dirname(path)),fileSHA256:createHash('sha256').update(readFileSync(path)).digest('hex'),invocation:s.invocation,bytes:Buffer.byteLength(loaded.content),resourceBase:loaded.resourceBase?.kind});
  }
  const found=new Set(rows.map(x=>x.folder));
  checks.push({name:'every-bundle-discovers-and-loads',passed:dirs.every(x=>found.has(x))&&rows.length===dirs.length&&snap.complete!==false,missing:dirs.filter(x=>!found.has(x)),directories:dirs.length,loaded:rows.length});
  checks.push({name:'unknown-skill-denied',passed:await registry.get('s2-nonexistent-audit-skill',{})===undefined});
 });
 if(process.argv[3]==='--canonical'){
  assert.equal(realpathSync(join(home,'.dsh/skills')),realpathSync(native));
  const project=join(temp,'project');mkdirSync(join(project,'.git'),{recursive:true});
  for(const mode of ['interactive','headless']){
   const config=mode==='interactive'?{dshHome:join(home,'.dsh'),agentsHome:join(home,'.agents')}:{dshHome:native,agentsHome:join(home,'.agents'),customSkillDirs:[native]};
   await run(config,async registry=>{
    const snap=await registry.snapshot({cwd:project});
    const matching=snap.skills.filter(s=>s.path&&realpathSync(s.path).startsWith(realpathSync(native)+'/'));
    checks.push({name:mode+'-canonical-catalog',passed:matching.length===rows.length&&new Set(matching.map(s=>s.name)).size===rows.length&&snap.complete!==false,loaded:matching.length,total:snap.skills.length});
   });
  }
  const projectSkill=join(project,'.agents/skills',rows[0].name);mkdirSync(projectSkill,{recursive:true});
  writeFileSync(join(projectSkill,'SKILL.md'),'---\nname: '+rows[0].name+'\ndescription: Project precedence fixture\n---\nProject-only fixture body.\n');
  await run({dshHome:join(home,'.dsh'),agentsHome:join(home,'.agents')},async registry=>{
   const loaded=await registry.get(rows[0].name,{cwd:project});
   checks.push({name:'project-override-preserved',passed:loaded.source==='project-agents'&&loaded.content==='Project-only fixture body.'});
  });
 }
}finally{rmSync(temp,{recursive:true,force:true});}
const receipt={at:new Date().toISOString(),root:realpathSync(root),checks,rows,passed:checks.every(x=>x.passed)};
mkdirSync(state,{recursive:true,mode:0o700});
writeFileSync(join(state,process.argv[3]==='--canonical'?'native-loader.json':'staging-loader.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({passed:receipt.passed,checks,loaded:rows.length,userInvocable:rows.filter(r=>r.invocation.userInvocable).length,modelInvocable:rows.filter(r=>r.invocation.modelInvocable).length}));
process.exitCode=receipt.passed?0:1;
