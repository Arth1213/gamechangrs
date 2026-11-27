"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const {createTestDatabase}=require('./helpers/learningTestDb');
const {reserveEvaluation,exposeEvaluation,recordEvaluation}=require('../src/learning/evaluationReservations');
let db;
test.before(async()=>{db=await createTestDatabase();await db.migrate('20260921010000_t20_learning_ledger.sql');await db.migrate('20260921012000_t20_learning_control.sql');});
test.after(async()=>{if(db)await db.close();});
const args={datasetHash:'a'.repeat(64),policyHash:'b'.repeat(64),testMatchIds:Array.from({length:10},(_,i)=>String(i+1)),modelFamily:'t20-v1',configHash:'c'.repeat(64)};
test('reserve before exposure; exact retry resumes, tuned overlap stays development-only',async()=>{
 const first=await reserveEvaluation(db.client,args);assert.equal(first.development_only,false);
 assert.equal((await reserveEvaluation(db.client,args)).id,first.id);
 await exposeEvaluation(db.client,first.id);
 const changed=await reserveEvaluation(db.client,{...args,configHash:'d'.repeat(64)});assert.equal(changed.development_only,true);
 const corrected=await reserveEvaluation(db.client,{...args,datasetHash:'e'.repeat(64)});assert.equal(corrected.development_only,true);
 const next=await reserveEvaluation(db.client,{...args,testMatchIds:['50','51']});assert.equal(next.development_only,false);
});
test('expired reservations cannot evaluate or create trusted receipt',async()=>{
 const r=await reserveEvaluation(db.client,{...args,configHash:'f'.repeat(64)});
 await db.client.query("update public.t20_evaluation_reservation set expires_at=now()-interval '1 second' where id=$1",[r.id]);
 await assert.rejects(exposeEvaluation(db.client,r.id),/expired/);
 await assert.rejects(recordEvaluation(db.client,{reservationId:r.id,runKey:'run1',body:{eligible:true}}),/reservation/);
});
test('fenced exact retry renews expiry without resetting exposure or holdout status',async()=>{
 const job={family:'t20-v1',lease_owner:'recovery-worker',fencing_token:'1'};
 await db.client.query("insert into t20_learning_family(family,lease_owner,fencing_token,lease_expires_at) values('t20-v1','recovery-worker',1,now()+interval '120 seconds')");
 for(const exposed of [false,true]){
  const retryArgs={...args,testMatchIds:exposed?['recovery-b']:['recovery-a'],configHash:'7'.repeat(64)};
  const first=await reserveEvaluation(db.client,retryArgs);
  if(exposed)await exposeEvaluation(db.client,first.id);
  const before=(await db.client.query('select * from t20_evaluation_reservation where id=$1',[first.id])).rows[0];
  await db.client.query("update t20_evaluation_reservation set expires_at=now()-interval '1 second' where id=$1",[first.id]);
  await assert.rejects(reserveEvaluation(db.client,retryArgs),/fenced_retry/);
  await assert.rejects(reserveEvaluation(db.client,{...retryArgs,job:{...job,fencing_token:'0'}}),/stale/);
  const retry=await reserveEvaluation(db.client,{...retryArgs,job});
  assert.ok(retry.expires_at>new Date());assert.equal(retry.id,first.id);assert.equal(retry.status,before.status);
  assert.equal(retry.development_only,before.development_only);assert.deepEqual(retry.exposed_at,before.exposed_at);
  assert.equal(retry.attempts,2);await exposeEvaluation(db.client,retry.id);
  const changed=await reserveEvaluation(db.client,{...retryArgs,configHash:'8'.repeat(64)});assert.equal(changed.development_only,true);
  await db.client.query("update t20_evaluation_reservation set status='invalidated' where id=$1",[retry.id]);
  await assert.rejects(reserveEvaluation(db.client,{...retryArgs,job}),/invalidated/);
 }
});
