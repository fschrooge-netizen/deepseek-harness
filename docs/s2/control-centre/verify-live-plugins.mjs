/* Read-only owner-profile acceptance. Never install, enable, disable, or send a model turn. */
import {chromium} from '../../../node_modules/.pnpm/playwright@1.61.1/node_modules/playwright/index.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const home=homedir(),state=join(home,'.local/state/s2-deepseek'),out=join(state,'plugin-acceptance');
const build=JSON.parse(readFileSync(join(state,'startup-acceptance/verified-build.json'),'utf8'));
if(!['local-ready','verified'].includes(build.state))throw Error('Current local artifacts not verified');
const servicePid=()=>execFileSync('systemctl',['--user','show','s2-deepseek-local-web.service','-p','MainPID','--value'],{encoding:'utf8'}).trim();
const receipt={at:new Date().toISOString(),buildRun:build.run,buildSource:build.source.sha256,artifactSHA256:build.artifacts.sha256,passed:false,checks:[]};
let browser;
const save=()=>writeFileSync(join(out,'live-plugin-receipt.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
const safeName=x=>typeof x==='string'&&/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+(?:\/[a-z0-9._-]+)*$/i.test(x)?x:'[local or builtin specifier]';
try{
 const pid=servicePid();if(pid==='0')throw Error('No local preview process');
 let url;
 for(let n=0;n<120&&!url;n++){
  const log=readFileSync(join(state,'local-web.log'),'utf8');
  url=/http:\/\/127\.0\.0\.1:3080\/\?token=[A-Za-z0-9._~%+-]+/.exec(log)?.[0];
  if(!url)await new Promise(r=>setTimeout(r,500));
 }
 if(!url)throw Error('Local Web launch token not available');
 browser=await chromium.launch({headless:true,executablePath:join(home,'.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell')});
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'en-US',serviceWorkers:'block'});
 const page=await ctx.newPage(),errors=[];
 page.on('pageerror',()=>errors.push('pageerror'));
 await ctx.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:3080'?route.continue():route.abort());
 const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
 await page.getByRole('tree',{name:'Sessions',exact:true}).waitFor({state:'visible',timeout:60000});
 receipt.checks.push({name:'actual-local-web-ui',passed:!!response?.ok()});
 const data=await page.evaluate(async()=>{
  async function remote(method){
   const r=await fetch('/api/'+method,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'client-request',rpcId:'s2-compatibility-'+method.replace('/','-'),method,payload:{args:{}}})});
   if(!r.ok)throw Error('Remote HTTP '+r.status);
   const body=await r.json();if(!body.result?.ok)throw Error('Remote did not return success');
   return body.result.value;
  }
  const inventory=await remote('pluginInventory/list');
  const bundles=await remote('pluginManager/listBundles');
  // Return only lifecycle/selection metadata, not raw config, diagnostic text or credentials.
  return {management:inventory.managementAvailable,entries:inventory.entries.map(({moduleName,enabled,fiberPhase})=>({moduleName,enabled,fiberPhase})),
   presets:(inventory.agentPresets??[]).map(p=>({id:p.id,broken:!!p.broken,rows:p.rows.map(({moduleName,enabled,fiberPhase})=>({moduleName,enabled,fiberPhase}))})),
   bundles:bundles.map(({name,enabled,error,official,availability})=>({name,enabled,error:!!error,official,availability}))};
 });
 receipt.entries=data.entries.map(r=>({...r,moduleName:safeName(r.moduleName)}));
 receipt.presets=data.presets.map(p=>({...p,rows:p.rows.map(r=>({...r,moduleName:safeName(r.moduleName)}))}));
 receipt.bundles=data.bundles.map(r=>({...r,name:safeName(r.name)}));
 const failed=data.entries.filter(r=>r.enabled&&r.fiberPhase==='failed');
 const pending=data.entries.filter(r=>r.enabled&&r.fiberPhase!=='active');
 const badBundles=data.bundles.filter(r=>r.enabled&&r.error);
 const experimental=data.entries.filter(r=>r.enabled&&typeof r.moduleName==='string'&&r.moduleName.includes('dsh-experimental-'));
 receipt.counts={entries:data.entries.length,enabled:data.entries.filter(r=>r.enabled).length,active:data.entries.filter(r=>r.fiberPhase==='active').length,failedEnabled:failed.length,pendingEnabled:pending.length,bundles:data.bundles.length,enabledBrokenBundles:badBundles.length,presets:data.presets.length,brokenPresets:data.presets.filter(p=>p.broken).length,enabledExperimental:experimental.length};
 receipt.pending=pending.map(r=>({moduleName:safeName(r.moduleName),phase:r.fiberPhase}));
 receipt.checks.push({name:'live-inventory',passed:data.entries.length>0&&failed.length===0&&data.presets.every(p=>!p.broken)},{name:'bundle-health',passed:badBundles.length===0},{name:'experimental-isolation',passed:experimental.length===0});
 const button=page.getByRole('button',{name:'Plugins',exact:true}).first();
 if(await button.isVisible()){await button.click();await page.locator('[data-plugin-panel]').waitFor({timeout:30000});receipt.checks.push({name:'native-plugin-manager-visible',passed:true});}
 else receipt.checks.push({name:'native-plugin-manager-visible',passed:false});
 receipt.checks.push({name:'browser-no-page-errors',passed:errors.length===0},{name:'same-local-process',passed:servicePid()===pid});
 receipt.passed=receipt.checks.every(c=>c.passed);
 await ctx.close();
}catch(e){receipt.error=e.name+': '+String(e.message).split('\n')[0].replace(/token=[^&\s]+/g,'token=[redacted]').slice(0,180);}
finally{if(browser)await browser.close();receipt.finished=new Date().toISOString();save();console.log(JSON.stringify({passed:receipt.passed,counts:receipt.counts,checks:receipt.checks,error:receipt.error,pending:receipt.pending}));process.exitCode=receipt.passed?0:1;}
