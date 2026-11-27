"use strict";
const {contentHash}=require('./contracts');
const {createLearningRepository}=require('./repository');
const {observableState,validObservableState}=require('./features');
const timestamp=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT/.test(v)&&Number.isFinite(Date.parse(v))?Date.parse(v):null;
function observeDecision(d,s={}){
 const base={sourceRevision:s.sourceRevision||null,payload:{}};
 const created=timestamp(d.createdAt),available=timestamp(d.availableAt),seen=timestamp(s.availableAt);
 const boundary=timestamp(s.eventAt)??(/^\d{4}-\d\d-\d\d$/.test(s.date||'')?Date.parse(`${s.date}T00:00:00Z`):null);
 if(d.mode!=='prospective'||!['over','entry'].includes(d.kind)||!d.matchId||!d.candidateId||!s.verified||String(d.matchId)!==String(s.matchId)||d.innings!==s.innings||d.eventBoundary!==s.eventBoundary||created==null||available==null||seen==null||boundary==null||created>=boundary||available>created||seen<boundary)return {...base,status:'unobserved'};
 if(!validObservableState(d.observableState)||!validObservableState(s.observableState)||contentHash(d.observableState)!==contentHash(s.observableState))return {...base,status:'unobserved'};
 if(s.confirmedUnavailableIds?.includes(d.candidateId))return {...base,status:'unavailable'};
 if(!s.actualPlayerId)return {...base,status:'unobserved'};
 if(s.actualPlayerId!==d.candidateId)return {...base,status:'not_used'};
 if(!s.outcome||!Object.values(s.outcome).every(Number.isFinite))return {...base,status:'unobserved'};
 return {...base,status:'observed',payload:s.outcome};
}
async function loadVerifiedOutcomes({client,decisions}){
 const {readSources,sourceRevision}=require('./runtimeAdapters');
 const {normalizeLearningMatch}=require('./sourceQuality'),{buildExamples}=require('./features');
 const identities=require('../../../../config/t20-learning-identities.json');
 const ids=[...new Set(decisions.map(d=>d.payload.matchId).filter(Boolean).map(String))];if(!ids.length)return [];
 const envelope=await readSources(client,undefined,ids),sources=[];
 for(const raw of envelope.matches){
  const revision=sourceRevision(raw,envelope.playerSources),key=envelope.seriesKeys[String(raw.series_id)];
  const tracked=(await client.query('select * from public.t20_learning_source where series_key=$1 and match_id=$2',[key,String(raw.match_id)])).rows[0];
  if(!tracked||tracked.revision!==revision)continue; // Correction must first pass validated enqueue.
  const availableAt=tracked.available_at.toISOString();
  const normalized=normalizeLearningMatch(raw,{playerSources:envelope.playerSources,identityMap:identities.reviewed,seriesKeys:envelope.seriesKeys,availableAt});
  const rows=normalized.match?buildExamples([normalized.match],{cutoff:availableAt.slice(0,10),includeStates:true}).rows:[];
  for(const decision of decisions.filter(d=>String(d.payload.matchId)===String(raw.match_id))){
   const d=decision.payload;
   const candidates=rows.filter(r=>r.task===d.kind&&Number(r.rowId.split(':')[1])===d.innings&&Number(r.rowId.split(':')[3])===d.eventBoundary);
   const actual=candidates.find(r=>r.playerKey===d.candidateId)||candidates[0];
   sources.push({decisionId:decision.id,verified:!!actual,sourceRevision:revision,availableAt,date:normalized.match?.date,
    matchId:String(raw.match_id),innings:d.innings,eventBoundary:d.eventBoundary,actualPlayerId:actual?.playerKey,outcome:actual?.targets,
    observableState:actual?.replayState?observableState(actual.replayState,d.candidateId):null});
  }
 }return sources;
}
async function reconcileOutcomes({client,matchIds=[],job,loadSources=loadVerifiedOutcomes}){
 if(!client)return require('../lib/db').withClient(c=>reconcileOutcomes({client:c,matchIds,job,loadSources}));
 const ids=matchIds.length?matchIds:job?.payload?.matchRevisions?.map(r=>r.matchId)||[];
 const counts={observed:0,notUsed:0,unavailable:0,unobserved:0,corrected:0};
 const repo=createLearningRepository(client);let cursor='00000000-0000-0000-0000-000000000000';
 while(true){
  const decisions=(await client.query(`select * from public.t20_decision where id>$1 and (cardinality($2::text[])=0 or payload->>'matchId'=any($2::text[])) order by id limit 250`,[cursor,ids])).rows;
  if(!decisions.length)break;cursor=decisions.at(-1).id;
  const sources=await loadSources({client,decisions});
  for(const record of decisions){
   const d={...record.payload,createdAt:record.created_at.toISOString()};
   const s=sources.find(s=>s.decisionId===record.id)||sources.find(s=>!s.decisionId&&String(s.matchId)===String(d.matchId)&&s.innings===d.innings&&s.eventBoundary===d.eventBoundary);
   if(!s?.sourceRevision)continue;
   const result=observeDecision(d,s),old=await repo.getCurrentOutcome(record.id);
   await repo.appendOutcome({decisionId:record.id,...result,sourceAvailableAt:s.availableAt||null});
   counts[{not_used:'notUsed'}[result.status]||result.status]++;
   if(old&&old.source_revision!==result.sourceRevision){
    counts.corrected++;
    if(record.run_key)await repo.appendRunEvent({runKey:record.run_key,eventKey:contentHash({decisionId:record.id,sourceRevision:result.sourceRevision}),kind:'invalidated',payload:{reason:'corrected_outcome',decisionId:record.id,sourceRevision:result.sourceRevision}});
   }
  }
 }return counts;
}
module.exports={observeDecision,reconcileOutcomes,loadVerifiedOutcomes};
