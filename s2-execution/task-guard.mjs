/** Narrow, monotonic tool policy for one-shot inspection composition only. */
const allowed=new Set(['read','read_image','glob','grep','skill','s2_project_recall','s2_project_memory_status']);
export const inject=['tools'];
export function inspectGuard(execution){
 return allowed.has(execution.name)?undefined:'S2 inspection policy: this task admits read/search/skill/recall tools only.';
}
export function apply(ctx){
 ctx.tools.guard(inspectGuard);
 ctx.on('agent/created',({agent})=>{
  const names=ctx.tools.definitions().map(tool=>tool.name).filter(name=>allowed.has(name));
  agent.ctx.tools.restrict({allow:names});
 });
}
