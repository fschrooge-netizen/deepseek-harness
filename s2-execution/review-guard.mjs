import {makeReviewGuard} from './review-workflow.mjs';
export const inject=['tools'];
export function apply(ctx){
 const files=JSON.parse(process.env.S2_REVIEW_FILES??'null');
 const guard=makeReviewGuard(process.cwd(),files);
 ctx.tools.guard(guard);
 ctx.on('agent/created',({agent})=>{
  const names=ctx.tools.definitions().map(t=>t.name).filter(n=>n==='read'||n==='workflow');
  agent.ctx.tools.restrict({allow:names});
 });
}
