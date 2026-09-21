"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const {buildForecastCards}=require('../src/learning/reportIntegration');
const {safeLearningView}=require('../../api/src/services/learningReportView');
const {FEATURE_NAMES,FEATURE_VERSION}=require('../src/learning/contracts');
const golden=require('../../../ml/tests/fixtures/parity.json');
const rulePlan={bowlingPlan:[{title:'Bowler A: powerplay',action:'Use conditionally after XI confirmation.',observation:'Observed prior phase figures',evidenceRefs:['match:1']}]};
const history={identityVersion:'t20-identities-v1',matches:[]};
const scenario={kind:'over',state:{innings:1,legalBalls:36,score:40,wickets:2,phase:'middle',strikerId:'s',nonStrikerId:'n',ballsBowled:{a:6},ballsFaced:{},priorDotStreak:0,lastBowlerId:'b',availabilityConfirmed:true},matchId:'future',innings:1,eventBoundary:37,mode:'prospective',opponent:'East Bay Blazers',availableAt:'2026-09-20T10:00:00Z'};
const selection={artifact:golden.targets.find(t=>t.artifact.target==='over_runs').artifact,phaseScope:['middle'],promoted:true,valid:true,calibrated:false,support:Object.fromEntries(FEATURE_NAMES.map(k=>[k,[-100,1000]])),featureVersion:FEATURE_VERSION,identityVersion:history.identityVersion,runKey:'run-one',artifactHash:'a'.repeat(64),trainCutoff:'2026-09-01'};
test('no scenario or shadow preserves named rules with no numerical confidence',()=>{
 const out=buildForecastCards({rulePlan,scenario:null,players:[],registry:{},history,cutoff:'2026-09-20'});
 assert.equal(out.plan.bowlingPlan[0].title,rulePlan.bowlingPlan[0].title);assert.equal(out.learning.status,'fallback');assert.equal(out.plan.bowlingPlan[0].forecasts,undefined);
 const shadow=buildForecastCards({rulePlan,scenario,players:[{id:'a',name:'Bowler A',ballsBowled:6,available:true}],registry:{over_runs:{...selection,promoted:false}},history,cutoff:'2026-09-20'});
 assert.equal(shadow.decisionDrafts.length,0);
});
test('only validated runs appear; unknown player and eligibility/context fail closed',()=>{
 const args={rulePlan,scenario,players:[{id:'a',name:'Bowler A',ballsBowled:6,available:true}],registry:{over_runs:selection},history,cutoff:'2026-09-20'};
 const result=buildForecastCards(args);assert.equal(result.decisionDrafts.length,1);assert.equal(result.plan.bowlingPlan[0].forecasts[0].target,'over_runs');
 assert.equal(result.decisionDrafts[0].features.candidateBallsBowled,6);
 assert.equal(result.decisionDrafts[0].observableState.score,40);
 assert.equal(result.decisionDrafts[0].observableState.strikerId,'s');
 for(const changes of [{players:[{id:'unresolved:a',available:true,ballsBowled:6}]},{scenario:{...scenario,state:{...scenario.state,availabilityConfirmed:false}}},{scenario:{...scenario,state:{...scenario.state,phase:null}}},{registry:{over_runs:{...selection,identityVersion:'wrong'}}}])assert.equal(buildForecastCards({...args,...changes}).decisionDrafts.length,0);
});
test('safe GET view checks registry once, suppresses invalid numbers, preserves stored history',async()=>{
 const built=buildForecastCards({rulePlan,scenario,players:[{id:'a',name:'Bowler A',ballsBowled:6,available:true}],registry:{over_runs:selection},history,cutoff:'2026-09-20'});
 const analysis={tacticalGamePlan:built.plan,learning:built.learning};const original=JSON.stringify(analysis);const queries=[];
 const client={query:async(sql)=>{queries.push(sql);return {rows:[]};}};
 for(let i=0;i<2;i++){
 const view=await safeLearningView(client,analysis);assert.equal(view.analysis.tacticalGamePlan.bowlingPlan[0].forecasts,undefined);assert.equal(view.analysis.tacticalGamePlan.bowlingPlan[0].learning.status,'invalidated');
 }
 assert.equal(queries.length,2);assert.ok(queries.every(q=>! /insert|update|ball_event|batting_innings/i.test(q)));assert.equal(JSON.stringify(analysis),original);
 const legacy=await safeLearningView(client,{});assert.deepEqual(legacy.analysis,{});assert.equal(queries.length,2);
});
test('over reports reject mid-over, fractional and terminal game states before creating forecasts',()=>{
 const args={rulePlan,scenario,players:[{id:'a',name:'Bowler A',ballsBowled:6,available:true}],registry:{over_runs:selection},history,cutoff:'2026-09-20'};
 for(const change of [{legalBalls:37},{legalBalls:36.5},{legalBalls:120,phase:'death'},{wickets:10},{innings:2,target:40},{score:-1}]){
  const out=buildForecastCards({...args,scenario:{...scenario,state:{...scenario.state,...change}}});
  assert.equal(out.decisionDrafts.length,0,JSON.stringify(change));assert.equal(out.plan.bowlingPlan[0].forecasts,undefined);
 }
});
