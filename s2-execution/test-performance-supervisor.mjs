import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {S2JobSupervisor} from './supervisor.mjs';
const root=mkdtempSync(join(tmpdir(),'s2-performance-'));
try{
 const a=new S2JobSupervisor('objective-fixture',{root});
 const r=await a.save('running','Original objective',['Functional verification','Project acceptance'],['Deployment receipt verified'],0);
 assert.equal(r.revision,1);
 await assert.rejects(a.save('running','Different objective',[],['x'],1),/Objective changed/);
 await assert.rejects(a.save('complete',r.objective,['Functional verification'],['Deployment receipt verified'],1),/Cannot complete/);
 await assert.rejects(a.save('running',r.objective,[],['GITHUB_TOKEN=fixture-value'],1),/credential material/);
 const resumed=new S2JobSupervisor('objective-fixture',{root});
 assert.deepEqual(await resumed.load(),r);
 assert.equal(statSync(join(root,'jobs','objective-fixture','00000001.json')).mode&0o777,0o600);
 const done=await resumed.save('complete',r.objective,[],['Functional verification and objective acceptance fixture'],1);
 assert.equal(done.revision,2);
 await assert.rejects(a.save('running',r.objective,[],['x'],2),/immutable/);
 console.log('8 objective persistence, negative completion, credential and permission assertions PASS');
}finally{rmSync(root,{recursive:true,force:true})}
