"use strict";
const fs=require('node:fs/promises'),path=require('node:path'),{createHash}=require('node:crypto');
const {createTestDatabase}=require('../apps/worker/test/helpers/learningTestDb');
const {exportDataset,writePrivate}=require('../apps/worker/src/learning/dataset');
const {contentHash}=require('../apps/worker/src/learning/contracts');
const {sourceRow,sourceRevision,fitAndEvaluate}=require('../apps/worker/src/learning/runtimeAdapters');
const {enqueueValidatedLearning,claimJob,SERIES_KEYS}=require('../apps/worker/src/learning/jobs');
const {processLearningJob}=require('../apps/worker/src/learning/runner');
const {predictTarget}=require('../apps/worker/src/learning/inference');
const {createLearningRepository}=require('../apps/worker/src/learning/repository');
const {promoteTarget,promotionDecision}=require('../apps/worker/src/learning/promotion');
const {reconcileOutcomes}=require('../apps/worker/src/learning/outcomes');
const {rawMatch,sourceOptions}=require('../apps/worker/test/helpers/t20LearningFixtures');
const {normalizeLearningMatch}=require('../apps/worker/src/learning/sourceQuality');
async function verifyT20Learning({snapshotPath,sourceMetadataPath,localDatabaseUrl,outDir,pythonPath}){
 if(![snapshotPath,outDir,pythonPath].every(p=>typeof p==='string'&&path.isAbsolute(p)))throw new Error('absolute_acceptance_paths_required');
 const started=Date.now(),bytes=await fs.readFile(snapshotPath),input=JSON.parse(bytes);
 let metadata,raw;
 if(Array.isArray(input)){
  if(!sourceMetadataPath||!path.isAbsolute(sourceMetadataPath))throw new Error('source_metadata_required');
  metadata=JSON.parse(await fs.readFile(sourceMetadataPath));raw=input;
  if(metadata.snapshotHash!==createHash('sha256').update(bytes).digest('hex'))throw new Error('metadata_snapshot_mismatch');
 }else{metadata=input;raw=input.matches;}
 await fs.mkdir(outDir,{recursive:true,mode:0o700});
 // Source integrity determines eligibility, never model error or performance.
 const identity=require('../config/t20-learning-identities.json');
 const accepted=raw.map(r=>normalizeLearningMatch(r,{playerSources:metadata.playerSources,seriesKeys:metadata.seriesKeys,identityMap:identity.reviewed,availableAt:metadata.fetchedAt})).filter(x=>x.match).map(x=>x.match);
 const nextDate=[...new Set(accepted.map(m=>m.date))].sort().at(-1);if(!nextDate)throw new Error('no_verified_real_matches');
 const db=await createTestDatabase(localDatabaseUrl);let fits=0,maxParityError=0;
 try{
  for(const migration of ['20260921010000_t20_learning_ledger.sql','20260921011000_grizzlies_report_revisions.sql','20260921012000_t20_learning_control.sql'])await db.migrate(migration);
  const cycles=[];
  for(let cycle=1;cycle<=2;cycle++){
   const matches=raw.filter(r=>cycle===2||String(r.match_date).slice(0,10)<nextDate).map(sourceRow);
   const envelope={...metadata,matches,availableAt:{},rawRevisions:{}};
   delete envelope.snapshotHash;
   for(const row of matches){envelope.availableAt[row.match_id]=metadata.fetchedAt;envelope.rawRevisions[row.match_id]=sourceRevision(row,metadata.playerSources);}
   const folder=path.join(outDir,`cycle-${cycle}`),sourcePath=path.join(folder,'source.json');await fs.mkdir(folder,{recursive:true,mode:0o700});await writePrivate(sourcePath,envelope);
   const exported=await exportDataset({snapshotPath:sourcePath,outDir:folder,cutoff:metadata.fetchedAt.slice(0,10)}),data=JSON.parse(await fs.readFile(exported.datasetPath));
   const sourceRevisionKey=contentHash(envelope);Object.assign(data,exported,{outDir:folder,sourceRevisionKey});
   const enqueue=async()=>{for(const seriesKey of SERIES_KEYS){const matchRevisions=matches.filter(r=>metadata.seriesKeys[r.series_id]===seriesKey).map(r=>({matchId:String(r.match_id),revision:envelope.rawRevisions[r.match_id]}));await enqueueValidatedLearning({client:db.client,seriesKey,matchRevisions,validation:{publishReady:true},reason:'manual',enabled:true});}};
   await enqueue();let training;
   const consume=async()=>{
    for(let n=0;n<10;n++){
     const job=await claimJob(db.client,`acceptance-${cycle}`);if(!job)break;
     const receipt=await processLearningJob({client:db.client,job,exporter:async()=>data,reconcileOutcomes:async()=>{},trainer:async(args)=>{
      fits++;training=await fitAndEvaluate({...args,pythonPath});return training;
     }});
     if(!['trained','skipped'].includes(receipt.status))throw new Error(`real_cycle_failed:${receipt.reason}`);
    }
   };
   await consume();if(!training)throw new Error('real_fit_missing');
   const evaluation=(await db.client.query('select body from t20_evaluation_receipt where run_key=$1',[training.runKey])).rows[0].body;
   const policy=training.payload.policy;
   const metrics=Object.fromEntries(Object.entries(evaluation.targets).map(([t,m])=>[t,{...m,untouched:evaluation.untouched,promotion:promotionDecision({...m,untouched:evaluation.untouched},policy)}]));
   // Check actual emitted parity vectors independently from the trainer's boolean.
   const folders=await fs.readdir(folder);const fitFolder=folders.find(n=>n.startsWith('fit-'));
   const parity=JSON.parse(await fs.readFile(path.join(folder,fitFolder,'parity.json')));
   for(const [t,rows]of Object.entries(parity))for(const row of rows)maxParityError=Math.max(maxParityError,Math.abs(predictTarget(training.payload.artifact.targets[t],row.features).value-row.expected));
   cycles.push({datasetHash:data.datasetHash,artifactHash:training.payload.artifactHash,runKey:training.runKey,fitted:true,fittedTargets:Object.keys(training.payload.artifact.targets),untouched:evaluation.untouched,coverage:data.manifest.coverage,split:data.manifest.split,metrics});
   const before=fits;await enqueue();await consume();if(fits!==before)throw new Error('duplicate_retrained');
  }
  const repo=createLearningRepository(db.client),last=cycles[1];
  const payload={mode:'retrospective',createdAt:metadata.fetchedAt,availableAt:metadata.fetchedAt,matchId:'2376',innings:1,eventBoundary:1,kind:'over',candidateId:'cricclubs:MiLC:3',forecast:{over_runs:7}};
  const decision=await repo.appendDecision({decisionKey:'acceptance-history-only',reportId:1,snapshotHash:last.datasetHash,runKey:last.runKey,payload});
  const oldDecisionHash=contentHash(decision.payload);
  // Only the local synthetic fixture changes; original cached raw file remains untouched.
  const r1=rawMatch(),r2=structuredClone(r1);r2.ball_events_json[0].runs=2;r2.ball_events_json[0].batterRuns=2;r2.innings_json[0].runs++;r2.batting_json[0].runs++;r2.bowling_json[0].runs_conceded++;
  const n1=normalizeLearningMatch(r1,sourceOptions()),n2=normalizeLearningMatch(r2,sourceOptions());if(!n1.match||!n2.match)throw new Error('synthetic_correction_not_reconciled');
  const outcomeSource=(m,at)=>({matchId:'2376',innings:1,eventBoundary:1,actualPlayerId:'cricclubs:MiLC:3',date:m.date,availableAt:at,verified:true,sourceRevision:m.sourceRevision,outcome:{over_runs:m.innings[0].events.slice(0,6).reduce((n,e)=>n+e.runs,0)}});
  await reconcileOutcomes({client:db.client,matchIds:['2376'],loadSources:async()=>[outcomeSource(n1.match,'2026-09-19T00:00:00Z')]});
  await reconcileOutcomes({client:db.client,matchIds:['2376'],loadSources:async()=>[outcomeSource(n2.match,'2026-09-20T00:00:00Z')]});
  const retained=(await db.client.query('select payload from t20_decision where id=$1',[decision.id])).rows[0];
  const receiptInvalidated=(await db.client.query("select exists(select 1 from t20_model_run_event where run_key=$1 and kind='invalidated') ok",[last.runKey])).rows[0].ok;
  const before=(await db.client.query('select * from t20_model_registry')).rows;
  let rejection=null;try{await promoteTarget(db.client,{runKey:last.runKey,target:'over_runs',actor:'local-test',reason:'deliberately invalidated candidate'});}catch(e){rejection=e.message;}
  if(!rejection)throw new Error('unsafe_promotion_succeeded');
  const registryChanged=contentHash(before)!==contentHash((await db.client.query('select * from t20_model_registry')).rows);
  const report={mode:'historical_replay_not_prospective',nextDate,cycle1:cycles[0],cycle2:cycles[1],trainingRuns:fits,duplicateReplay:{additionalTrainingRuns:0},correction:{syntheticOnly:true,oldDecisionHash,retainedDecisionHash:contentHash(retained.payload),receiptInvalidated},failedCandidate:{registryChanged,rejection},maxParityError,elapsedSeconds:(Date.now()-started)/1000};
  await writePrivate(path.join(outDir,'receipt.json'),report);return report;
 }finally{await db.close();}
}
module.exports={verifyT20Learning};
