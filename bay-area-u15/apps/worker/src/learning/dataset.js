"use strict";
const fs=require("node:fs/promises"),path=require("node:path"),{createHash}=require("node:crypto");
const {canonicalJson,contentHash,NORMALIZER_VERSION,FEATURE_VERSION,FEATURE_NAMES}=require("./contracts");
const {buildExamples}=require("./features");const {normalizeLearningMatch}=require("./sourceQuality");
const {assignDateSplits,validateSplit}=require("./splitPolicy");
const CONFIG=path.resolve(__dirname,"../../../../config");
const TARGET_DEFINITIONS=Object.freeze({over_runs:"Team runs in the next complete six-legal-ball over, including extras",over_wicket:"At least one credited bowler wicket in the next complete six-legal-ball over",over_dot_fraction:"Zero-team-run legal deliveries divided by six in the complete over",entry_runs6:"Batter runs in first six faced balls or before earlier dismissal",entry_dismissed6:"Dismissed before or on sixth faced ball; unfinished not-out windows censored"});
function buildDataset({matches,identityVersion,featureVersion,cutoff,policy=require("../../../../config/t20-learning-policy.json"),split=null,sourceAudit={}}){
 if(!identityVersion||!featureVersion)throw new Error("dataset_versions_required");
 const ordered=[...matches].sort((a,b)=>a.date.localeCompare(b.date)||a.matchId.localeCompare(b.matchId));
 const replay=buildExamples(ordered,{cutoff});
 const partition=validateSplit(split||assignDateSplits(replay.rows),replay.rows);
 const rows=replay.rows.map(r=>({...r,split:partition.trainDates.includes(r.date)?"train":partition.validationDates.includes(r.date)?"validation":"test"}));
 const included=ordered.filter(m=>m.date<=cutoff);
 const manifest={schemaVersion:1,normalizerVersion:NORMALIZER_VERSION,identityVersion,featureVersion,featureNames:FEATURE_NAMES,targets:TARGET_DEFINITIONS,cutoff,modes:[...new Set(included.map(m=>m.mode))].sort(),
  policy,policyHash:contentHash(policy),split:partition,sourceRevisions:included.map(m=>({matchId:m.matchId,date:m.date,revision:m.sourceRevision,availableAt:m.availableAt,seriesKey:m.seriesKey,...(m.rawRevision?{rawRevision:m.rawRevision}:{})})),
  coverage:{...sourceAudit,acceptedMatches:included.length,acceptedInnings:included.reduce((n,m)=>n+m.innings.length,0),trainingMatches:new Set(rows.map(r=>r.matchId)).size,overExamples:rows.filter(r=>r.task==="over").length,entryExamples:rows.filter(r=>r.task==="entry").length,verifiedPlayers:new Set(rows.map(r=>r.playerKey)).size},
  exclusions:replay.exclusions.sort((a,b)=>canonicalJson(a).localeCompare(canonicalJson(b)))};
 return {datasetHash:contentHash({manifest,rows}),manifest,rows};
}
async function writePrivate(file,body){
 const serialized=canonicalJson(body);
 try{await fs.writeFile(file,serialized,{flag:"wx",mode:0o600});}
 catch(e){if(e.code!=="EEXIST")throw e;const info=await fs.lstat(file);if(!info.isFile()||(info.mode&0o077)!==0||await fs.readFile(file,"utf8")!==serialized)throw new Error("private_export_conflict");}
}
async function exportDataset({snapshotPath,sourceMetadataPath,outDir,cutoff,identityPath=path.join(CONFIG,"t20-learning-identities.json"),policyPath=path.join(CONFIG,"t20-learning-policy.json"),split=null}){
 if(![snapshotPath,outDir,identityPath,policyPath].every(x=>typeof x==="string"&&path.isAbsolute(x)))throw new Error("absolute_export_paths_required");
 const bytes=await fs.readFile(snapshotPath),input=JSON.parse(bytes),snapshotHash=createHash("sha256").update(bytes).digest("hex");
 let metadata,raw;
 if(Array.isArray(input)){
  if(!sourceMetadataPath)throw new Error("source_metadata_required");
  if(!path.isAbsolute(sourceMetadataPath))throw new Error("absolute_metadata_path_required");
  metadata=JSON.parse(await fs.readFile(sourceMetadataPath));raw=input;
  if(metadata.snapshotHash!==snapshotHash)throw new Error("metadata_snapshot_mismatch");
 }else{metadata=input;raw=input.matches;if(!Array.isArray(raw))throw new Error("invalid_source_envelope");}
 if(!metadata.playerSources||!metadata.seriesKeys||!metadata.fetchedAt)throw new Error("incomplete_source_metadata");
 const identity=JSON.parse(await fs.readFile(identityPath)),policy=JSON.parse(await fs.readFile(policyPath));
 const matches=[],sourceExclusions=[],sourceRevisions=[];
 for(const r of [...raw].sort((a,b)=>String(a.match_id).localeCompare(String(b.match_id)))){
  const n=normalizeLearningMatch(r,{identityMap:identity.reviewed,playerSources:metadata.playerSources,seriesKeys:metadata.seriesKeys,availableAt:metadata.availableAt?.[String(r.match_id)]||metadata.fetchedAt,mode:"retrospective"});
  if(n.match){if(metadata.rawRevisions?.[String(r.match_id)])n.match.rawRevision=metadata.rawRevisions[String(r.match_id)];matches.push(n.match);}sourceExclusions.push(...n.exclusions);
  sourceRevisions.push({matchId:String(r.match_id),revision:contentHash(r)});
 }
 const sourceAudit={rawCandidateMatches:raw.length,rawCandidateEvents:raw.reduce((n,r)=>n+(r.ball_events_json||[]).length,0),rawCandidateInnings:raw.reduce((n,r)=>n+(r.innings_json||[]).length,0),sourceExclusions,allSourceRevisions:sourceRevisions,identityMapHash:contentHash(identity),playerMetadataHash:contentHash(metadata.playerSources)};
 const dataset=buildDataset({matches,identityVersion:identity.version,featureVersion:FEATURE_VERSION,cutoff,policy,split,sourceAudit});
 await fs.mkdir(outDir,{recursive:true,mode:0o700});
 const datasetPath=path.join(outDir,`${dataset.datasetHash}.json`),policyOut=path.join(outDir,`policy-${dataset.manifest.policyHash}.json`),splitPath=path.join(outDir,`split-${contentHash(dataset.manifest.split)}.json`);
 await writePrivate(policyOut,policy);await writePrivate(splitPath,dataset.manifest.split);await writePrivate(datasetPath,dataset);
 const counts={matches:dataset.manifest.coverage.trainingMatches,innings:dataset.manifest.coverage.acceptedInnings,over:dataset.manifest.coverage.overExamples,entry:dataset.manifest.coverage.entryExamples,sourceExclusions:sourceExclusions.length};
 return {datasetHash:dataset.datasetHash,datasetPath,policyPath:policyOut,splitPath,snapshotHash,counts};
}
module.exports={canonicalJson,contentHash,buildDataset,exportDataset,writePrivate};
