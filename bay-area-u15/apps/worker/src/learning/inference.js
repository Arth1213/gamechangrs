"use strict";
const {FEATURE_NAMES,FEATURE_VERSION,TARGETS,contentHash,canonicalJson}=require('./contracts');
const CLASSIFIERS=new Set(['over_wicket','entry_dismissed6']);
const KEYS=['schemaVersion','target','featureNames','impute','mean','scale','coef','intercept','link','clip','calibrator'].sort();
function validateArtifact(a){
 const bad=()=>{throw new Error('invalid_artifact');};
 if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).sort().join()!==KEYS.join()||a.schemaVersion!==1||!TARGETS.includes(a.target))bad();
 if(JSON.stringify(a.featureNames)!==JSON.stringify(FEATURE_NAMES)||!Number.isFinite(a.intercept))bad();
 for(const k of ['impute','mean','scale','coef'])if(!Array.isArray(a[k])||a[k].length!==FEATURE_NAMES.length||!a[k].every(Number.isFinite))bad();
 if(a.scale.some(x=>x<=0)||a.link!==(CLASSIFIERS.has(a.target)?'logistic':'identity'))bad();
 const clip=CLASSIFIERS.has(a.target)?[1e-12,1-1e-12]:a.target==='over_dot_fraction'?[0,1]:[0,null];
 if(JSON.stringify(a.clip)!==JSON.stringify(clip))bad();
 if(a.calibrator!==null&&(!CLASSIFIERS.has(a.target)||!a.calibrator||Object.keys(a.calibrator).sort().join()!=='intercept,slope'||!Number.isFinite(a.calibrator.slope)||!Number.isFinite(a.calibrator.intercept)))bad();
 if(Buffer.byteLength(canonicalJson(a))>1048576)bad();return a;
}
function predictTarget(a,features){
 validateArtifact(a);let raw=a.intercept;
 for(let i=0;i<a.featureNames.length;i++){
  const x=features[a.featureNames[i]]==null?a.impute[i]:features[a.featureNames[i]];
  if(!Number.isFinite(x))throw new Error('nonfinite_feature');raw+=(x-a.mean[i])/a.scale[i]*a.coef[i];
 }
 let value=raw;
 if(a.link==='logistic'){const z=a.calibrator?raw*a.calibrator.slope+a.calibrator.intercept:raw;value=z>=0?1/(1+Math.exp(-z)):Math.exp(z)/(1+Math.exp(z));}
 if(a.clip[0]!==null)value=Math.max(a.clip[0],value);if(a.clip[1]!==null)value=Math.min(a.clip[1],value);
 if(!Number.isFinite(raw)||!Number.isFinite(value))throw new Error('nonfinite_prediction');return {raw,value};
}
function validateRunArtifact(artifact,expectedHash,{identityVersion}={}){
 const keys=['family','datasetHash','policyHash','identityVersion','featureVersion','trainCutoff','targets','software','seed','config','support'].sort();
 if(!artifact||Object.keys(artifact).sort().join()!==keys.join()||Buffer.byteLength(canonicalJson(artifact))>1048576||contentHash(artifact)!==expectedHash||artifact.family!=='t20-v1'||artifact.featureVersion!==FEATURE_VERSION||identityVersion&&artifact.identityVersion!==identityVersion)throw new Error('invalid_run_artifact');
 if(!artifact.targets||Object.keys(artifact.targets).length>5)throw new Error('invalid_run_targets');
 for(const [key,a] of Object.entries(artifact.targets)){
  validateArtifact(a);if(key!==a.target)throw new Error('invalid_run_target');
  const support=artifact.support?.[key];
  if(!support||Object.keys(support).sort().join()!==[...FEATURE_NAMES].sort().join())throw new Error('invalid_support');
  for(const range of Object.values(support))if(range!==null&&(!Array.isArray(range)||range.length!==2||!range.every(Number.isFinite)||range[0]>range[1]))throw new Error('invalid_support_range');
 }
 return artifact;
}
function validatedForecast({selection,phase,features}){
 const fallback=reason=>({status:'fallback',reason});
 if(!selection?.valid||!selection.promoted)return fallback('unvalidated_model');
 try{
  const a=validateArtifact(selection.artifact);
  const context=['innings2','phasePowerplay','phaseMiddle','phaseDeath','score','wickets','ballsRemaining'];
  if(a.target.startsWith('over_'))context.push('candidateBallsBowled','candidateOversRemaining');
  if(features.innings2===1)context.push('runsRequired','requiredRate');
  if(context.some(k=>features[k]==null||!Number.isFinite(features[k])))return fallback('unknown_context');
  const innings=features.innings2===0?1:features.innings2===1?2:null;
  const legalBalls=120-features.ballsRemaining;
  if(!require('./features').validDecisionState({innings,legalBalls,score:features.score,wickets:features.wickets,target:features.score+features.runsRequired},a.target.startsWith('over_')?'over':'entry'))return fallback('invalid_task_state');
  const phaseFlags={powerplay:'phasePowerplay',middle:'phaseMiddle',death:'phaseDeath'};
  if(!phaseFlags[phase]||Object.entries(phaseFlags).some(([p,k])=>features[k]!==Number(p===phase))||require('./history').phaseAt(legalBalls)!==phase)return fallback('inconsistent_phase');
  if(!selection.phaseScope?.includes(phase))return fallback('unsupported_phase');
  if(CLASSIFIERS.has(a.target)&&!selection.calibrated)return fallback('uncalibrated_probability');
  if(!selection.support)return fallback('missing_support');
  for(const key of FEATURE_NAMES){const v=features[key],range=selection.support[key];if(v!=null&&(!range||!Number.isFinite(v)||v<range[0]||v>range[1]))return fallback('outside_training_support');}
  return {status:'estimate',...predictTarget(a,features)};
 }catch{return fallback('invalid_artifact_or_features');}
}
module.exports={CLASSIFIERS,validateArtifact,validateRunArtifact,predictTarget,validatedForecast};
