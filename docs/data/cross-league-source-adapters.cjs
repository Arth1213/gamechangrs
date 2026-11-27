'use strict';
const assert=require('node:assert/strict');
const account=id=>'cricclubs:account:'+id;
function matchId(m){
 if(m.matchId||m.id)return String(m.matchId||m.id);
 const u=new URL(m.sourceUrl||m.url);
 return u.searchParams.get('matchId')||u.pathname.split('/').filter(Boolean).at(-1);
}
function allocation(value){
 if(Array.isArray(value)){assert(value.length&&value.every(x=>x===value[0]),'unequal_allocations');return value[0];}
 return value;
}
function stats(x,role){
 const batting=role==='batting';
 return {runs:x.runs,balls:batting?(x.sourceBallsFaced??x.ballsFaced??x.balls):(x.legalBalls??x.balls),
  legalBalls:batting?(x.legalBallsFaced??x.legalBalls??null):(x.legalBalls??x.balls),
  dismissals:batting?(typeof x.dismissed==='boolean'?Number(x.dismissed):typeof x.notOut==='boolean'?Number(!x.notOut):null):null,
  wickets:batting?null:(x.wickets??null),
  fours:batting?(x.fours??null):null,sixes:batting?(x.sixes??null):null,
  scorelessBalls:batting?(x.scorelessFaced??x.scorelessBallsFaced??x.scorelessBalls??x.dots??null):null,
  teamDotBalls:x.zeroTeamRunLegalBalls??x.teamDotBalls??null,
  bowlerZeroBalls:batting?null:(x.zeroBowlerRunLegalBalls??x.bowlerZeroChargedBalls??x.sourceBowlerDots??null)};
}
function start(x){
 if(!x)return null;
 const balls=x.sourceBallsFaced??x.balls;
 return {runs:x.runs,balls,complete:x.complete??x.completeWindow??(balls===6)};
}
function phases(x,role,overs){
 if(!x||overs!==20)return null;
 return Object.fromEntries(Object.entries(x).map(([phase,values])=>[phase,stats(values,role)]));
}
function adaptSource(kind,data,source,options={}){
 const rows=[];
 function add(m,x,role,pointer,details={}){
  const overs=allocation(details.allocatedOvers??m.allocatedOvers??options.allocatedOvers);
  const playerKey=details.playerKey??x?.canonicalKey??x?.identity?.canonicalKey??data.canonicalKey;
  const first=details.firstSix??x?.firstSix;
  rows.push({playerKey:playerKey||'unresolved:'+source.sha256+':'+pointer,name:details.name??x?.name??data.player??null,
   league:details.league,matchId:matchId(m),date:m.date??data.date,competition:m.competition??data.competition,
   allocatedOvers:overs,role,passed:details.passed===true,didNotBat:details.didNotBat===true,
   stats:details.didNotBat?null:stats(x,role),firstSix:role==='batting'&&!details.withholdSequence?start(first):null,
   phases:details.withholdSequence?null:phases(details.phases??x?.phases,role,overs),
   sourceUrl:m.sourceUrl??m.url??null,fullContextValidated:false,trainingReady:false,
   provenance:[{...source,pointer}]});
 }
 switch(kind){
 case 'ncca-long':
  data.records.forEach((r,i)=>{
   const e=r.deliveryEvidence;
   add(r,{...e.metrics,notOut:r.notOut},r.role,'/records/'+i,{
    playerKey:r.canonicalKey,name:r.name,league:'NCCA',passed:e.passed,
    firstSix:e.firstSixSourceFaced,withholdSequence:!!e.sequenceIssues?.length});
  });break;
 case 'ayan-scca':
  data.matches.forEach((m,i)=>{
   for(const role of ['batting','bowling'])if(m[role])add(m,m[role],role,'/matches/'+i+'/'+role,{
    league:'SCCA',allocatedOvers:20,passed:m.checks.targetIdentity===true&&m.checks.formatExplicit===true&&m.checks[role+'Totals']===true,
    phases:m[role+'Phases'],withholdSequence:m.checks.deliveryLabelOrder!==true});
  });break;
 case 'uccl':
  data.matches.forEach((m,i)=>{
   for(const role of ['batting','bowling'])if(m[role])add(m,m[role],role,'/matches/'+i+'/'+role,{
    league:'UCCL',playerKey:account(data.sourceAccount),passed:m[role+'TotalsReconciled'],
    firstSix:role==='batting'?m.firstSixSourceBalls:null});
  });break;
 case 'vedant-scca':
  data.matches.forEach((m,i)=>{
   const base={league:'SCCA',playerKey:account(data.ccPlayerId)};
   if(m.battingDNB)add(m,null,'batting','/matches/'+i+'/battingDNB',{...base,passed:true,didNotBat:true});
   for(const role of ['batting','bowling'])if(m[role])add(m,{...m[role].actual,notOut:m[role].expected?.notOut},role,'/matches/'+i+'/'+role,{
    ...base,passed:m[role].passed,firstSix:m[role].firstSix,phases:m[role].phases});
  });break;
 case 'scca-semifinal':
  data.targets.forEach((p,i)=>{
   for(const role of ['batting','bowling'])if(p[role])add(data,p[role],role,'/targets/'+i+'/'+role,{
    league:'SCCA',playerKey:options.identities?.[p.name],name:p.name,allocatedOvers:20,passed:data.browserTransferPassed});
  });break;
 case 'winter-followups':
  data.matches.forEach((m,i)=>{
   m.batting.forEach((p,j)=>add(m,p,'batting','/matches/'+i+'/batting/'+j,{league:'NCCA',passed:m.playerExtractReconciliationPassed}));
   if(m.bowling)add(m,m.bowling,'bowling','/matches/'+i+'/bowling',{league:'NCCA',passed:m.playerExtractReconciliationPassed});
  });break;
 case 'calgary':
  data.matches.forEach((m,i)=>{
   for(const role of ['batting','bowling'])if(m[role])add(m,m[role],role,'/matches/'+i+'/'+role,{
    league:'cricketcalgary',passed:m.individualTotalsReconciled,firstSix:role==='batting'?m.battingFirstSix:null,
    phases:m.phaseSummaries?Object.fromEntries(Object.entries(m.phaseSummaries).map(([k,v])=>[k,v[role]])):null,
    withholdSequence:m.firstSixAndPhasesWithheld});
  });break;
 case 'calgary-remainder': {
  const m=data.september,base={league:'cricketcalgary',playerKey:options.playerKey};
  if(m?.batting)add(m,{...m.batting,scorelessBalls:m.scorelessBalls},'batting','/september/batting',{
   ...base,passed:m.checks?.individualBatting===true&&m.checks?.deliveryTransfer===true,
   firstSix:Number.isFinite(m.firstSixRuns)?{runs:m.firstSixRuns,balls:Math.min(6,m.batting.balls)}:null,
   withholdSequence:m.checks?.targetBallLabels!==true});
  data.dnbAppearances.forEach((m,i)=>add(m,null,'batting','/dnbAppearances/'+i,{
   ...base,passed:data.checks?.allDnbBowlingTransfers===true,didNotBat:true}));
  break;
 }
 case 'pcl-t25':
  if(data.batting)add(data,data.batting,'batting','/batting',{
   league:'PittCL',passed:data.checks?.transfer===true&&data.checks?.individualBatting===true,
   firstSix:Number.isFinite(data.batting.firstSixRuns)?{runs:data.batting.firstSixRuns,balls:Math.min(6,data.batting.balls)}:null});
  if(data.bowling){
   const parts=/^(\d+)(?:\.([0-5]))?$/.exec(String(data.bowling.overs));
   assert(parts,'invalid_cricket_overs');
   const legalBalls=Number(parts[1])*6+Number(parts[2]??0);
   add(data,{...data.bowling,legalBalls},'bowling','/bowling',{
    league:'PittCL',passed:data.checks?.transfer===true&&data.checks?.individualBowling===true&&data.checks?.bowlingOverSequences===true});
  }
  break;
 case 'winter-batting-audit':
  data.matches.forEach((m,i)=>{
   if(m.batting)add(m,m.batting,'batting','/matches/'+i+'/batting',{
    league:'NCCA',passed:m.batting.individualTotalsAgree===true,withholdSequence:true});
   // This audit explicitly withholds bowling: numeric agreement alone is insufficient.
   if(m.bowling)add(m,m.bowling.sourceScorecard,'bowling','/matches/'+i+'/bowling',{
    league:'NCCA',passed:false,withholdSequence:true});
  });break;
 case 'harish':
  data.matches.forEach((m,i)=>add(m,m,'batting','/matches/'+i,{
   league:'NCCA',playerKey:account(data.ccPlayerId),passed:options.artifactValidated,
   didNotBat:m.didNotBat,firstSix:m.firstSixSourceFaced}));
  break;
 case 'shivam':
  data.completeInnings.forEach((m,i)=>{
   for(const role of ['batting','bowling'])m[role].forEach((p,j)=>add(m,p,role,'/completeInnings/'+i+'/'+role+'/'+j,{
    league:'NCCA',passed:m.scorecardReconciliationPassed,withholdSequence:!!m.dotContinuityFlags?.length}));
  });
  data.playerExtracts.forEach((m,i)=>add(m,m,'batting','/playerExtracts/'+i,{league:'NCCA',passed:m.playerExtractReconciliationPassed}));
  break;
 case 'jan-eleven':
  data.players.forEach((p,i)=>add({...data,date:data.matchDate},{...p.batting,canonicalKey:p.canonicalKey,name:p.name},'batting','/players/'+i,{
   league:'NCCA',passed:data.validation.passed,firstSix:p.firstSix,phases:p.phases}));
  break;
 case 'feb-twenty-two':
  data.innings.forEach((inning,i)=>{
   for(const role of ['batting','bowling'])inning[role].forEach((p,j)=>add({...data,date:data.matchDate,competition:data.seriesLabel},p,role,'/innings/'+i+'/'+role+'/'+j,{
    league:'NCCA',passed:inning.scorecardReconciliationPassed,withholdSequence:!!inning.dotContinuityFlags?.length}));
  });break;
 case 'sbs-normalized':
  data.innings.forEach((inning,i)=>{
   for(const [role,collection] of [['batting','batters'],['bowling','bowlers']])inning[collection].forEach((p,j)=>add({...data,date:data.matchDate},p,role,'/innings/'+i+'/'+collection+'/'+j,{
    league:'NCCA',playerKey:p.id,allocatedOvers:inning.scheduledBalls/6,passed:inning.reconciled}));
  });break;
 default:throw new Error('unknown_adapter '+kind);
 }
 return rows;
}
function coverage(roster,reviewedKeys,index){
 const exceptions=new Set(roster.explicitCollectionExceptions.map(x=>x.ccPlayerId)),excluded=new Set(roster.u19ExcludedAccountIds),reviewed=new Set(reviewedKeys);
 return roster.teams.flatMap(team=>team.players.filter(([,id])=>!excluded.has(id)||exceptions.has(id)).map(([name,id])=>{
  const playerKey=account(id),r=index.records.filter(x=>x.playerKey===playerKey);
  const roleCount=(role,overs)=>r.filter(x=>x.role===role&&(overs==null||x.allocatedOvers===overs)).length;
  return {name,team:team.name,playerKey,identityReviewed:reviewed.has(playerKey),acceptedRoles:r.length,
   battingInnings:roleCount('batting'),bowlingSpells:roleCount('bowling'),t20BattingInnings:roleCount('batting',20),t20BowlingSpells:roleCount('bowling',20),
   indexedMatches:new Set(r.map(x=>x.league+':'+x.matchId)).size,leagues:[...new Set(r.map(x=>x.league))].sort(),
   excludedRoles:index.excluded.filter(x=>x.playerKey===playerKey).length,DNB:index.nonAppearances.filter(x=>x.playerKey===playerKey).length,
   status:r.length?'partial_history':reviewed.has(playerKey)?'no_indexed_history':'identity_review_needed',
   completeCareer:false,productionImported:false};
 }));
}
module.exports={adaptSource,coverage};
