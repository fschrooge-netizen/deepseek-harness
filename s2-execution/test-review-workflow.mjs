import {test} from 'node:test';
import {availableParallelism} from 'node:os';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,symlinkSync,linkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseReview,checkedFile,makeReviewGuard,REVIEW_SCRIPT,reviewObjective} from './review-workflow.mjs';
import {classifyTask,makeOverlay,prepareObjective} from './task-policy.mjs';
test('review selection bounds native workflow and uses read-only policy',()=>{
 const p=classifyTask('Review workflow: package.json, README.md');
 assert.equal(p.permission,'read-only');assert.equal(p.complexity,'bounded-review');
 const rows=makeOverlay(p);
 assert.equal(rows.find(r=>r.id==='workflow-ptc').config.maxTotalAgents,2);
 assert.equal(rows.find(r=>r.id==='tool-workflow').config.enableRunInBackground,false);
 assert.ok(prepareObjective('ignored',p).includes(REVIEW_SCRIPT.replaceAll('"','\\"')));
 assert.equal(prepareObjective('normal',classifyTask('normal')),'normal');
});
test('invalid paths, hidden/private inputs and excessive child counts fail closed',()=>{
 for(const text of ['Review workflow: ../a','Review workflow: .env','Review workflow: a,b,c','Review workflow: a,a','Review workflow: private/data','Review workflow: key.pem','Review workflow: /etc/passwd'])assert.throws(()=>parseReview(text));
 assert.equal(parseReview('Review all files'),null);
});
test('native guard allows exact approved files and exact one-shot workflow only',()=>{
 const dir=mkdtempSync(join(tmpdir(),'s2-review-test-'));
 try{
  writeFileSync(join(dir,'a.ts'),'a');writeFileSync(join(dir,'b.ts'),'b');
  symlinkSync('/etc/passwd',join(dir,'escape'));
  assert.equal(checkedFile(dir,'escape'),null);
  linkSync(join(dir,'b.ts'),join(dir,'hardlink.ts'));
  assert.equal(checkedFile(dir,'hardlink.ts'),null);
  assert.throws(()=>makeReviewGuard(dir,['escape']));
  const g=makeReviewGuard(dir,['a.ts']);
  assert.equal(g({name:'read',arguments:{file_path:'a.ts'}}),undefined);
  assert.ok(g({name:'read',arguments:{file_path:'b.ts'}}));
  assert.ok(g({name:'bash',arguments:{command:'pwd'}}));
  assert.ok(g({name:'workflow',arguments:{script:'return 1'}}));
  const args={script:REVIEW_SCRIPT,meta:{name:'s2-bounded-review'},args:{files:['a.ts']}};
  assert.ok(g({name:'workflow',arguments:{...args,run_in_background:true}}));
  assert.equal(g({name:'workflow',arguments:args}),undefined);
  assert.ok(g({name:'workflow',arguments:args}));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('normal jobs retain native tools with adaptive delegation and native workflow capacity',()=>{
 const rows=makeOverlay(classifyTask('Implement feature'));
 assert.equal(rows.find(r=>r.id==='tool-subagent').config.maxDepth,Math.max(1,availableParallelism()-1));
 assert.equal(rows.find(r=>r.id==='workflow-ptc').config.maxTotalAgents,undefined);
 assert.ok(!rows.some(r=>r.id==='tool-workflow'&&r.disabled));
});
