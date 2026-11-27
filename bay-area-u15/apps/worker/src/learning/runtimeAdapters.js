"use strict";
const fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto');
const {loadMatchEvidenceRows}=require('../ops/grizzliesMatchAnalysis');
const {contentHash}=require('./contracts');
const {exportDataset,writePrivate}=require('./dataset');
const {SERIES_KEYS,enqueueValidatedLearning}=require('./jobs');
const {reserveEvaluation,exposeEvaluation}=require('./evaluationReservations');
const {runTrainer,pythonProcess,ML_DIR}=require('./trainerProcess');
const {SCRATCH_ROOT,MAX_BYTES,attemptPath,assertScratchBudget}=require('./scratch');
function sourceRow(row){
 const {existing_v2_checksum,existing_v2_status,...rest}=JSON.parse(JSON.stringify(row));
 for(const key of ['innings_json','batting_json','bowling_json','players_json','ball_events_json'])if(Array.isArray(rest[key]))rest[key].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 return rest;
}
async function readSources(client,keys=SERIES_KEYS,matchIds=[],{includeUnverified=false}={}){
 const rows=[],playerSources={},seriesKeys={};
 for(const key of keys){
  const ids=(await client.query(`select m.id from public.match m join public.series_source_config c on c.series_id=m.series_id
    left join public.match_refresh_state s on s.match_id=m.id where c.config_key=$1
    and ($3::boolean or (m.status='completed' and s.parse_status='parsed' and s.analytics_status='computed'))
    and (cardinality($2::bigint[])=0 or m.id=any($2::bigint[])) order by m.id`,[key,matchIds,includeUnverified])).rows.map(r=>r.id);
  for(let i=0;i<ids.length;i+=10){
   const batch=await loadMatchEvidenceRows(client,{seriesConfigKey:key,matchIds:ids.slice(i,i+10)});
   for(const row of batch){seriesKeys[String(row.series_id)]=key;rows.push(sourceRow(row));}
  }
 }
 const playerIds=[...new Set(rows.flatMap(r=>[...(r.batting_json||[]).map(x=>x.player_id),...(r.bowling_json||[]).map(x=>x.player_id),...(r.ball_events_json||[]).flatMap(e=>[e.strikerPlayerId,e.nonStrikerPlayerId,e.bowlerPlayerId,e.playerOutId])]).filter(x=>x!=null).map(String))];
 for(let i=0;i<playerIds.length;i+=250){
  const result=await client.query('select id,source_system,league_name,source_player_id from public.player where id=any($1::bigint[]) order by id',[playerIds.slice(i,i+250)]);
  for(const p of result.rows)playerSources[p.id]={sourceSystem:p.source_system,league:p.league_name,sourceId:p.source_player_id};
 }
 return {matches:rows,playerSources,seriesKeys,fetchedAt:new Date().toISOString()};
}
function sourceRevision(row,playerSources={}){
 const ids=[...new Set([...(row.players_json||[]).map(p=>p.id),...(row.batting_json||[]).map(p=>p.player_id),...(row.bowling_json||[]).map(p=>p.player_id),...(row.ball_events_json||[]).flatMap(e=>[e.strikerPlayerId,e.nonStrikerPlayerId,e.bowlerPlayerId,e.playerOutId])].filter(x=>x!=null).map(String))].sort();
 return contentHash({row:sourceRow(row),players:Object.fromEntries(ids.map(id=>[id,playerSources[id]||null]))});
}
const revisions=envelope=>envelope.matches.map(r=>({matchId:String(r.match_id),revision:sourceRevision(r,envelope.playerSources)})).sort((a,b)=>a.matchId.localeCompare(b.matchId));
async function enqueueFromDatabase({seriesKey,matchIds=[],validation,reason='ingestion',validatedExportPath,client}){
 if(!SERIES_KEYS.includes(seriesKey))return {queued:false,reason:'out_of_scope'};
 if(!client)return require('../lib/db').withClient(c=>enqueueFromDatabase({seriesKey,matchIds,validation,reason,validatedExportPath,client:c}));
 const scopedIds=matchIds.filter(Boolean).map(String);
 const current=await readSources(client,[seriesKey],scopedIds,{includeUnverified:true});
 const matchRevisions=revisions(current);
 // A tracked source may have been withdrawn or deleted, not merely edited.
 const tracked=(await client.query('select match_id from public.t20_learning_source where series_key=$1 and (cardinality($2::text[])=0 or match_id=any($2::text[]))',[seriesKey,scopedIds])).rows;
 const present=new Set(matchRevisions.map(r=>r.matchId));
 for(const r of tracked)if(!present.has(r.match_id))matchRevisions.push({matchId:r.match_id,revision:contentHash({seriesKey,matchId:r.match_id,withdrawn:true})});
 matchRevisions.sort((a,b)=>a.matchId.localeCompare(b.matchId));
 if(validatedExportPath){
  if(!path.isAbsolute(validatedExportPath))throw new Error('absolute_validated_export_required');
  const claimed=JSON.parse(await fs.readFile(validatedExportPath));
  if(claimed.seriesKey!==seriesKey||contentHash(claimed.matchRevisions)!==contentHash(matchRevisions))throw new Error('validated_export_source_mismatch');
 }
 return enqueueValidatedLearning({client,seriesKey,matchRevisions,validation:validation||{publishReady:false},reason});
}
async function exportCurrentDataset({client,job,verifyOnly=false}){
 const envelope=await readSources(client);
 // Whole scoped source inventory, including metadata, is checked again after fitting.
 const sourceRevisionKey=contentHash({matches:envelope.matches,playerSources:envelope.playerSources,seriesKeys:envelope.seriesKeys});
 if(verifyOnly)return {sourceRevisionKey};
 envelope.availableAt={};envelope.rawRevisions={};
 for(const r of envelope.matches){
  const rawRevision=sourceRevision(r,envelope.playerSources),key=envelope.seriesKeys[String(r.series_id)];
  const stored=(await client.query(`insert into public.t20_learning_source(series_key,match_id,revision) values ($1,$2,$3) on conflict(series_key,match_id) do nothing returning *`,[key,String(r.match_id),rawRevision])).rows[0]||(await client.query('select * from public.t20_learning_source where series_key=$1 and match_id=$2',[key,String(r.match_id)])).rows[0];
  if(stored.revision!==rawRevision)throw new Error('source_changed_requires_validated_enqueue');
  envelope.availableAt[String(r.match_id)]=stored.available_at.toISOString();envelope.rawRevisions[String(r.match_id)]=rawRevision;
 }
 // Single family consumer: reserve conservative export/training headroom before writing.
 await assertScratchBudget(SCRATCH_ROOT,MAX_BYTES,Buffer.byteLength(JSON.stringify(envelope))*4+16*1024*1024);
 const outDir=attemptPath(SCRATCH_ROOT,job);await fs.mkdir(outDir,{recursive:true,mode:0o700});
 const snapshotPath=path.join(outDir,'source.json');await writePrivate(snapshotPath,envelope);
 const cutoff=new Date().toISOString().slice(0,10);
 const exported=await exportDataset({snapshotPath,outDir,cutoff});await assertScratchBudget();const data=JSON.parse(await fs.readFile(exported.datasetPath));
 return {...data,...exported,sourceRevisionKey,outDir};
}
async function fitAndEvaluate({client,job,data,signal,pythonPath=process.env.T20_LEARNING_PYTHON||process.env.T20_PYTHON_PATH||path.join(ML_DIR,'.venv/bin/python')}){
 const policy=JSON.parse(await fs.readFile(data.policyPath));
 const codeFiles=['train.py','artifact.py','evaluate.py'];
 const code=Object.fromEntries(await Promise.all(codeFiles.map(async k=>[k,createHash('sha256').update(await fs.readFile(path.join(ML_DIR,'t20_learning',k))).digest('hex')])));
 const configHash=contentHash({policyHash:data.manifest.policyHash,featureVersion:data.manifest.featureVersion,identityVersion:data.manifest.identityVersion,code});
 const testMatchIds=[...new Set(data.rows.filter(r=>r.split==='test').map(r=>r.matchId))].sort();
 // Reservation before evaluator sees any test labels; trainer uses train rows only.
 const reservation=testMatchIds.length?await reserveEvaluation(client,{datasetHash:data.datasetHash,policyHash:data.manifest.policyHash,testMatchIds,modelFamily:'t20-v1',configHash,job}):null;
 const outDir=path.join(data.outDir||path.dirname(data.datasetPath),`fit-${job.id}-${job.fencing_token}`);
 const trained=await runTrainer({datasetPath:data.datasetPath,policyPath:data.policyPath,outDir,pythonPath,signal});
 const artifact=JSON.parse(await fs.readFile(trained.artifactPath)),training=JSON.parse(await fs.readFile(trained.metricsPath));
 let evaluation=null;
 if(reservation){
  await exposeEvaluation(client,reservation.id);
  const output=path.join(outDir,'evaluation.json');
  await pythonProcess(pythonPath,['-m','t20_learning.evaluate','--dataset',data.datasetPath,'--artifact',trained.artifactPath,'--training',trained.metricsPath,'--policy',data.policyPath,'--output',output],{signal});
  evaluation={...JSON.parse(await fs.readFile(output)),configHash,artifactHash:trained.artifactHash,evaluationCodeHash:code['evaluate.py']};
 }
 const runKey=contentHash({datasetHash:data.datasetHash,artifactHash:trained.artifactHash,configHash});
 return {runKey,reservationId:reservation?.id,evaluation,payload:{artifact,artifactHash:trained.artifactHash,training,policy,configHash,code,parityPassed:trained.parityPassed,split:data.manifest.split,status:'shadow'}};
}
async function reconcileCurrentOutcomes(args){
 return require('./outcomes').reconcileOutcomes(args);
}
module.exports={sourceRow,sourceRevision,readSources,revisions,enqueueFromDatabase,exportCurrentDataset,fitAndEvaluate,reconcileCurrentOutcomes};
