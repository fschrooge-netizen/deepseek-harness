/** Advisory specialist selection; the native agent remains responsible for execution. */
export function delegationPreference(objective, {strategy, review, autonomous, taskClass, permission}) {
 const text=objective.trim();
 if(review)return {mode:'native-review',roles:[],reason:'existing scoped review workflow'};
 if(permission!=='danger-full-access')return {mode:'direct',roles:[],reason:'retain explicit execution scope'};
 if(/\b(?:no (?:subagents|delegation|parallel work)|do not (?:delegate|spawn (?:agents|subagents))|(?:work|execute) sequentially|single agent only)\b/i.test(text))return {mode:'direct',roles:[],reason:'explicit direct-work preference'};
 if(strategy==='ptc')return {mode:'native-ptc',roles:[],reason:'explicit native PTC workflow'};
 if(taskClass==='quick-inspection')return {mode:'direct',roles:[],reason:'small task; avoid agent startup overhead'};
 const parallel=/\b(?:parallel(?:ly)?|delegat(?:e|ion)|subagents|independent(?:ly)?|separate (?:modules|workstreams|components))\b/i.test(text);
 const roles=[];
 if(/\b(?:architecture|architectural|design|dependencies|migration|integration)\b/i.test(text))roles.push('architecture');
 if(/\b(?:debug|diagnos(?:e|is)|root cause|regression|investigate|audit)\b/i.test(text))roles.push('diagnostics');
 if(/\b(?:security|authentication|authorization|vulnerabilit(?:y|ies))\b/i.test(text))roles.push('security-review');
 if(/\b(?:implement|fix|develop|refactor|repair|build)\b/i.test(text))roles.push('implementation');
 if(/\b(?:test(?:s|ing)?|verify|verification|regression|quality assurance|review)\b/i.test(text))roles.push('verification');
 if(autonomous||parallel||((taskClass==='complex-reasoning'||taskClass==='plugin-engineering')&&roles.length>=2))return {mode:'evaluate-delegation',roles,reason:autonomous?'persistent objective':parallel?'independent work requested or mentioned':'multiple specialist concerns'};
 return {mode:'direct',roles:[],reason:'no clear independent work identified'};
}

export function delegationGuidance(preference) {
 if(preference.mode!=='evaluate-delegation')return '';
 const roles=preference.roles.length?` Candidate specialties: ${preference.roles.join(', ')}.`:'';
 return 'Execution guidance: evaluate whether native subagents will materially improve this task.'+roles+' Use direct execution for dependent or small work. For independent work, use existing subagent or subagent_fork tools only when available. Give each child one non-overlapping objective, relevant context, explicit write scope (or read-only assignment), and acceptance evidence. Use native shared task dependencies when the board is enabled. Avoid duplicating investigations or delegating the same write scope concurrently; finish dependent work in order. Keep model/provider choices within the existing owner-selected settings. Reconcile child results and verify required outcomes before the final answer. This is advisory, not a new permission or completion gate.';
}
