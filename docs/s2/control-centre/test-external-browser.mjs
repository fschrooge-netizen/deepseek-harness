import {chromium} from '../../../node_modules/.pnpm/playwright@1.61.1/node_modules/playwright/index.mjs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {mkdtempSync,writeFileSync,mkdirSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const out=join(homedir(),'.local/state/s2-deepseek/external-plugin-evaluation/20261130');
const child=spawn('python3',['-u','-c',[
'import server',
'class Fixture(server.Handler):',
' def do_POST(self): self.send_data(405,{"error":"read-only fixture"})',
's=server.ThreadingHTTPServer(("127.0.0.1",0),Fixture)',
'server.PORT=s.server_address[1]',
'server.TOKEN="synthetic-browser-fixture"',
'print(server.PORT,flush=True)',
's.serve_forever()'
].join('\n')],{cwd:import.meta.dirname,stdio:['ignore','pipe','pipe']});
child.stderr.resume();
const rl=createInterface({input:child.stdout});
let browser;
const results=[];
try{
 const [port]=await once(rl,'line');
 const origin='http://127.0.0.1:'+port;
 assert.equal((await fetch(origin+'/api/plugins')).status,401);
 browser=await chromium.launch({headless:true,executablePath:join(homedir(),'.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell')});
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const context=await browser.newContext({viewport,serviceWorkers:'block'});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',()=>errors.push('pageerror'));
  await context.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
  try{
   await page.goto(origin+'/#synthetic-browser-fixture',{waitUntil:'domcontentloaded'});
   await page.locator('[data-tab="plugins"]').click();
   await page.waitForFunction(()=>document.querySelectorAll('#external-results .external-entry').length===24,{},{timeout:30000});
   const count=await page.locator('#external-results .external-entry').count();
   await page.locator('#external-search').fill('Context Mode');
   const searchCount=await page.locator('#external-results .external-entry').count();
   await page.locator('#external-results summary').first().click();
   const details=await page.locator('#external-results .external-entry[open]').textContent();
   const expanded=details.includes('Elastic-2.0')&&details.includes('Benchmark:')&&details.includes('Rollback:');
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+2);
   const noLeak=await page.evaluate(()=>!location.hash);
   await page.screenshot({path:join(out,'catalog-'+viewport.width+'.png')});
   await page.locator('#external-search').fill('');
   await page.locator('#external-filter').selectOption('RESTRICTED');
   const restricted=await page.locator('#external-results .external-entry').count();
   results.push({viewport,count,searchCount,expanded,overflow,noLeak,restricted,errors:errors.length,passed:count===24&&searchCount===1&&expanded&&!overflow&&noLeak&&restricted>0&&errors.length===0});
  }catch(e){results.push({viewport,passed:false,error:e.name})}
  finally{await context.close()}
 }
}finally{
 if(browser)await browser.close();
 rl.close();child.kill();await once(child,'exit').catch(()=>{});
}
const receipt={at:new Date().toISOString(),scope:'actual source control-centre HTTP handler and browser, isolated synthetic authentication, no production Captain activation',results,passed:results.length===2&&results.every(x=>x.passed)};
writeFileSync(join(out,'browser-receipt.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify(receipt));process.exitCode=receipt.passed?0:1;
