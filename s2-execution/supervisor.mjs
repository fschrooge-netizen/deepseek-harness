import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {containsS2Secret} from '../packages/core/agent-loop/src/s2-redaction.ts';
const defaultRoot=()=>path.join(process.env.USERPROFILE||process.env.HOME,'.dsh','s2-execution');
const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,70}$/.test(id)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(id);
const validText=(x,max)=>typeof x==='string'&&x.trim()&&x.length<=max;
const validList=x=>Array.isArray(x)&&x.length<=100&&x.every(s=>validText(s,2000));
export class S2JobSupervisor{
 constructor(jobName,{root=defaultRoot()}={}){
  if(!validId(jobName))throw Error('Invalid job ID');
  this.jobName=jobName;this.dir=path.join(root,'jobs',jobName);
 }
 async load(){
  if(!fs.existsSync(this.dir))return {job:this.jobName,revision:0};
  const list=fs.readdirSync(this.dir).filter(f=>/^\d{8}\.json$/.test(f)).sort();
  if(!list.length)return {job:this.jobName,revision:0};
  const record=JSON.parse(fs.readFileSync(path.join(this.dir,list.at(-1)),'utf8'));
  if(record.job!==this.jobName||record.revision!==Number(list.at(-1).slice(0,8)))throw Error('Invalid journal; preserve and inspect');
  return record;
 }
 async save(state,objective,remaining,evidence,expectedRevision){
  if(!['planned','running','blocked','complete'].includes(state)||!validText(objective,4000)||!validList(remaining)||!validList(evidence))throw Error('Invalid checkpoint');
  if([objective,...remaining,...evidence].some(containsS2Secret))throw Error('Checkpoint contains possible credential material');
  if(state==='complete'&&(remaining.length||!evidence.length))throw Error('Cannot complete without evidence and empty remaining list');
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error('Explicit expected revision required');
  const current=await this.load();
  if(current.revision!==expectedRevision)throw Error('Revision conflict; read status first');
  if(current.state==='complete')throw Error('Completed job immutable; create new job for additional work');
  if(current.revision&&current.objective!==objective)throw Error('Objective changed; create a separately authorized job');
  const value={job:this.jobName,revision:current.revision+1,state,objective,remaining,evidence,at:new Date().toISOString()};
  if(value.revision>99999999)throw Error('Revision limit reached');
  fs.mkdirSync(this.dir,{recursive:true,mode:0o700});
  const temp=path.join(this.dir,'.'+randomUUID()+'.tmp');
  const target=path.join(this.dir,String(value.revision).padStart(8,'0')+'.json');
  try{
   const fd=fs.openSync(temp,'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(value,null,2)+'\n');fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
   // Publish an entirely written immutable revision, refusing concurrent overwrites.
   try{fs.linkSync(temp,target)}catch(e){if(e.code==='EEXIST')throw Error('Revision conflict; read status first');throw e}
  }finally{if(fs.existsSync(temp))fs.unlinkSync(temp)}
  return value;
 }
}
