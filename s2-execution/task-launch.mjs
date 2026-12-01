import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {classifyTask,makeOverlay,launchArgs,prepareObjective,validSessionId,resumedPolicy} from './task-policy.mjs';

async function main(){
 const chunks=[];
 for await(const chunk of process.stdin)chunks.push(chunk);
 const objective=Buffer.concat(chunks).toString('utf8');
 const home=homedir();
 let routeReceipt;
 try{routeReceipt=JSON.parse(readFileSync(join(home,'.config/s2-ai-gateway/dsh-route-probes.json'),'utf8'));}catch{}
 const argv=process.argv.slice(2);
 let sessionId,previousStrategy;
 if(argv.length){if(argv.length!==3||argv[0]!=='--resume'||!validSessionId(argv[1]))throw Error('INVALID_RESUME');[,sessionId,previousStrategy]=argv;}
 const policy=sessionId?resumedPolicy(objective,previousStrategy,{routeReceipt,home}):classifyTask(objective,{routeReceipt,home});
 const dir=mkdtempSync(join(tmpdir(),'s2-task-policy-'));
 const patch=join(dir,'task.patch.yml');
 try{
  // JSON is a valid YAML document; no objective text enters the overlay.
  writeFileSync(patch,JSON.stringify(makeOverlay(policy)),{mode:0o600});
  console.log(JSON.stringify({type:'s2_strategy',strategy:policy.strategy,permission:policy.permission,complexity:policy.complexity,requestedModel:policy.selection,taskClass:policy.taskClass,delegation:policy.delegation,routingReason:policy.routingReason,reasoningMode:policy.reasoningMode,reasoningEffort:policy.reasoningEffort,deadlineSeconds:policy.deadlineSeconds}));
  const child=spawn(join(home,'.local/bin/s2-dsh'),launchArgs(policy,patch,sessionId),{stdio:['pipe','inherit','inherit'],detached:false,env:{...process.env,S2_DSH_INITIAL_REASONING_MODE:policy.reasoningMode,S2_REVIEW_FILES:policy.review?JSON.stringify(policy.review.files):'',S2_WORKSPACE_GUARD_MODE:policy.permission,DSH_PERMISSION_MODE:policy.permission}});
  const terminate=()=>{try{child.kill('SIGTERM')}catch{}};
  process.on('SIGTERM',terminate);process.on('SIGINT',terminate);
  try{
   child.stdin.on('error',()=>{});child.stdin.end(prepareObjective(objective,policy));
   const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve(code??(signal?128:1)));});
   process.exitCode=code;
  }finally{process.off('SIGTERM',terminate);process.off('SIGINT',terminate);}
 }finally{rmSync(dir,{recursive:true,force:true});}
}
main().catch(()=>{console.error('S2_TASK_LAUNCH_FAILED');process.exitCode=1;});
