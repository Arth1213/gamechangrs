"use strict";
// Read-only projection. Stored report/decision audit records are never rewritten on GET.
const TARGETS=['over_runs','over_wicket','over_dot_fraction','entry_runs6','entry_dismissed6'];
async function safeLearningView(client,input){
 const analysis=JSON.parse(JSON.stringify(input));
 const claims=Object.values(analysis.tacticalGamePlan||{}).filter(Array.isArray).flat().filter(c=>c&&typeof c==='object'&&c.title);
 const runKeys=[...new Set(claims.flatMap(c=>c.forecasts||[]).map(f=>f.learning?.modelVersion).filter(Boolean))];
 let rows=[];
 if(runKeys.length)try{rows=(await client.query(`/* learning-report:validity (bounded, read only) */
  select r.run_key,r.payload->>'artifactHash' artifact_hash,g.target,e.body->'targets'->g.target metrics
  from public.t20_model_run r join public.t20_model_registry g on g.run_key=r.run_key
  join public.t20_evaluation_receipt e on e.run_key=r.run_key
  join public.t20_evaluation_reservation v on v.id=e.reservation_id
  where r.run_key=any($1::text[]) and g.family='t20-v1' and v.status='exposed' and not v.development_only
  and not exists(select 1 from public.t20_model_run_event x where x.run_key=r.run_key and x.kind='invalidated')`,[runKeys])).rows;}catch(error){if(!['42P01','42703'].includes(error.code))throw error;}
 const withdrawn=new Set();
 for(const claim of claims){
  if(!claim.forecasts?.length)continue;
  const valid=claim.forecasts.filter(f=>{
   const meta=f.learning,row=rows.find(r=>r.run_key===meta?.modelVersion&&r.target===f.target&&r.artifact_hash===f.artifactHash);
   const phase=row?.metrics?.phases?.[meta?.phase];
   return !!row&&TARGETS.includes(f.target)&&Number.isFinite(f.value)&&meta?.status==='promoted'&&meta.target===f.target&&meta.evaluatedScope?.includes(meta.phase)&&phase?.matches>0&&(!['over_wicket','entry_dismissed6'].includes(f.target)||meta.calibrated===true);
  });
  // The ranked action depends on its own target, not another surviving metric.
  const basis=valid.find(f=>f.target===claim.learning?.target&&f.learning.modelVersion===claim.learning?.modelVersion);
  if(basis){claim.forecasts=valid;claim.learning=basis.learning;}
  else withdrawn.add(claim);
 }
 for(const [key,items] of Object.entries(analysis.tacticalGamePlan||{}))if(Array.isArray(items))analysis.tacticalGamePlan[key]=items.filter(item=>!withdrawn.has(item));
 return {analysis,learning:analysis.learning};
}
module.exports={safeLearningView};
