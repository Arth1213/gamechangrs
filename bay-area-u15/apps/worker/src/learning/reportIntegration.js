"use strict";
const {FEATURE_VERSION,verifiedKey,validDate,contentHash}=require('./contracts');
const {featuresAt,observableState,validDecisionState}=require('./features');
const {historyFor,phaseAt,createHistory}=require('./history');
const {eligibleCandidates}=require('./eligibility');
const {validatedForecast}=require('./inference');
const fallback=(cutoff,reason='No validated model for this scenario')=>({status:'fallback',modelVersion:null,cutoff,evaluatedScope:[],calibrated:false,reason});
function buildForecastCards({rulePlan,scenario,players=[],registry={},history={matches:[]},cutoff}){
 const plan=JSON.parse(JSON.stringify(rulePlan)),decisionDrafts=[];
 const learning=fallback(cutoff,'Historical evidence and conditional scouting options; no executable future state supplied.');
 for(const items of Object.values(plan))if(Array.isArray(items))for(const item of items)if(item&&typeof item==='object'&&item.title){item.learning=fallback(cutoff);delete item.forecasts;}
 if(!scenario||!['over','entry'].includes(scenario.kind)||!validDate(cutoff)||!scenario.state||!['powerplay','middle','death'].includes(scenario.state.phase)||scenario.state.phase!==phaseAt(scenario.state.legalBalls))return {plan,learning,decisionDrafts};
 const {state,kind}=scenario;
 if(!validDecisionState(state,kind))return {plan,learning,decisionDrafts};
 const eligible=eligibleCandidates({kind:kind==='over'?'bowler':'batter',players:players.filter(p=>verifiedKey(p.id)),state});
 const index=createHistory(history.matches,cutoff),options=[];
 for(const player of eligible.eligible){
  if(kind==='over'&&state.ballsBowled?.[player.id]!==player.ballsBowled)continue;
  const prior=historyFor(history.matches,{date:cutoff,phase:state.phase,task:kind,playerKey:player.id,opponent:scenario.opponent,index});
  const features=featuresAt({...state,candidateId:player.id},prior),forecasts=[];
  for(const target of kind==='over'?['over_runs','over_wicket','over_dot_fraction']:['entry_runs6','entry_dismissed6']){
   const selected=registry[target];
   if(!selected||selected.featureVersion!==FEATURE_VERSION||selected.identityVersion!==history.identityVersion||!validDate(selected.trainCutoff)||selected.trainCutoff>=cutoff)continue;
   const result=validatedForecast({selection:selected,phase:state.phase,features});if(result.status!=='estimate')continue;
   const disclosure={status:'promoted',modelVersion:selected.runKey,cutoff:selected.trainCutoff,evaluatedScope:selected.phaseScope,phase:state.phase,calibrated:selected.calibrated,target};
   forecasts.push({target,value:result.value,learning:disclosure,artifactHash:selected.artifactHash});
   decisionDrafts.push({mode:scenario.mode==='prospective'?'prospective':'retrospective',availableAt:scenario.availableAt||null,matchId:scenario.matchId||null,innings:state.innings,eventBoundary:scenario.eventBoundary??null,kind,candidateId:player.id,observableState:observableState(state,player.id),features,forecast:{target,value:result.value},artifactHash:selected.artifactHash,runKey:selected.runKey,evidenceRefs:[`model:${selected.runKey}`]});
  }
  if(!forecasts.length)continue;
  const seasons=Object.fromEntries(['2025','2026'].map(y=>[y,history.matches.filter(m=>m.date<cutoff&&m.date.startsWith(y)&&m.innings.some(i=>i.events.some(e=>kind==='over'?e.bowlerId===player.id:e.strikerId===player.id))).length]));
  options.push({player,forecasts,observation:`${prior.player.balls} prior ${state.phase} balls; ${prior.opponent.balls} against this opposition. MiLC 2025: ${seasons['2025']} matches; 2026: ${seasons['2026']} matches.`});
 }
 const value=(o,t)=>o.forecasts.find(f=>f.target===t)?.value;
 const purposes=kind==='over'?[['Containment','over_runs',1],['Strike option','over_wicket',-1]]:[['Scoring option','entry_runs6',-1],['Survival option','entry_dismissed6',1]];
 const cards=[];
 for(const [purpose,target,direction] of purposes){
  const ranked=options.filter(o=>value(o,target)!=null).sort((a,b)=>direction*(value(a,target)-value(b,target))||a.player.id.localeCompare(b.player.id));
  for(const [rank,o] of ranked.entries())cards.push({title:`${o.player.name||o.player.id} · ${state.phase} · ${purpose}`,team:scenario.opponent,
   action:`${rank===0?'First statistical option':'Alternative'} for this exact state. Confirm selection with the captain; this is not proof of a causal advantage.`,
   bullets:[`${o.player.name||o.player.id}: ${purpose.toLowerCase()} for the ${state.phase}.`,o.observation],observation:o.observation,
   evidenceRefs:o.forecasts.map(f=>`model:${f.learning.modelVersion}`),playerIds:[o.player.id],learning:o.forecasts.find(f=>f.target===target).learning,forecasts:o.forecasts});
 }
 const section=kind==='over'?'bowlingPlan':'battingScenarios';plan[section]=[...cards,...(plan[section]||[])];
 if(decisionDrafts.length)learning.reason='Validated estimates are labeled per target and scenario below. Other advice remains rule-based.';
 return {plan,learning,decisionDrafts};
}
async function persistDecisionDrafts(client,report,candidate){
 if(!candidate.decisionDrafts?.length)return;
 const repo=require('./repository').createLearningRepository(client);
 for(const draft of candidate.decisionDrafts){
  const run=(await client.query('select snapshot_hash from public.t20_model_run where run_key=$1',[draft.runKey])).rows[0];if(!run)throw new Error('decision_model_missing');
  await repo.appendDecision({decisionKey:contentHash({revision:report.report_revision_key,draft}),reportId:Number(report.id),snapshotHash:run.snapshot_hash,runKey:draft.runKey,payload:draft});
 }
}
module.exports={buildForecastCards,persistDecisionDrafts};
