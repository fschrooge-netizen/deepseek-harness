import {chromium} from '../../../node_modules/.pnpm/playwright@1.61.1/node_modules/playwright/index.mjs';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
const home=homedir(),state=join(home,'.local/state/s2-deepseek'),out=join(state,'skill-acceptance');
const receipt={at:new Date().toISOString(),checks:[],passed:false};
let browser;
try{
 let url;
 for(let n=0;n<120&&!url;n++){
  url=/http:\/\/127\.0\.0\.1:3080\/\?token=[A-Za-z0-9._~%+-]+/.exec(readFileSync(join(state,'local-web.log'),'utf8'))?.[0];
  if(!url)await new Promise(r=>setTimeout(r,500));
 }
 if(!url)throw Error('No local preview URL');
 browser=await chromium.launch({headless:true,executablePath:join(home,'.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell')});
 const context=await browser.newContext({viewport:{width:1440,height:900},locale:'en-US',serviceWorkers:'block'});
 await context.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:3080'?route.continue():route.abort());
 const page=await context.newPage();const errors=[];
 page.on('response',async r=>{if(!r.url().includes('/api/skills/list'))return;try{const j=await r.json();const skills=j.result?.value?.skills;if(Array.isArray(skills)){receipt.catalog={count:skills.length,canonical:skills.filter(x=>x.path?.startsWith(join(home,'.local/share/s2-skills')+'/')||x.path?.startsWith(join(home,'.dsh/skills')+'/')).length,expected:['s2-pnpm-single-store','copywriting','ui-cloner','mine-claude-md'].map(name=>({name,found:skills.some(x=>x.name===name),modelInvocable:skills.find(x=>x.name===name)?.modelInvocable}))};console.log('Skill RPC',r.status(),JSON.stringify(receipt.catalog));}}catch{console.log('Skill RPC',r.status());}});
 page.on('pageerror',()=>errors.push('pageerror'));
 const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
 await page.getByRole('tree',{name:'Sessions',exact:true}).waitFor({state:'visible',timeout:60000});
 receipt.checks.push({name:'actual-web',passed:!!response?.ok()});
 const input=page.locator('[data-composer-input][contenteditable="true"]').first();
 if(!await input.isVisible()){
  const add=page.getByRole('button',{name:'Add workspace',exact:true}).first();
  if(await add.isVisible()){
   await add.click();console.log('Opened workspace picker');
   const dialog=page.getByRole('dialog',{name:'Select Workspace Directory'});
   await dialog.waitFor({timeout:15000});
   await dialog.getByRole('button',{name:'Edit path'}).click();
   const path=dialog.getByRole('textbox',{name:'Edit path'});
   await path.fill(join(home,'dev/deepseek-harness'));await path.press('Enter');
   await dialog.getByRole('button',{name:'Open',exact:true}).click();console.log('Selected canonical workspace');
  }
 }
 await input.waitFor({state:'visible',timeout:45000});console.log('Composer editable');
 for(const [skill,query] of [['s2-pnpm-single-store','s2-pnpm'],['copywriting','copywrit'],['ui-cloner','ui-clon'],['mine-claude-md','mine-claude']]){
  console.log('Checking '+skill);await input.click();await page.keyboard.press('ControlOrMeta+A');await page.keyboard.type('/'+query);
  const menu=page.getByRole('listbox',{name:'Trigger suggestions'});
  try{await menu.getByRole('option',{name:new RegExp(skill)}).first().waitFor({timeout:15000});}catch(e){receipt.menuDiagnostic={query,menuCount:await menu.count(),options:await menu.getByRole('option').count(),composerHasQuery:(await input.textContent())?.includes('/'+query)};throw e;}
  receipt.checks.push({name:'live-menu:'+skill,passed:true});
  await input.click();await page.keyboard.press('ControlOrMeta+A');await page.keyboard.press('Backspace');
 }
 receipt.checks.push({name:'browser-no-page-errors',passed:errors.length===0});
 receipt.checks.push({name:'native-alias',passed:realpathSync(join(home,'.dsh/skills'))===realpathSync(join(home,'.local/share/s2-skills'))});
 receipt.passed=receipt.checks.every(c=>c.passed);
 await context.close();
}catch(e){receipt.error=e.name+': '+String(e.message).split('\n')[0].replace(/token=[^&\s]+/g,'token=[redacted]').slice(0,180);}
finally{if(browser)await browser.close();writeFileSync(join(out,'live-web.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(receipt));process.exitCode=receipt.passed?0:1;}
