import {chromium} from '../node_modules/.pnpm/playwright@1.61.1/node_modules/playwright/index.mjs';
import {mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';

export async function browserQA(url,expected,{output=join(homedir(),'.local/state/s2-deepseek/browser-qa',randomUUID())}={}){
 const target=new URL(url);
 if(target.protocol!=='http:'||target.hostname!=='127.0.0.1'||!target.port||target.username||target.password||target.search||target.hash)throw Error('LOOPBACK_HTTP_URL_REQUIRED');
 if(typeof expected!=='string'||!expected.trim()||expected.length>200)throw Error('VISIBLE_EXPECTATION_REQUIRED');
 mkdirSync(output,{recursive:true,mode:0o700});
 const receipt={target:target.origin+target.pathname,started:new Date().toISOString(),checks:[],passed:false};
 let browser;
 try{
  const installed=join(homedir(),'.cache/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell');
  // Reuse the existing installed browser; do not download a second binary.
  const executablePath=existsSync(chromium.executablePath())?undefined:installed;
  browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});
  receipt.browserVersion=browser.version();
  for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
   const context=await browser.newContext({viewport,serviceWorkers:'block'});
   const page=await context.newPage();const errors=[],badResponses=[];
   page.on('pageerror',()=>errors.push('pageerror'));
   page.on('console',msg=>{if(msg.type()==='error')errors.push('console-error')});
   page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(target.origin+'/'))badResponses.push(r.status())});
   await context.route('**/*',route=>{
    const r=route.request();let u;try{u=new URL(r.url())}catch{return route.abort()}
    return u.origin===target.origin&&['GET','HEAD'].includes(r.method())?route.continue():route.abort();
   });
   let check={viewport,passed:false};
   try{
    const response=await page.goto(target.href,{waitUntil:'domcontentloaded',timeout:20000});
    await page.getByText(expected,{exact:false}).first().waitFor({state:'visible',timeout:8000});
    const dimensions=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
    await page.screenshot({path:join(output,viewport.width+'.png'),fullPage:false,timeout:10000});
    check={...check,http:response?.status()??null,visible:true,horizontalOverflow:dimensions.scroll>dimensions.width+2,errors:errors.length,badResponses:badResponses.length};
    check.passed=!!response?.ok()&&!check.horizontalOverflow&&!errors.length&&!badResponses.length;
   }catch{check={...check,reason:'navigation-or-visible-expectation-failed',errors:errors.length,badResponses:badResponses.length};}
   finally{await context.close();}
   receipt.checks.push(check);
  }
  receipt.passed=receipt.checks.length===2&&receipt.checks.every(c=>c.passed);
 }catch{receipt.reason='browser-launch-or-context-failed';}
 finally{if(browser)await browser.close();receipt.finished=new Date().toISOString();writeFileSync(join(output,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});}
 return {receipt,output};
}
if(process.argv[1]&&process.argv[1].endsWith('/browser-qa.mjs')){
 browserQA(process.argv[2],process.argv[3]).then(({receipt,output})=>{console.log(JSON.stringify({receipt,output}));process.exitCode=receipt.passed?0:1;}).catch(()=>{console.error('BROWSER_QA_INPUT_FAILED');process.exitCode=1;});
}
