"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const {observeDecision,reconcileOutcomes}=require('../src/learning/outcomes');
const {recordFeedback}=require('../src/learning/feedback');
const {createTestDatabase}=require('./helpers/learningTestDb');
const {createLearningRepository}=require('../src/learning/repository');
const state={version:'t20-state-v1',innings:2,legalBalls:30,score:40,wickets:2,target:160,strikerId:'s',nonStrikerId:'n',strikerBalls:12,nonStrikerBalls:6,candidateBallsBowled:6,lastBowlerId:'source:b',priorDotStreak:1};
const d={mode:'prospective',createdAt:'2026-09-18T10:00:00Z',availableAt:'2026-09-18T10:00:00Z',matchId:'2376',innings:2,eventBoundary:30,kind:'over',candidateId:'source:a',observableState:state};
const source={verified:true,sourceRevision:'r1',availableAt:'2026-09-19T12:00:00Z',date:'2026-09-19',matchId:'2376',innings:2,eventBoundary:30,actualPlayerId:'source:a',outcome:{over_runs:8},observableState:state};
test('same event/player but different or unknown actual state is not a measured forecast',()=>{
 for(const change of [{score:20},{wickets:5},{legalBalls:36},{target:170},{strikerId:'other'},{candidateBallsBowled:12}])assert.equal(observeDecision(d,{...source,observableState:{...state,...change}}).status,'unobserved');
 assert.equal(observeDecision({...d,observableState:undefined},source).status,'unobserved');
 assert.equal(observeDecision(d,{...source,observableState:undefined}).status,'unobserved');
});
test('source loader carries replayed pre-event state into outcome comparison',async()=>{
 const {rawMatch,sourceOptions}=require('./helpers/t20LearningFixtures');const raw=rawMatch(),opts=sourceOptions();
 const {sourceRevision}=require('../src/learning/runtimeAdapters'),{SERIES_KEYS}=require('../src/learning/jobs');
 const revision=sourceRevision(raw,opts.playerSources),availableAt=new Date(opts.availableAt);
 const client={query:async(sql,params)=>{
  if(sql.includes('select m.id'))return {rows:params[0]===SERIES_KEYS[0]?[{id:1}]:[]};
  if(sql.includes('grizzlies-match-analysis:load'))return {rows:[raw]};
  if(sql.includes('from public.player'))return {rows:Object.entries(opts.playerSources).map(([id,p])=>({id,source_system:p.sourceSystem,league_name:p.league,source_player_id:p.sourceId}))};
  if(sql.includes('from public.t20_learning_source'))return {rows:[{revision,available_at:availableAt}]};throw Error('unexpected_query');
 }};
 const decision={id:'replayed',payload:{...d,matchId:'1',innings:1,eventBoundary:7,candidateId:'cricclubs:MiLC:4'}};
 const [actual]=await require('../src/learning/outcomes').loadVerifiedOutcomes({client,decisions:[decision]});
 assert.equal(actual.verified,true);assert.equal(actual.observableState.score,6);assert.equal(actual.observableState.legalBalls,6);
 assert.equal(actual.observableState.lastBowlerId,'cricclubs:MiLC:3');
 const matching={...decision.payload,createdAt:'2026-09-17T10:00:00Z',availableAt:'2026-09-17T10:00:00Z',observableState:actual.observableState};
 assert.equal(observeDecision(matching,actual).status,'observed');
 assert.equal(observeDecision({...matching,observableState:{...actual.observableState,wickets:5}},actual).status,'unobserved');
});
test('exact prior decision only; unused, unavailable, retrospective and timing differ',()=>{
 assert.equal(observeDecision(d,source).status,'observed');
 assert.equal(observeDecision(d,{...source,actualPlayerId:'source:b'}).status,'not_used');
 assert.equal(observeDecision(d,{...source,confirmedUnavailableIds:['source:a']}).status,'unavailable');
 for(const bad of [{mode:'retrospective'},{kind:'scouting'},{createdAt:'2026-09-19T10:00:00Z'},{createdAt:null},{availableAt:null},{innings:1},{eventBoundary:29},{matchId:null}])assert.equal(observeDecision({...d,...bad},source).status,'unobserved');
 assert.equal(observeDecision(d,{...source,outcome:null}).status,'unobserved');
 assert.equal(observeDecision(d,{...source,verified:false}).status,'unobserved');
 assert.equal(observeDecision({...d,createdAt:'2026-09-19T10:00:00Z'}, {...source,eventAt:'2026-09-19T11:00:00Z'}).status,'observed');
});
let db,repo,decision;const actor='5ffa7fd5-37b9-4505-b819-8357be68de8f';
test.before(async()=>{db=await createTestDatabase();await db.migrate('20260921010000_t20_learning_ledger.sql');await db.migrate('20260921012000_t20_learning_control.sql');repo=createLearningRepository(db.client);
 await db.client.query('create table platform_admin_user(user_id uuid primary key)');await db.client.query('insert into platform_admin_user values($1)',[actor]);
 await repo.putSnapshot({hash:'a'.repeat(64),manifest:{}});await repo.putRun({runKey:'outcome-run',snapshotHash:'a'.repeat(64),payload:{}});
 decision=await repo.appendDecision({decisionKey:'outcome-decision',reportId:1,snapshotHash:'a'.repeat(64),runKey:'outcome-run',payload:d});
});
test.after(async()=>{if(db)await db.close();});
test('corrected outcomes append history and invalidate evaluation; DB time overrides backdating',async()=>{
 const stable=JSON.stringify(decision.payload);const tomorrow=new Date(Date.now()+86400000).toISOString().slice(0,10);
 const base={...source,date:tomorrow,availableAt:new Date(Date.now()+172800000).toISOString()};
 const loadSources=async()=>[base];
 assert.equal((await reconcileOutcomes({client:db.client,matchIds:['2376'],loadSources})).observed,1);
 const first=await repo.getCurrentOutcome(decision.id);
 const changed={...base,sourceRevision:'r2',outcome:{over_runs:7},availableAt:new Date(Date.now()+172800001).toISOString()};
 assert.equal((await reconcileOutcomes({client:db.client,matchIds:['2376'],loadSources:async()=>[changed]})).corrected,1);
 const latest=await repo.getCurrentOutcome(decision.id);assert.equal(latest.payload.over_runs,7);
 assert.equal(JSON.stringify((await db.client.query('select payload from t20_decision where id=$1',[decision.id])).rows[0].payload),stable);
 assert.deepEqual((await db.client.query('select * from t20_outcome where id=$1',[first.id])).rows[0],first);
 assert.equal((await db.client.query("select count(*)::int n from t20_model_run_event where kind='invalidated'")).rows[0].n,1);
 // Old match + user-supplied old createdAt cannot bypass server creation time.
 const backdated=await repo.appendDecision({decisionKey:'backdated',reportId:1,snapshotHash:'a'.repeat(64),payload:d});
 await reconcileOutcomes({client:db.client,matchIds:['2376'],loadSources:async()=>[{...source,sourceRevision:'r3'}]});
 assert.equal((await repo.getCurrentOutcome(backdated.id)).status,'unobserved');
});
test('feedback requires authorized actor and typed correction; no measured outcome',async()=>{
 const args={client:db.client,decisionId:decision.id,actor,category:'use',note:'Used in practice',idempotencyKey:'feedback-one'};
 await assert.rejects(recordFeedback({...args,actor:'00000000-0000-4000-8000-000000000001'}),/unauthorized/);
 await assert.rejects(recordFeedback({...args,category:'correction'}),/source_reference/);
 await assert.rejects(recordFeedback({...args,note:'x'.repeat(2001)}),/feedback/);
 const before=(await db.client.query('select count(*)::int n from t20_outcome')).rows[0].n;
 const first=await recordFeedback(args);assert.equal((await recordFeedback(args)).id,first.id);
 await assert.rejects(recordFeedback({...args,note:'changed'}),/immutable_record_conflict/);
 assert.equal((await db.client.query('select count(*)::int n from t20_outcome')).rows[0].n,before);
});
