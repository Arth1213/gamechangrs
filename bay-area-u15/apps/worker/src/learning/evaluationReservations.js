"use strict";
const {contentHash,canonicalJson}=require('./contracts');
async function reserveEvaluation(client,{datasetHash,policyHash,testMatchIds,modelFamily,configHash,job}){
 if(![datasetHash,policyHash,configHash].every(v=>/^[a-f0-9]{64}$/.test(v))||modelFamily!=='t20-v1'||!Array.isArray(testMatchIds)||!testMatchIds.length||testMatchIds.some(x=>typeof x!=='string'||!x))throw new Error('invalid_evaluation_reservation');
 const ids=[...new Set(testMatchIds)].sort(),key=contentHash({datasetHash,policyHash,testMatchIds:ids,modelFamily,configHash});
 await client.query('BEGIN');try{
  await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[`evaluation:${modelFamily}`]);
  let row=(await client.query('select *,expires_at<=now() expired from public.t20_evaluation_reservation where reservation_key=$1',[key])).rows[0];
  if(row?.status==='invalidated')throw new Error('evaluation_reservation_invalidated');
  if(row?.expired){
   if(!job||job.family!==modelFamily)throw new Error('evaluation_reservation_requires_fenced_retry');
   await require('./jobs').assertFence(client,job);
   // Resume this exact candidate only. Never erase exposure or recover freshness.
   row=(await client.query("update public.t20_evaluation_reservation set expires_at=now()+interval '30 minutes',attempts=attempts+1,last_resumed_at=now() where id=$1 and status<>'invalidated' returning *",[row.id])).rows[0];
   if(!row)throw new Error('evaluation_reservation_invalidated');
  }
  if(!row){
   const overlap=(await client.query('select exists(select 1 from public.t20_evaluation_reservation where model_family=$1 and test_match_ids && $2::text[]) used',[modelFamily,ids])).rows[0].used;
   row=(await client.query(`insert into public.t20_evaluation_reservation (reservation_key,dataset_hash,policy_hash,config_hash,model_family,test_match_ids,development_only) values ($1,$2,$3,$4,$5,$6,$7) returning *`,[key,datasetHash,policyHash,configHash,modelFamily,ids,overlap])).rows[0];
  }await client.query('COMMIT');return row;
 }catch(e){await client.query('ROLLBACK');throw e;}
}
async function exposeEvaluation(client,id){
 const row=(await client.query("update public.t20_evaluation_reservation set status='exposed',exposed_at=coalesce(exposed_at,now()) where id=$1 and status in ('reserved','exposed') and expires_at>now() returning *",[id])).rows[0];
 if(!row)throw new Error('evaluation_reservation_expired_or_invalid');return row;
}
async function recordEvaluation(client,{reservationId,runKey,body}){
 const r=(await client.query("select * from public.t20_evaluation_reservation where id=$1 and status='exposed' and expires_at>now()",[reservationId])).rows[0];
 if(!r)throw new Error('invalid_evaluation_reservation');
 const run=(await client.query('select * from public.t20_model_run where run_key=$1',[runKey])).rows[0];
 if(!run||run.snapshot_hash!==r.dataset_hash||body.datasetHash!==r.dataset_hash||body.policyHash!==r.policy_hash||body.configHash!==r.config_hash||body.artifactHash!==run.payload.artifactHash||!body.evaluationCodeHash||!body.targets||!Object.keys(body.targets).length)throw new Error('evaluation_provenance_mismatch');
 const stored={...body,untouched:!r.development_only,testMatchIds:r.test_match_ids,reservationId:r.id};
 const result=await client.query('insert into public.t20_evaluation_receipt(run_key,reservation_id,body) values ($1,$2,$3::jsonb) on conflict(run_key) do nothing returning *',[runKey,reservationId,JSON.stringify(stored)]);
 const row=result.rows[0]||(await client.query('select * from public.t20_evaluation_receipt where run_key=$1',[runKey])).rows[0];
 if(canonicalJson(row.body)!==canonicalJson(stored))throw new Error('immutable_evaluation_conflict');return row;
}
module.exports={reserveEvaluation,exposeEvaluation,recordEvaluation};
