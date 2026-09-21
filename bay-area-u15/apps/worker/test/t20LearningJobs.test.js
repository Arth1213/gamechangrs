"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const {createTestDatabase}=require('./helpers/learningTestDb');
const {shouldTrain,enqueueValidatedLearning,claimJob,finishJob,heartbeatJob,failJob,SERIES_KEYS}=require('../src/learning/jobs');
const {processLearningJob}=require('../src/learning/runner');
let db;const seriesKey='bay-area-youth-cricket-hub-2026-milc-2026-blc41vvv-ulhfvy3ooajug';
test.before(async()=>{db=await createTestDatabase();await db.migrate('20260921010000_t20_learning_ledger.sql');await db.migrate('20260921012000_t20_learning_control.sql');});
test.after(async()=>{if(db)await db.close();});
const queue=(id,extra={})=>enqueueValidatedLearning({client:db.client,seriesKey,matchRevisions:[{matchId:String(id),revision:String(id).padStart(64,'a')}],validation:{publishReady:true},reason:'ingestion',enabled:true,...extra});
test('same source does not train; correction bypasses cadence only',()=>{
 assert.equal(shouldTrain({datasetHash:'a',lastDatasetHash:'a',newVerifiedMatches:50,manual:true}),false);
 assert.equal(shouldTrain({datasetHash:'b',lastDatasetHash:'a',newVerifiedMatches:4}),false);
 assert.equal(shouldTrain({datasetHash:'b',lastDatasetHash:'a',newVerifiedMatches:5}),true);
 assert.equal(shouldTrain({datasetHash:'b',lastDatasetHash:'a',newVerifiedMatches:0,correction:true}),true);
});
test('missing validation, irrelevant series and empty inventory never enqueue',async()=>{
 const queries=[],client={query:async sql=>queries.push(sql)};
 for(const a of [{validation:null},{seriesKey:'other'},{matchRevisions:[]}]){
  const result=await enqueueValidatedLearning({client,seriesKey,matchRevisions:[{matchId:'1',revision:'a'.repeat(64)}],validation:{publishReady:true},enabled:true,reason:'ingestion',...a});assert.equal(result.queued,false);
 }assert.equal(queries.length,0);
});
test('duplicate refresh deduplicates; two clients claim one family; expired lease fenced',async()=>{
 const q=await queue(1);assert.equal((await queue(1)).jobId,q.jobId);await queue(2);
 const second=await db.connect();try{
 const claims=await Promise.all([claimJob(db.client,'w1'),claimJob(second,'w2')]);assert.equal(claims.filter(Boolean).length,1);
 const old=claims.find(Boolean);await db.client.query("update public.t20_learning_family set lease_expires_at=now()-interval '1 second' where family='t20-v1'");
 await db.client.query("update public.t20_learning_job set lease_expires_at=now()-interval '1 second' where id=$1",[old.id]);
 const replacement=await claimJob(db.client,'w3');assert.ok(replacement.fencing_token>old.fencing_token);
 await assert.rejects(finishJob(db.client,old,{status:'skipped'}),/stale/);
 await assert.rejects(heartbeatJob(db.client,old),/stale/);
 await finishJob(db.client,replacement,{status:'skipped'});
 }finally{await second.end();}
});
test('trainer failure retains bounded retry and never advances dataset watermark',async()=>{
 const job=await claimJob(db.client,'failure-worker');assert.ok(job);
 const receipt=await processLearningJob({client:db.client,job,workerId:'failure-worker',exporter:async()=>({datasetHash:'b'.repeat(64),manifest:{sourceRevisions:Array.from({length:5},(_,i)=>({matchId:String(i)}))},rows:[{}],sourceRevisionKey:job.source_revision_key}),trainer:async()=>{throw new Error('private secret must not be logged');},reconcileOutcomes:async()=>{},timeoutMs:100});
 assert.equal(receipt.status,'retry');
 const r=(await db.client.query('select * from public.t20_learning_job where id=$1',[job.id])).rows[0];assert.equal(r.error_category,'trainer_failed');assert.ok(r.available_at>new Date());
 assert.equal((await db.client.query("select last_dataset_hash from public.t20_learning_family where family='t20-v1'")).rows[0].last_dataset_hash,null);
});
test('timeout, unchanged and empty dataset do not yield successful trained run',async()=>{
 await queue(3);const job=await claimJob(db.client,'timeout-worker');
 const receipt=await processLearningJob({client:db.client,job,workerId:'timeout-worker',exporter:async()=>({datasetHash:'c'.repeat(64),manifest:{sourceRevisions:Array.from({length:5},(_,i)=>({matchId:String(i)}))},rows:[{}],sourceRevisionKey:job.source_revision_key}),trainer:async()=>new Promise(()=>{}),reconcileOutcomes:async()=>{},timeoutMs:20});
 assert.equal(receipt.status,'retry');assert.equal(receipt.reason,'job_timeout');
 await queue(4);const empty=await claimJob(db.client,'empty-worker');let trained=0;
 const result=await processLearningJob({client:db.client,job:empty,workerId:'empty-worker',exporter:async()=>({datasetHash:'d'.repeat(64),manifest:{sourceRevisions:[]},rows:[],sourceRevisionKey:empty.source_revision_key}),trainer:async()=>{trained++;},reconcileOutcomes:async()=>{}});
 assert.equal(result.status,'skipped');assert.equal(trained,0);
});
test('two consumers fit once outside a transaction; changed source cannot commit',async()=>{
 await queue(5,{reason:'manual'});const second=await db.connect();let trained=0;
 const train=async({client})=>{trained++;assert.equal((await client.query('select xact_start=query_start ok from pg_stat_activity where pid=pg_backend_pid()')).rows[0].ok,true);return {runKey:'queue-test-run',payload:{shadow:true}};};
 const exporter=async({job,verifyOnly})=>({datasetHash:'e'.repeat(64),manifest:{sourceRevisions:[{matchId:'50'}]},rows:[{}],sourceRevisionKey:job.source_revision_key});
 try{
  const results=await Promise.all([processLearningJob({client:db.client,workerId:'one',exporter,trainer:train,reconcileOutcomes:async()=>{}}),processLearningJob({client:second,workerId:'two',exporter,trainer:train,reconcileOutcomes:async()=>{}})]);
  assert.equal(trained,1);assert.equal(results.filter(r=>r.status==='trained').length,1);
 }finally{await second.end();}
 await queue(6,{reason:'manual'});
 const result=await processLearningJob({client:db.client,workerId:'source-change',exporter:async({verifyOnly})=>({datasetHash:'f'.repeat(64),manifest:{sourceRevisions:[]},rows:[{}],sourceRevisionKey:verifyOnly?'changed':'original'}),trainer:train,reconcileOutcomes:async()=>{}});
 assert.equal(result.reason,'source_changed');assert.equal((await db.client.query("select count(*)::int n from public.t20_model_run")).rows[0].n,1);
});
test('source correction invalidates existing run even when training disabled',async()=>{
 const {createLearningRepository}=require('../src/learning/repository');const repo=createLearningRepository(db.client);
 await repo.putSnapshot({hash:'9'.repeat(64),manifest:{sourceRevisions:[{matchId:'9',rawRevision:'a'.repeat(64)}]}});
 await repo.putRun({runKey:'correct-me',snapshotHash:'9'.repeat(64),payload:{}});
 const result=await queue(9,{enabled:false});assert.equal(result.queued,false);
 assert.equal((await db.client.query("select count(*)::int n from public.t20_model_run_event where run_key='correct-me' and kind='invalidated'")).rows[0].n,1);
});
test('failed validation still withdraws corrected model evidence without enqueueing',async()=>{
 const repo=require('../src/learning/repository').createLearningRepository(db.client);
 await repo.putSnapshot({hash:'8'.repeat(64),manifest:{sourceRevisions:[{seriesKey,matchId:'13',rawRevision:'a'.repeat(64)}]}});
 await repo.putRun({runKey:'failed-validation-run',snapshotHash:'8'.repeat(64),payload:{}});
 const before=(await db.client.query('select count(*)::int n from t20_learning_job')).rows[0].n;
 const result=await queue(13,{validation:{publishReady:false}});
 assert.equal(result.queued,false);assert.equal(result.reason,'not_validated');
 assert.equal((await db.client.query("select count(*)::int n from t20_model_run_event where run_key='failed-validation-run' and kind='invalidated'")).rows[0].n,1);
 assert.equal((await db.client.query('select count(*)::int n from t20_learning_job')).rows[0].n,before);
});
test('pending queue has usable bounded index',async()=>{
 await db.client.query("insert into public.t20_learning_job(family,source_revision_key,reason,payload,status) select 't20-v1',md5(i::text),'ingestion','{}','complete' from generate_series(100,10100) i");
 await db.client.query('analyze public.t20_learning_job');
 const plan=(await db.client.query("explain select id from public.t20_learning_job where status in ('pending','retry') and available_at<=now() order by available_at,id limit 1")).rows.map(r=>r['QUERY PLAN']).join('\n');
 assert.match(plan,/t20_learning_pending_idx/);
});
test('worker shutdown aborts active trainer and unchanged dataset never fits',async()=>{
 await queue(11,{reason:'manual'});const job=await claimJob(db.client,'shutdown');const control=new AbortController();
 let aborted=false;const started=Date.now();
 const result=await processLearningJob({client:db.client,job,signal:control.signal,timeoutMs:1000,
  reconcileOutcomes:async()=>{},exporter:async()=>({datasetHash:'1'.repeat(64),rows:[{}],manifest:{sourceRevisions:[]}}),
  trainer:async({signal})=>new Promise((resolve,reject)=>{signal.addEventListener('abort',()=>{aborted=true;reject(Error('aborted'));});control.abort();})});
 assert.equal(aborted,true);assert.equal(result.status,'retry');assert.ok(Date.now()-started<500,'shutdown must not wait for job timeout');
 await queue(12,{reason:'manual'});const next=await claimJob(db.client,'unchanged');let calls=0;
 const skipped=await processLearningJob({client:db.client,job:next,reconcileOutcomes:async()=>{},exporter:async()=>({datasetHash:next.lastDatasetHash,rows:[{}],manifest:{sourceRevisions:[]}}),trainer:async()=>{calls++;}});
 assert.equal(skipped.reason,'unchanged');assert.equal(calls,0);
});
