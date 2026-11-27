'use strict';
// Offline, source-stratified history. This does not admit records to model training.
const assert=require('node:assert/strict');
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
function checkDate(date){
 const d=new Date(date+'T00:00:00Z');
 assert(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(+d)&&d.toISOString().slice(0,10)===date,'invalid_date');
}
function indexHistory(input,reviewedKeys){
 const allowed=new Set(reviewedKeys),seen=new Map(),records=[],excluded=[],nonAppearances=[];
 let duplicateCount=0;
 for(const source of input){
  const r=structuredClone(source);checkDate(r.date);
  assert(r.provenance?.length&&r.provenance.every(p=>p.file&&/^[a-f0-9]{64}$/.test(p.sha256)&&p.pointer?.startsWith('/')),'provenance_required');
  assert(['batting','bowling'].includes(r.role)&&r.league&&r.matchId&&r.competition,'invalid_grain');
  assert(Number.isInteger(r.allocatedOvers)&&r.allocatedOvers>0,'allocation_required');
  const id=stable([r.league,r.matchId,r.playerKey,r.role]);
  const content=stable({...r,name:undefined,provenance:undefined});
  if(seen.has(id)){
   const prior=seen.get(id);assert.equal(prior.content,content,'conflicting_role '+id);
   prior.row.provenance=[...new Map([...prior.row.provenance,...r.provenance].map(p=>[stable(p),p])).values()];duplicateCount++;continue;
  }
  seen.set(id,{content,row:r});
  if(!allowed.has(r.playerKey)){excluded.push({...r,reason:'identity_not_reviewed'});continue;}
  if(r.passed!==true){excluded.push({...r,reason:'role_validation_failed'});continue;}
  if(r.didNotBat===true){assert(r.role==='batting'&&r.stats===null,'DNB_must_be_null');nonAppearances.push(r);continue;}
  assert(r.stats&&Number.isFinite(r.stats.runs)&&Number.isFinite(r.stats.balls),'stats_required');
  for(const v of Object.values(r.stats))assert(v===null||(Number.isFinite(v)&&v>=0),'invalid_stat');
  if(r.firstSix){assert(r.firstSix.balls>=0&&r.firstSix.balls<=6&&r.firstSix.runs>=0,'invalid_start');assert.equal(r.firstSix.complete,r.firstSix.balls===6,'start_completeness');}
  if(r.phases){
   assert.equal(r.allocatedOvers,20,'phase_format_mismatch');
   assert.deepEqual(Object.keys(r.phases).sort(),['death','middle','powerplay'],'invalid_phase_names');
   const phases=Object.values(r.phases);
   for(const p of phases)for(const v of Object.values(p))assert(v===null||(Number.isFinite(v)&&v>=0),'invalid_phase_stat');
   for(const key of ['runs','balls'])assert.equal(phases.reduce((n,p)=>n+p[key],0),r.stats[key],'phase_total_'+key);
  }
  records.push(r);
 }
 records.sort((a,b)=>a.date.localeCompare(b.date)||stable([a.league,a.matchId,a.playerKey,a.role]).localeCompare(stable([b.league,b.matchId,b.playerKey,b.role])));
 return {schemaVersion:1,records,excluded,nonAppearances,duplicateCount,trainingReady:false,productionImported:false};
}
function historyView(records,asOfDate){
 checkDate(asOfDate);const groups=new Map();
 for(const r of records){
  if(r.date>=asOfDate||r.passed!==true||r.didNotBat)continue;
  const id=stable([r.playerKey,r.league,r.competition,r.allocatedOvers,r.role]);
  if(!groups.has(id))groups.set(id,{playerKey:r.playerKey,name:r.name,league:r.league,competition:r.competition,allocatedOvers:r.allocatedOvers,role:r.role,rows:[]});
  groups.get(id).rows.push(r);
 }
 return [...groups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([,g])=>{
  const {rows,...meta}=g;rows.sort((a,b)=>a.date.localeCompare(b.date));const sum=k=>rows.reduce((n,r)=>n+r.stats[k],0);
  const knownTotal=k=>rows.every(r=>r.stats[k]!=null)?sum(k):null;
  const runs=sum('runs'),balls=sum('balls'),complete=rows.filter(r=>r.firstSix?.complete),partial=rows.filter(r=>r.firstSix&&!r.firstSix.complete);
  return {...meta,asOfDate,appearances:rows.length,runs,balls,wickets:knownTotal('wickets'),dismissals:knownTotal('dismissals'),scorelessBalls:knownTotal('scorelessBalls'),teamDotBalls:knownTotal('teamDotBalls'),
   scoringRate:balls?runs/balls*(g.role==='batting'?100:6):null,completeStarts:complete.length,partialStarts:partial.length,completeStartRuns:complete.length?complete.reduce((n,r)=>n+r.firstSix.runs,0):null,
   earliest:rows[0].date,latest:rows.at(-1).date,matchIds:rows.map(r=>r.matchId),interpretation:'Descriptive history within one competition and allocation; no MiLC equivalence or causal recommendation'};
 });
}
module.exports = {indexHistory, historyView};
