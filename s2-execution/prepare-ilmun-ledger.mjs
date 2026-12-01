// Reconcile existing R6 inputs without modifying original assets or production data.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {S2JobSupervisor} from './supervisor.mjs';
const workspace='H:/S2 Digital Systems/Ilmun Noor/2026-11-25 - Interactive Course Progression and AI Production';
const base=path.join(workspace,'R6-private-production');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const audit=read(path.join(base,'R6-INPUT-AUDIT.json'));
const queue=read(path.join(workspace,'PRODUCTION-QUEUE-SEED.json'));
assert.equal(audit.records.length,144);assert.equal(queue.lessons.length,144);
const ids=new Set(audit.records.map(r=>r.lesson_id));assert.equal(ids.size,144);
const rows=audit.records.map(r=>{
 assert.match(r.lesson_id,/^IN-[A-Z]+-[A-Z]+-L\d{2}$/);
 const folder=path.join(base,r.lesson_id),manifest=path.join(folder,'manifest.json');
 const m=read(manifest);assert.equal(m.lesson_id,r.lesson_id);
 assert.equal(m.artwork_count,r.artwork_count);
 return {lesson_id:r.lesson_id,manifest,source_count:r.source_count,artwork_count:r.artwork_count,
  existing_status:m.status,media_complete:m.media_complete===true,publication_authorized:false,
  next:m.media_complete===true?'verify_existing_media':r.artwork_count===7?'prepare_draft_segments':'reconcile_missing_artwork'};
});
const pilot=rows.find(r=>r.lesson_id==='IN-QUR-FOUNDATION-L01');assert(pilot);
const pilotDir=path.dirname(pilot.manifest);
const pilotFiles=['source-script.md','S01.png','S02.png','S03.png','S04.png','THUMB.png','TITLE.png','QUIZ.png','draft-narration-sample.wav','motion-proof.mp4','REVIEW.html'];
const assets=pilotFiles.map(name=>{const f=path.join(pilotDir,name),b=fs.readFileSync(f);assert(b.length>0);return {name,path:f,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')}});
const script=fs.readFileSync(path.join(pilotDir,'source-script.md'),'utf8');
const timings=[...script.matchAll(/^###\s+(\d{2}:\d{2})[^\r\n]*$/gm)].map(m=>({start:m[1],heading:m[0].replace(/^###\s+/,'')}));
assert(timings.length>=6);
const out=path.join(process.env.USERPROFILE||process.env.HOME,'.dsh','s2-execution','ilmun-noor-r6-readiness');
fs.mkdirSync(out,{recursive:true});
const report={schema:1,at:new Date().toISOString(),status:'INPUTS_RECONCILED_NOT_RENDERED',source:base,
 total:rows.length,completeArt:rows.filter(r=>r.artwork_count===7).length,mediaComplete:rows.filter(r=>r.media_complete).length,
 priority:rows.filter(r=>r.artwork_count===7&&!r.media_complete).map(r=>r.lesson_id),
 pilot:{lesson_id:pilot.lesson_id,assets,timings,notes:'Existing 15-second motion proof and draft audio are not full lesson media. Next: generate full private generic narration and align independently animated scenes. Religious review pending.'},rows};
const dest=path.join(out,'ledger-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');
fs.writeFileSync(dest,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const job=new S2JobSupervisor('ilmun-noor-r6-private-preparation');
const current=await job.load();
if(current.revision===0){
 await job.save('running','Prepare and verify private R6 lesson packages under existing authorization',['Complete full first pilot narration and motion','Reconcile missing artwork','Verify each lesson package','Preserve academic and publication gates'],['144 existing R6 manifests reconciled','Pilot source and 11 existing assets hashed','Ledger: '+dest],0);
}
console.log(JSON.stringify({total:report.total,completeArt:report.completeArt,mediaComplete:report.mediaComplete,pilotFiles:assets.length,pilotSegments:timings.length,ledger:dest,checkpointRevision:(await job.load()).revision}));
