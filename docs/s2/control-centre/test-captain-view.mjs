import {chromium} from '../../../node_modules/.pnpm/playwright@1.61.1/node_modules/playwright/index.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const state=join(homedir(),'.local/state/s2-deepseek/control-centre');
const token=readFileSync(join(state,'access.token'),'utf8').trim();
const out=join(state,'captain-acceptance');mkdirSync(out,{recursive:true,mode:0o700});
const browser=await chromium.launch({headless:true,executablePath:join(homedir(),'.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell')});
const results=[];
try{
 const rejected=await fetch('http://127.0.0.1:3081/api/captain');assert.equal(rejected.status,401);
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const context=await browser.newContext({viewport,permissions:['clipboard-read','clipboard-write']});
  const page=await context.newPage();const errors=[];
  page.on('pageerror',()=>errors.push('pageerror'));page.on('console',m=>{if(m.type()==='error')errors.push('console-error')});
  try{
   await page.goto('http://127.0.0.1:3081/#'+token,{waitUntil:'domcontentloaded',timeout:20000});
   await page.waitForFunction(()=>document.querySelectorAll('#requirements .req').length===43,{},{timeout:25000});
   await page.locator('[data-tab="captain"]').click();
   await page.waitForFunction(()=>document.querySelectorAll('#captain-prompts .prompt-card').length===10,{},{timeout:25000});
   const expected=await page.evaluate(async()=>{const r=await fetch('/api/captain',{headers:{Authorization:'Bearer '+sessionStorage.getItem('s2-control-token')}});return r.json()});
   const checks=await page.locator('#captain-health .run').count(),ledger=await page.locator('#captain-ledger .req').count(),prompts=await page.locator('#captain-prompts .prompt-card').count();
   assert.equal(checks,12);assert.equal(ledger,expected.ledger.length);assert.equal(prompts,10);assert.equal(await page.locator('#captain-priorities .req').count(),13);assert.ok((await page.locator('#captain-limits').textContent()).includes('migration 005 and owner-scoped CRUD verified'));
   const gate=await page.locator('#captain-gate').textContent();assert.ok(gate.includes(expected.worker.gate));assert.ok(gate.includes('Signed-in job test pending'));
   await page.locator('#captain-search').fill('DEV-01');assert.equal(await page.locator('#captain-ledger .req').count(),1);
   await page.locator('#captain-search').fill('');
   const card=page.locator('#captain-prompts .prompt-card').first();
   const prompt=await card.locator('textarea').inputValue();
   await card.getByRole('button',{name:'Copy prompt'}).click();
   await card.getByRole('button',{name:'Copied',exact:true}).waitFor({timeout:5000});
   assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),prompt);
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+2);
   assert.ok(!overflow);assert.equal(errors.length,0);
   assert.equal(await page.locator('.captain-link').getAttribute('href'),'https://ai.s2tech.co.za/captain');
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.screenshot({path:join(out,viewport.width+'-captain.png'),timeout:10000});
   results.push({viewport,ok:true,checks,ledger,prompts,clipboard:true,overflow,errors:errors.length});
  }catch(e){results.push({viewport,ok:false,error:e.name,message:String(e.message).slice(0,180),errors:errors.length});}
  finally{await context.close();}
 }
}finally{await browser.close();}
const receipt={at:new Date().toISOString(),unauthorizedRejected:true,results,passed:results.length===2&&results.every(x=>x.ok)};
writeFileSync(join(out,'browser-receipt.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(receipt));process.exitCode=receipt.passed?0:1;
