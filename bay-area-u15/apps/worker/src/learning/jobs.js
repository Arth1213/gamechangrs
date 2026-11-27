"use strict";
const {contentHash,FEATURE_VERSION}=require('./contracts'),{createLearningRepository}=require('./repository');
const SERIES_KEYS=Object.freeze(['bay-area-youth-cricket-hub-2025-milc-2025-27','bay-area-youth-cricket-hub-2026-milc-2026-blc41vvv-ulhfvy3ooajug']);
const FAMILY='t20-v1';
function shouldTrain({datasetHash,lastDatasetHash,newVerifiedMatches,correction=false,manual=false}){return !!datasetHash&&datasetHash!==lastDatasetHash&&(manual||correction||newVerifiedMatches>=5);}
async function enqueueValidatedLearning({client,seriesKey,matchRevisions,validation,reason='ingestion',enabled=process.env.T20_LEARNING_ENABLED==='true'}){
 if(validation==null)return {queued:false,reason:'not_validated'};
 if(!SERIES_KEYS.includes(seriesKey))return {queued:false,reason:'out_of_scope'};
 if(!Array.isArray(matchRevisions)||!matchRevisions.length)return {queued:false,reason:'no_matches'};
 if(!['ingestion','manual','correction'].includes(reason)||matchRevisions.some(r=>!r.matchId||!/^[a-f0-9]{64}$/.test(r.revision))||new Set(matchRevisions.map(r=>r.matchId)).size!==matchRevisions.length)throw new Error('invalid_source_revisions');
 const ordered=[...matchRevisions].sort((a,b)=>a.matchId.localeCompare(b.matchId));
 const sourceKey=contentHash({seriesKey,matchRevisions:ordered,configuration:{featureVersion:FEATURE_VERSION,policy:require('../../../../config/t20-learning-policy.json'),identity:require('../../../../config/t20-learning-identities.json')}});
 await client.query('BEGIN');try{
  await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[`learning-source:${FAMILY}`]);
  let correction=reason==='correction';
  for(const r of ordered){
   const old=(await client.query('select revision from public.t20_learning_source where series_key=$1 and match_id=$2',[seriesKey,r.matchId])).rows[0];
   if(old&&old.revision!==r.revision)correction=true;
   // Invalidation is independent of training enablement and never erases history.
   const affected=await client.query(`select distinct run.run_key from public.t20_model_run run join public.t20_learning_snapshot s on s.hash=run.snapshot_hash
    where exists(select 1 from jsonb_array_elements(coalesce(s.manifest->'sourceRevisions','[]')) src where src->>'matchId'=$1 and src->>'rawRevision' is not null and src->>'rawRevision'<>$2)`,[r.matchId,r.revision]);
   for(const run of affected.rows){correction=true;await createLearningRepository(client).appendRunEvent({eventKey:contentHash({run:run.run_key,match:r.matchId,revision:r.revision}),runKey:run.run_key,kind:'invalidated',payload:{matchId:r.matchId,revision:r.revision,reason:'source_correction'}});}
   if(old&&old.revision!==r.revision)await client.query("update public.t20_evaluation_reservation set status='invalidated' where $1=any(test_match_ids)",[r.matchId]);
   await client.query(`insert into public.t20_learning_source(series_key,match_id,revision) values ($1,$2,$3) on conflict(series_key,match_id) do update set revision=excluded.revision,available_at=now() where t20_learning_source.revision<>excluded.revision`,[seriesKey,r.matchId,r.revision]);
  }
  if(validation.publishReady!==true){await client.query('COMMIT');return {queued:false,reason:'not_validated',correction};}
  if(!enabled){await client.query('COMMIT');return {queued:false,reason:'disabled',correction};}
  await client.query('insert into public.t20_learning_family(family) values ($1) on conflict do nothing',[FAMILY]);
  const jobReason=correction?'correction':reason;
  const params=[FAMILY,sourceKey,jobReason,JSON.stringify({seriesKey,matchRevisions:ordered,correction,manual:reason==='manual'})];
  let row=(await client.query('insert into public.t20_learning_job(family,source_revision_key,reason,payload) values ($1,$2,$3,$4::jsonb) on conflict(family,source_revision_key,reason) do nothing returning id,status',params)).rows[0];
  if(!row)row=(await client.query('select id,status from public.t20_learning_job where family=$1 and source_revision_key=$2 and reason=$3',params.slice(0,3))).rows[0];
  await client.query('COMMIT');return {queued:true,jobId:row.id,status:row.status};
 }catch(e){await client.query('ROLLBACK');throw e;}
}
async function claimJob(client,workerId){
 if(!workerId)throw new Error('worker_id_required');
 await client.query('BEGIN');try{
  await client.query("update public.t20_learning_job set status='failed',error_category='lease_expired_attempt_limit' where status='running' and lease_expires_at<now() and attempts>=3");
  const job=(await client.query(`select * from public.t20_learning_job where attempts<3 and ((status in ('pending','retry') and available_at<=now()) or (status='running' and lease_expires_at<now())) order by available_at,id for update skip locked limit 1`)).rows[0];
  if(!job){await client.query('COMMIT');return null;}
  const family=(await client.query(`update public.t20_learning_family set lease_owner=$2,lease_expires_at=now()+interval '120 seconds',fencing_token=fencing_token+1,heartbeat_at=now()
   where family=$1 and (lease_expires_at is null or lease_expires_at<now()) returning *`,[job.family,workerId])).rows[0];
  if(!family){await client.query('COMMIT');return null;}
  const result=(await client.query(`update public.t20_learning_job set status='running',attempts=attempts+1,lease_owner=$2,lease_expires_at=now()+interval '120 seconds',fencing_token=$3 where id=$1 returning *`,[job.id,workerId,family.fencing_token])).rows[0];
  await client.query('COMMIT');return {...result,lastDatasetHash:family.last_dataset_hash,trainedMatchIds:family.trained_match_ids};
 }catch(e){await client.query('ROLLBACK');throw e;}
}
async function assertFence(client,job){
 const row=(await client.query('select * from public.t20_learning_family where family=$1 and lease_owner=$2 and fencing_token=$3 and lease_expires_at>now() for update',[job.family,job.lease_owner,job.fencing_token])).rows[0];
 if(!row)throw new Error('stale_learning_lease');return row;
}
async function heartbeatJob(client,job){
 const row=(await client.query("update public.t20_learning_family set heartbeat_at=now(),lease_expires_at=now()+interval '120 seconds' where family=$1 and lease_owner=$2 and fencing_token=$3 and lease_expires_at>now() returning family",[job.family,job.lease_owner,job.fencing_token])).rows[0];
 if(!row)throw new Error('stale_learning_lease');
 await client.query("update public.t20_learning_job set lease_expires_at=now()+interval '120 seconds' where id=$1 and fencing_token=$2 and status='running'",[job.id,job.fencing_token]);
}
async function finishJob(client,job,receipt,{persist}={}){
 await client.query('BEGIN');try{
  await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[`learning-source:${FAMILY}`]);
  await assertFence(client,job);if(persist)await persist();
  await client.query("update public.t20_learning_job set status='complete',receipt=$2::jsonb,lease_expires_at=null where id=$1 and fencing_token=$3",[job.id,JSON.stringify(receipt),job.fencing_token]);
  if(receipt.datasetHash&&receipt.status==='trained')await client.query('update public.t20_learning_family set last_dataset_hash=$2,trained_match_ids=$3 where family=$1',[job.family,receipt.datasetHash,receipt.matchIds]);
  await client.query('update public.t20_learning_family set lease_owner=null,lease_expires_at=null where family=$1',[job.family]);await client.query('COMMIT');return receipt;
 }catch(e){await client.query('ROLLBACK');throw e;}
}
async function failJob(client,job,category){
 const safe=['job_timeout','source_changed','stale_learning_lease','trainer_failed','export_failed','outcome_failed'].includes(category)?category:'trainer_failed';
 await client.query('BEGIN');try{
  await assertFence(client,job);const status=job.attempts>=3?'failed':'retry',seconds=[60,300,900][job.attempts-1]||900;
  await client.query("update public.t20_learning_job set status=$2,error_category=$3,available_at=now()+($4::integer*interval '1 second'),lease_expires_at=null where id=$1",[job.id,status,safe,seconds]);
  await client.query('update public.t20_learning_family set lease_owner=null,lease_expires_at=null where family=$1',[job.family]);await client.query('COMMIT');return {status,reason:safe,jobId:job.id};
 }catch(e){await client.query('ROLLBACK');throw e;}
}
module.exports={FAMILY,SERIES_KEYS,shouldTrain,enqueueValidatedLearning,claimJob,assertFence,heartbeatJob,finishJob,failJob};
