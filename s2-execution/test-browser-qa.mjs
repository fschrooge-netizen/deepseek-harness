import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {browserQA} from './browser-qa.mjs';
test('real Chromium detects viewport overflow and validates healthy local page',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'s2-browser-test-'));
 const server=createServer((req,res)=>{
  res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><h1>S2 fixture</h1>'+(req.url==='/wide'?'<div style="width:2000px">wide</div>':''));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const base='http://127.0.0.1:'+server.address().port;
  const good=await browserQA(base+'/','S2 fixture',{output:join(dir,'good')});
  assert.equal(good.receipt.passed,true,JSON.stringify(good.receipt));
  const bad=await browserQA(base+'/wide','S2 fixture',{output:join(dir,'bad')});
  assert.equal(bad.receipt.passed,false);assert.ok(bad.receipt.checks.every(c=>c.horizontalOverflow));
  await assert.rejects(browserQA('https://example.org','test',{output:dir}));
 }finally{await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true});}
});
