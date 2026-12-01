import {realpathSync,statSync} from 'node:fs';
import {resolve,relative,isAbsolute} from 'node:path';

export const REVIEW_SCRIPT='const results = await parallel(args.files.map(file => () => agent("Read only the file "+file+" and report specific correctness issues with line references. Do not modify anything."))); if (results.some(x => x === null)) throw Error("REVIEW_CHILD_FAILED"); return results;';
export function safeRelative(file){
 return typeof file==='string' && file.length<=180 && /^[A-Za-z0-9_./-]+$/.test(file) && !isAbsolute(file)
  && file.split('/').every(part=>part && part!=='.' && part!=='..' && !part.startsWith('.') && !/^(?:node_modules|credentials?|secrets?|private|local-auth|id_rsa|id_ed25519)(?:[.-]|$)/i.test(part))
  && !/\.(?:pem|key|p12|pfx|env)$/i.test(file);
}
export function parseReview(text){
 if(!/^review workflow\s*:/i.test(text))return null;
 const files=text.replace(/^review workflow\s*:/i,'').trim().split(',').map(s=>s.trim());
 if(files.length<1||files.length>2||new Set(files).size!==files.length||!files.every(safeRelative))throw Error('REVIEW_REQUIRES_ONE_OR_TWO_SAFE_RELATIVE_FILES');
 return {files};
}
export function checkedFile(root,file){
 if(!safeRelative(file))return null;
 try{
  const path=resolve(root,file),real=realpathSync(path),rel=relative(root,real);
  const info=statSync(real);
  return real===path&&!isAbsolute(rel)&&!rel.startsWith('..')&&info.isFile()&&info.nlink===1?real:null;
 }catch{return null;}
}
export function reviewObjective(review){
 return 'Run the existing native workflow tool exactly once with these JSON arguments: '+JSON.stringify({script:REVIEW_SCRIPT,meta:{name:'s2-bounded-review',description:'Read-only independent source review'},args:{files:review.files}})+'. Use the actual workflow result, do not simulate children. Report each file outcome and explicitly report any failure. No edits.';
}
export function makeReviewGuard(root,files){
 if(!Array.isArray(files)||files.length<1||files.length>2||new Set(files).size!==files.length||!files.every(f=>checkedFile(root,f)))throw Error('REVIEW_FILE_NOT_APPROVED');
 let started=false;
 const allowed=new Set(files.map(f=>resolve(root,f)));
 return execution=>{
  const args=execution.arguments;
  if(execution.name==='read'){
   if(typeof args?.file_path!=='string')return 'Review requires an approved file.';
   const path=resolve(root,args.file_path);
   if(allowed.has(path)&&checkedFile(root,relative(root,path))===path)return;
  }
  if(execution.name==='workflow'&&!started&&args?.script===REVIEW_SCRIPT&&args?.meta?.name==='s2-bounded-review'&&args?.run_in_background!==true&&JSON.stringify(args?.args?.files)===JSON.stringify(files)){
   started=true;return;
  }
  return 'S2 review: only the approved files and one exact foreground review workflow are allowed.';
 };
}
