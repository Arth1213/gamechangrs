"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const {createTestDatabase}=require('./helpers/learningTestDb');
const {createLearningRepository}=require('../src/learning/repository');
const {promoteTarget,rollbackTarget,loadSelection,promotionDecision}=require('../src/learning/promotion');
const {contentHash,FEATURE_VERSION,FEATURE_NAMES}=require('../src/learning/contracts');
const {reserveEvaluation,exposeEvaluation,recordEvaluation}=require('../src/learning/evaluationReservations');
const policy=require('../../../config/t20-learning-policy.json');
const fixture=require('../../../ml/tests/fixtures/parity.json');
const identityVersion=require('../../../config/t20-learning-identities.json').version;
let db,repo;
const metrics={trainMatches:40,validationMatches:12,testMatches:11,baselineLoss:1,candidateLoss:.9,improvementCI:[.01,.1],classification:false,phases:{middle:{matches:5,baselineLoss:1,candidateLoss:.95}},compatible:true,untouched:true};
test.before(async()=>{db=await createTestDatabase();await db.migrate('20260921010000_t20_learning_ledger.sql');await db.migrate('20260921012000_t20_learning_control.sql');repo=createLearningRepository(db.client);});
test.after(async()=>{if(db)await db.close();});
async function seed(key,n,changes={},artifactIdentityVersion=identityVersion){
 const hash=String(n).repeat(64),a=fixture.targets[0].artifact;
 const artifact={family:'t20-v1',datasetHash:hash,policyHash:contentHash(policy),identityVersion:artifactIdentityVersion,featureVersion:FEATURE_VERSION,trainCutoff:'2025-09-19',targets:{over_runs:a},software:{test:true},seed:policy.seed,config:{},support:{over_runs:Object.fromEntries(FEATURE_NAMES.map(k=>[k,[0,100]]))}};
 const artifactHash=contentHash(artifact),configHash=contentHash({n});
 await repo.putSnapshot({hash,manifest:{test:true,sourceRevisions:[{matchId:String(n),rawRevision:'a'.repeat(64)}]}});await repo.putRun({runKey:key,snapshotHash:hash,payload:{artifact,artifactHash,policy,parityPassed:true,...changes}});
 const r=await reserveEvaluation(db.client,{datasetHash:hash,policyHash:contentHash(policy),testMatchIds:[String(n)],modelFamily:'t20-v1',configHash});await exposeEvaluation(db.client,r.id);
 await recordEvaluation(db.client,{reservationId:r.id,runKey:key,body:{datasetHash:hash,policyHash:contentHash(policy),configHash,artifactHash:changes.artifactHash||artifactHash,evaluationCodeHash:'test-code',targets:{over_runs:metrics}}});
}
test('promotion rechecks evidence, requires operator, preserves all reports',async()=>{
 await seed('good',1);
 await assert.rejects(promoteTarget(db.client,{runKey:'good',target:'over_runs'}),/operator/);
 const before=(await db.client.query('select * from public.grizzlies_match_analysis_report order by id')).rows;
 await promoteTarget(db.client,{runKey:'good',target:'over_runs',actor:'operator',reason:'reviewed local test'});
 assert.equal((await loadSelection(db.client,'over_runs')).runKey,'good');
 assert.deepEqual((await db.client.query('select * from public.grizzlies_match_analysis_report order by id')).rows,before);
});
test('forged eligible flag, corrupt artifact and missing parity never promote',async()=>{
 assert.equal(promotionDecision({...metrics,eligible:true,candidateLoss:2},policy).eligible,false);
 await seed('no-parity',2,{parityPassed:false});await assert.rejects(promoteTarget(db.client,{runKey:'no-parity',target:'over_runs',actor:'operator',reason:'test'}),/parity/);
 await seed('bad-hash',3,{artifactHash:'bad'});
 await assert.rejects(promoteTarget(db.client,{runKey:'bad-hash',target:'over_runs',actor:'operator',reason:'test'}),/artifact/);
});
test('an obsolete identity map cannot replace the selected model',async()=>{
 const before=(await db.client.query('select * from public.t20_model_registry')).rows;
 await seed('old-identities',5,{},'obsolete-identity-map');
 await assert.rejects(promoteTarget(db.client,{runKey:'old-identities',target:'over_runs',actor:'operator',reason:'stale identity test'}),/invalid_run_artifact/);
 assert.deepEqual((await db.client.query('select * from public.t20_model_registry')).rows,before);
});
test('invalidation suppresses selected run immediately; reviewed rollback preserves history',async()=>{
 await seed('new',4);await promoteTarget(db.client,{runKey:'new',target:'over_runs',actor:'operator',reason:'test'});
 const {safeLearningView}=require('../../api/src/services/learningReportView');
 const selected=await loadSelection(db.client,'over_runs');
 const learning={status:'promoted',modelVersion:'new',cutoff:'2025-09-19',phase:'middle',evaluatedScope:['middle'],calibrated:false,target:'over_runs'};
 const stored={tacticalGamePlan:{bowlingPlan:[{title:'QA',learning,forecasts:[{target:'over_runs',value:7,artifactHash:selected.artifactHash,learning}]}]}};
 assert.equal((await safeLearningView(db.client,stored)).analysis.tacticalGamePlan.bowlingPlan[0].forecasts[0].value,7);
 const {enqueueValidatedLearning,SERIES_KEYS}=require('../src/learning/jobs');
 const corrected=await enqueueValidatedLearning({client:db.client,seriesKey:SERIES_KEYS[0],matchRevisions:[{matchId:'4',revision:'b'.repeat(64)}],validation:{publishReady:false},enabled:true});
 assert.equal(corrected.queued,false);
 assert.equal((await safeLearningView(db.client,stored)).analysis.tacticalGamePlan.bowlingPlan[0].forecasts,undefined);
 assert.equal(stored.tacticalGamePlan.bowlingPlan[0].forecasts[0].value,7);
 assert.equal(await loadSelection(db.client,'over_runs'),null);
 await assert.rejects(promoteTarget(db.client,{runKey:'new',target:'over_runs',actor:'operator',reason:'test'}),/invalidated/);
 await rollbackTarget(db.client,{family:'t20-v1',target:'over_runs',priorRunKey:'good',actor:'operator',reason:'restore reviewed incumbent'});
 assert.equal((await loadSelection(db.client,'over_runs')).runKey,'good');
});
