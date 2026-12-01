/* Isolated real native Web profile, no model requests, no production service/marker changes. */
import {chromium} from '../../../node_modules/.pnpm/playwright@1.61.1/node_modules/playwright/index.mjs';
import {spawn,spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';
const root=resolve(fileURLToPath(new URL('../../../',import.meta.url)));
const state=join(homedir(),'.local/state/s2-deepseek/startup-acceptance');
const target=join(state,'startup-'+new Date().toISOString().replace(/[^0-9]/g,'').slice(0,14));
mkdirSync(target,{recursive:true,mode:0o700});
const diagnostic=process.argv.includes('--diagnostic');
const traceDiagnostic=process.argv.includes('--trace-diagnostic');
const receipt={diagnostic,started:new Date().toISOString(),scope:'isolated native default Web profile; no production release activation',preflight:[],cold:[],warm:[],trace:[],passed:false};
const save=()=>writeFileSync(join(target,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
const check=()=>spawnSync('/usr/bin/python3',[join(root,'s2-execution/build-runtime.py'),'check'],{cwd:root,encoding:'utf8',timeout:120000});
const requireCheck=()=>{const t=performance.now(),r=check();if(r.status!==0)throw Error('Verified build preflight failed');return {seconds:(performance.now()-t)/1000,detail:JSON.parse(r.stdout)};};
const cleanEnv=world=>({PATH:'/usr/local/bin:/usr/bin:/bin',HOME:world,USER:'faizel',LOGNAME:'faizel',LANG:'C.UTF-8',DSH_HOME:join(world,'home'),DSH_AGENTS_HOME:join(world,'agents'),DSH_TELEMETRY_DISABLED:'1',DEEPSEEK_API_KEY:'keyless-startup-fixture',DEEPSEEK_BASE_URL:'http://127.0.0.1:1',TSX_TSCONFIG_PATH:join(root,'tsconfig.json'),NODE_NO_WARNINGS:'1'});
const median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)];
let browser;
async function openPage(url){
 const t=performance.now();
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'en-US',serviceWorkers:'block'});
 const page=await ctx.newPage();const errors=[];
 page.on('pageerror',()=>errors.push('pageerror'));
 const origin=new URL(url).origin;
 await ctx.route('**/*',route=>{
  const r=route.request();let u;try{u=new URL(r.url())}catch{return route.abort();}
  return u.origin===origin?route.continue():route.abort();
 });
 try{
  const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});
  await page.getByRole('tree',{name:'Sessions',exact:true}).waitFor({state:'visible',timeout:45000});
  const elapsed=(performance.now()-t)/1000;
  if(!response?.ok()||errors.length)throw Error('Actual Web UI readiness failed');
  return elapsed;
 }finally{await ctx.close();}
}
async function coldTrial(i,traced=false){
 const world=mkdtempSync(join(tmpdir(),'s2-dsh-startup-fixture-'));
 let child,closed,output='';
 const tracePath=join(target,'cold-'+i+'.trace');
 try{
  const start=performance.now();
  const pf=diagnostic?{seconds:0}:requireCheck();
  const cli=['/usr/bin/node',join(root,'apps/cli/lib/bin.js'),'web','--no-open','--host','127.0.0.1','--port','0'];
  // Trace only first trial, separately labelled; no real credentials in the isolated child.
  child=spawn(traced?'/usr/bin/strace':cli[0],traced?['-f','--seccomp-bpf','-e','trace=execve,execveat','-o',tracePath,...cli]:cli.slice(1),{cwd:world,env:cleanEnv(world),stdio:['ignore','pipe','pipe'],detached:true});
  let exited=false;
  closed=new Promise(r=>child.once('close',(code,signal)=>{exited=true;r({code,signal});}));
  const url=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Native web listener timeout')),75000);
   const done=(fn,x)=>{clearTimeout(timer);fn(x);};
   const receive=b=>{output=(output+b.toString()).slice(-200000);const m=/dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=[^\s]+)/u.exec(output);if(m)done(resolve,m[1]);};
   child.stdout.on('data',receive);child.stderr.on('data',receive);
   child.once('error',e=>done(reject,e));child.once('close',()=>done(reject,Error('Native Web process ended before readiness')));
  });
  const listener=(performance.now()-start)/1000;
  const browserSeconds=await openPage(url);
  const total=(performance.now()-start)/1000;
  const trial={trial:i,seconds:total,listenerSeconds:listener,browserSeconds,preflightSeconds:pf.seconds,traced,pid:child.pid,ready:true};
  if(traced)receipt.tracedTrial=trial;else receipt.cold.push(trial);save();
  if(!traced&&i===(diagnostic?1:3)){
   for(let n=1;n<=5;n++){
    if(exited)throw Error('Warm service stopped');
    const startWarm=performance.now();const warmCheck=diagnostic?{seconds:0}:requireCheck();const sec=await openPage(url);receipt.warm.push({trial:n,seconds:(performance.now()-startWarm)/1000,browserSeconds:sec,preflightSeconds:warmCheck.seconds,pid:child.pid,ready:true});save();
   }
  }
 }catch(e){
  receipt.coldFailure={trial:i,error:e.message,processOutputAvailable:!!output};
  // Isolated fixture uses only a dummy credential; never store launch tokens or raw process output.
  const matches=output.split('\n').filter(x=>/error|failed|cannot|missing|exception/i.test(x)).slice(-12);
  receipt.coldFailure.diagnosticCategories=matches.map(x=>{const m=x.match(/(?:[A-Za-z]+Error|ERR_[A-Z_]+|ENOENT|EACCES|ECONNREFUSED|failed|missing|cannot)/i);return m?m[0]:'startup-error';});save();throw e;
 }finally{
  if(child?.pid){try{process.kill(-child.pid,'SIGTERM');}catch{};const graceful=await Promise.race([closed,new Promise(r=>setTimeout(()=>r(null),12000))]);if(!graceful){try{process.kill(-child.pid,'SIGKILL');}catch{};await closed;}}
  if(existsSync(tracePath)){
   const lines=readFileSync(tracePath,'utf8').split('\n').filter(x=>/execve(?:at)?\(/.test(x));
   const bad=lines.filter(x=>/execve\("[^"]*\/(?:pnpm|npm|tsc|tsdown|vite)"[^)]*|"(?:pnpm|npm)", "(?:install|run)",|"git", "(?:pull|fetch)"|"(?:build:artifacts|build:web|build:lib)"/.test(x));
   receipt.trace.push({trial:i,execCount:lines.length,forbiddenBuildOrInstallCount:bad.length});save();
   // Store aggregate counts, not fixture process arguments.
   rmSync(tracePath,{force:true});
  }
  rmSync(world,{recursive:true,force:true});
 }
}
try{
 if(existsSync(join(root,'.s2-captain-worker-approved')))throw Error('Expected independent release hold for isolated acceptance');
 if(diagnostic){
  browser=await chromium.launch({headless:true,executablePath:join(homedir(),'.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell')});
  await coldTrial(1,traceDiagnostic);receipt.diagnosticComplete=true;receipt.note='Unverified candidate; diagnostic timing only, no acceptance or promotion';
 }else{
 const before=JSON.parse(readFileSync(join(state,'verified-build.json'),'utf8'));
 receipt.buildRun=before.run;receipt.sourceSHA256=before.source?.sha256;receipt.artifactSHA256=before.artifacts?.sha256;receipt.measurementScope={preflight:'native build validation',cold:'preflight + native compiled CLI startup + new browser context to visible Sessions tree',warm:'preflight + new browser context to visible Sessions tree on same service process'};save();
 for(let i=1;i<=5;i++){receipt.preflight.push({trial:i,...requireCheck()});save();}
 browser=await chromium.launch({headless:true,executablePath:join(homedir(),'.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell')});
 for(let i=1;i<=3;i++)await coldTrial(i);
 await coldTrial(0,true);
 requireCheck();
 const after=JSON.parse(readFileSync(join(state,'verified-build.json'),'utf8'));
 receipt.artifactsUnchanged=before.artifacts.sha256===after.artifacts.sha256&&before.artifacts.identity===after.artifacts.identity;
 receipt.sourceUnchanged=before.source.sha256===after.source.sha256;
 receipt.releaseHoldPreserved=!existsSync(join(root,'.s2-captain-worker-approved'));
 receipt.medians={preflight:median(receipt.preflight.map(x=>x.seconds)),cold:median(receipt.cold.map(x=>x.seconds)),warm:median(receipt.warm.map(x=>x.seconds))};
 receipt.targetsMet=receipt.medians.preflight<=2&&receipt.medians.cold<=15&&receipt.medians.warm<=2;
 receipt.passed=receipt.preflight.length===5&&receipt.cold.length===3&&receipt.warm.length===5&&receipt.trace.length===1&&receipt.trace[0].forbiddenBuildOrInstallCount===0&&receipt.artifactsUnchanged&&receipt.sourceUnchanged&&receipt.releaseHoldPreserved&&receipt.targetsMet;
 }
}catch(e){receipt.error=e.message;receipt.passed=false;}
finally{if(browser)await browser.close();receipt.finished=new Date().toISOString();save();console.log(JSON.stringify({target,receipt}));process.exitCode=(diagnostic?receipt.diagnosticComplete:receipt.passed)?0:1;}
