"use strict";
const {TARGETS,contentHash,canonicalJson}=require('./contracts');
const {validateRunArtifact}=require('./inference');
const IDENTITY_VERSION=require('../../../../config/t20-learning-identities.json').version;
function promotionDecision(m,p){
 const reasons=[],phases=[];
 try{canonicalJson(m);}catch{return {eligible:false,reasons:['nonfinite_metrics'],supportedPhases:[],calibrated:false};}
 for(const [field,threshold] of [['trainMatches','minTrain'],['validationMatches','minValidation'],['testMatches','minTest']])if(!(m[field]>=p[threshold]))reasons.push('insufficient_matches');
 if(m.compatible!==true)reasons.push('incompatible_schema');if(m.untouched!==true)reasons.push('exposed_holdout');
 if(!(m.baselineLoss>0))reasons.push('zero_baseline_loss');else if(!Number.isFinite(m.candidateLoss)||(m.baselineLoss-m.candidateLoss)/m.baselineLoss+1e-12<p.minRelativeGain)reasons.push('insufficient_gain');
 if(!m.improvementCI||!(m.improvementCI[0]>0))reasons.push('uncertain_improvement');
 for(const [phase,d] of Object.entries(m.phases||{}))if(d.matches>=p.minPhaseMatches){if(d.candidateLoss>d.baselineLoss*(1+p.maxPhaseRegression))reasons.push('phase_regression');else phases.push(phase);}
 if(!phases.length)reasons.push('no_supported_phase');let calibrated=false;
 if(m.classification){
  if(['validationPos','validationNeg','testPos','testNeg'].some(k=>!(m[k]>=p.minClassCount)))reasons.push('insufficient_class_support');
  if(!Number.isFinite(m.brierDelta)||m.brierDelta>0)reasons.push('brier_regression');
  calibrated=m.calibrationAssessed===true&&['ece','validationECE'].every(k=>Number.isFinite(m[k])&&m[k]<=p.maxECE);
  if(!calibrated)reasons.push('calibration_failed');
 }
 return {eligible:reasons.length===0,reasons:[...new Set(reasons)].sort(),supportedPhases:phases.sort(),calibrated:calibrated&&!reasons.length};
}
async function checkedRun(client,runKey,target){
 const row=(await client.query(`select r.*,e.body as evaluation,v.status as reservation_status,v.development_only,
  exists(select 1 from public.t20_model_run_event x where x.run_key=r.run_key and x.kind='invalidated') invalidated
  from public.t20_model_run r left join public.t20_evaluation_receipt e on e.run_key=r.run_key
  left join public.t20_evaluation_reservation v on v.id=e.reservation_id where r.run_key=$1`,[runKey])).rows[0];
 if(!row||row.invalidated)throw new Error('missing_or_invalidated_run');
 const {payload,evaluation:e}=row;
 if(payload.parityPassed!==true)throw new Error('model_parity_not_verified');
 const artifact=validateRunArtifact(payload.artifact,payload.artifactHash,{identityVersion:IDENTITY_VERSION});
 if(!TARGETS.includes(target)||!artifact.targets[target])throw new Error('untrained_target');
 if(!e||row.reservation_status!=='exposed'||e.artifactHash!==payload.artifactHash||e.datasetHash!==row.snapshot_hash||contentHash(payload.policy)!==artifact.policyHash||e.policyHash!==artifact.policyHash)throw new Error('invalid_evaluation_receipt');
 const metrics=e.targets?.[target];if(!metrics)throw new Error('missing_target_evaluation');
 const decision=promotionDecision({...metrics,untouched:!row.development_only&&e.untouched===true},payload.policy);
 if(!decision.eligible)throw new Error(`target_gates_failed:${decision.reasons.join(',')}`);
 return {artifact,decision};
}
async function select(client,{runKey,target,actor,reason,family='t20-v1',action='promote'}){
 if(typeof actor!=='string'||!actor.trim()||typeof reason!=='string'||!reason.trim())throw new Error('operator_and_reason_required');
 if(family!=='t20-v1'||!TARGETS.includes(target))throw new Error('invalid_registry_target');
 await client.query('BEGIN');try{
  await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[`registry:${family}:${target}`]);
  const checked=await checkedRun(client,runKey,target);
  if(action==='rollback'&&!(await client.query('select 1 from public.t20_model_selection_event where family=$1 and target=$2 and run_key=$3 limit 1',[family,target,runKey])).rows.length)throw new Error('rollback_requires_previously_reviewed_selection');
  const previous=(await client.query('select * from public.t20_model_registry where family=$1 and target=$2 for update',[family,target])).rows[0];
  const event=(await client.query(`insert into public.t20_model_selection_event(family,target,run_key,previous_run_key,action,actor,reason) values ($1,$2,$3,$4,$5,$6,$7) returning *`,[family,target,runKey,previous?.run_key||null,action,actor.trim(),reason.trim()])).rows[0];
  await client.query(`insert into public.t20_model_registry(family,target,run_key,actor) values ($1,$2,$3,$4) on conflict(family,target) do update set run_key=excluded.run_key,actor=excluded.actor,selected_at=now()`,[family,target,runKey,actor.trim()]);
  await client.query('COMMIT');return {...event,decision:checked.decision};
 }catch(e){await client.query('ROLLBACK');throw e;}
}
const promoteTarget=(client,args)=>select(client,args);
const rollbackTarget=(client,{priorRunKey,...args})=>select(client,{...args,runKey:priorRunKey,action:'rollback'});
async function loadSelection(client,target){
 const selected=(await client.query('select run_key from public.t20_model_registry where family=$1 and target=$2',['t20-v1',target])).rows[0];
 if(!selected)return null;
 try{const {artifact,decision}=await checkedRun(client,selected.run_key,target);return {runKey:selected.run_key,artifact:artifact.targets[target],artifactHash:contentHash(artifact),support:artifact.support[target],phaseScope:decision.supportedPhases,calibrated:decision.calibrated,promoted:true,valid:true,trainCutoff:artifact.trainCutoff,featureVersion:artifact.featureVersion,identityVersion:artifact.identityVersion};}catch{return null;}
}
module.exports={promotionDecision,promoteTarget,rollbackTarget,loadSelection};
