"use strict";
const {randomUUID}=require('node:crypto');
const {setTimeout:pause}=require('node:timers/promises');
const {claimJob,heartbeatJob,finishJob,failJob,shouldTrain}=require('./jobs');
const {createLearningRepository}=require('./repository');
const {recordEvaluation}=require('./evaluationReservations');
async function processLearningJob({client,job,jobId,workerId,exporter,trainer,reconcileOutcomes,timeoutMs=900000,signal}){
 if(!job)job=await claimJob(client,workerId);if(!job)return {status:'idle'};
 if(jobId&&String(jobId)!==String(job.id))throw new Error('unexpected_claimed_job');
 const abort=new AbortController();let timer,heartbeat,failure='export_failed';
 const stop=()=>abort.abort();signal?.addEventListener('abort',stop,{once:true});if(signal?.aborted)stop();
 const timed=new Promise((_,reject)=>{timer=setTimeout(()=>{abort.abort();reject(new Error('job_timeout'));},timeoutMs);});
 heartbeat=setInterval(()=>heartbeatJob(client,job).catch(()=>abort.abort()),30000);
 try{
  const result=await Promise.race([timed,(async()=>{
   failure='outcome_failed';await reconcileOutcomes({client,job,signal:abort.signal});
   failure='export_failed';const data=await exporter({client,job,signal:abort.signal});
   const ids=[...new Set((data.manifest?.sourceRevisions||[]).map(r=>r.matchId))];
   const newVerifiedMatches=ids.filter(id=>!job.trainedMatchIds.includes(id)).length;
   if(!data.rows?.length||!shouldTrain({datasetHash:data.datasetHash,lastDatasetHash:job.lastDatasetHash,newVerifiedMatches,correction:job.payload.correction,manual:job.payload.manual}))return {status:'skipped',reason:!data.rows?.length?'no_examples':data.datasetHash===job.lastDatasetHash?'unchanged':'cadence',jobId:job.id};
   failure='trainer_failed';const training=await trainer({client,job,data,signal:abort.signal});
   if(abort.signal.aborted)throw new Error('job_timeout');
   const current=await exporter({client,job,verifyOnly:true,signal:abort.signal});
   if(current.sourceRevisionKey!==data.sourceRevisionKey)throw new Error('source_changed');
   return {status:'trained',datasetHash:data.datasetHash,matchIds:ids,jobId:job.id,data,training};
  })()]);
  clearTimeout(timer);clearInterval(heartbeat);signal?.removeEventListener('abort',stop);
  if(abort.signal.aborted)throw new Error('job_timeout');
  const {data,training,...receipt}=result;
  return await finishJob(client,job,receipt,{persist:training?async()=>{
   const refs=(data.manifest.sourceRevisions||[]).filter(r=>r.rawRevision);
   if(refs.length){
    const changed=(await client.query(`select exists(select 1 from jsonb_to_recordset($1::jsonb) as r("seriesKey" text,"matchId" text,"rawRevision" text)
     left join public.t20_learning_source s on s.series_key=r."seriesKey" and s.match_id=r."matchId" where s.revision is distinct from r."rawRevision") changed`,[JSON.stringify(refs)])).rows[0].changed;
    if(changed)throw new Error('source_changed');
   }
   const repo=createLearningRepository(client);
   await repo.putSnapshot({hash:data.datasetHash,manifest:data.manifest});
   await repo.putRun({runKey:training.runKey,snapshotHash:data.datasetHash,payload:training.payload});
   if(training.evaluation)await recordEvaluation(client,{runKey:training.runKey,reservationId:training.reservationId,body:training.evaluation});
  }:undefined});
 }catch(error){
  abort.abort();clearTimeout(timer);clearInterval(heartbeat);signal?.removeEventListener('abort',stop);
  const category=['job_timeout','source_changed','stale_learning_lease'].includes(error.message)?error.message:failure;
  try{return await failJob(client,job,category);}catch{return {status:'lost_lease',reason:category,jobId:job.id};}
 }
}
async function runLearningWorker({client,exporter,trainer,reconcileOutcomes,pollMs=30000,signal,once=false,enabled=process.env.T20_LEARNING_ENABLED==='true',log=console.info}={}){
 if(!enabled)return {status:'disabled'};
 if(!client)return require('../lib/db').withClient(c=>runLearningWorker({client:c,exporter,trainer,reconcileOutcomes,pollMs,signal,once,enabled,log}));
 const adapters=require('./runtimeAdapters');exporter||=adapters.exportCurrentDataset;trainer||=adapters.fitAndEvaluate;
 reconcileOutcomes||=adapters.reconcileCurrentOutcomes;
 const workerId=`t20-${randomUUID()}`;
 let consumerHeartbeat;
 const beat=()=>client.query(`insert into public.t20_learning_family(family,consumer_id,consumer_heartbeat_at) values ('t20-v1',$1,now())
  on conflict(family) do update set consumer_id=excluded.consumer_id,consumer_heartbeat_at=excluded.consumer_heartbeat_at`,[workerId]);
 if(!once){await beat();consumerHeartbeat=setInterval(()=>beat().catch(()=>{}),30000);}
 try{
 do{
  if(signal?.aborted)break;
  const job=await claimJob(client,workerId);
  const receipt=job?await processLearningJob({client,job,workerId,exporter,trainer,reconcileOutcomes,signal}):{status:'idle'};
  if(job&&['trained','skipped'].includes(receipt.status)){
   try{await require('./scratch').cleanupCompletedScratch({client,job});}
   catch{log(JSON.stringify({workerId,jobId:job.id,status:'scratch_cleanup_failed'}));}
  }
  log(JSON.stringify({workerId,status:receipt.status,jobId:receipt.jobId||null,datasetHash:receipt.datasetHash||null}));
  if(once)return receipt;
  try{await pause(pollMs,undefined,{signal});}catch{break;}
 }while(!signal?.aborted);
 return {status:'stopped'};
 }finally{
  clearInterval(consumerHeartbeat);
  if(!once)await client.query("update public.t20_learning_family set consumer_id=null,consumer_heartbeat_at=null where family='t20-v1' and consumer_id=$1",[workerId]);
 }
}
module.exports={processLearningJob,runLearningWorker};
