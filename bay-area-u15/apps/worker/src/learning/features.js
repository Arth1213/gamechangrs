"use strict";
const {FEATURE_NAMES,validDate,verifiedKey}=require("./contracts");
const {phaseAt,createHistory,historyFor}=require("./history");
function priorMatches(matches,date){return matches.filter(m=>m.date<date);}
const divide=(a,b)=>b>0?a/b:null;
function validDecisionState(s,kind){
 return !!s&&['over','entry'].includes(kind)&&[1,2].includes(s.innings)
  &&Number.isInteger(s.legalBalls)&&s.legalBalls>=0&&s.legalBalls<120
  &&(kind!=='over'||s.legalBalls%6===0)&&Number.isInteger(s.score)&&s.score>=0
  &&Number.isInteger(s.wickets)&&s.wickets>=0&&s.wickets<10
  &&(s.innings===1||Number.isInteger(s.target)&&s.target>s.score);
}
function validObservableState(s){
 const keys=['version','innings','legalBalls','score','wickets','target','strikerId','nonStrikerId','strikerBalls','nonStrikerBalls','candidateBallsBowled','lastBowlerId','priorDotStreak'];
 return !!s&&Object.keys(s).sort().join()===keys.sort().join()&&s.version==='t20-state-v1'&&[1,2].includes(s.innings)
  &&['legalBalls','score','wickets','strikerBalls','nonStrikerBalls','candidateBallsBowled','priorDotStreak'].every(k=>Number.isInteger(s[k])&&s[k]>=0)
  &&s.legalBalls<=120&&s.wickets<=10&&s.candidateBallsBowled<=24&&verifiedKey(s.strikerId)&&verifiedKey(s.nonStrikerId)
  &&(s.lastBowlerId===null||verifiedKey(s.lastBowlerId))&&(s.innings===1?s.target===null:Number.isInteger(s.target)&&s.target>0);
}
function observableState(state,candidateId){
 const snapshot={version:'t20-state-v1',innings:state.innings,legalBalls:state.legalBalls,score:state.score,wickets:state.wickets,
  target:state.innings===1?null:state.target,strikerId:state.strikerId,nonStrikerId:state.nonStrikerId,
  strikerBalls:state.ballsFaced?.[state.strikerId]||0,nonStrikerBalls:state.ballsFaced?.[state.nonStrikerId]||0,
  candidateBallsBowled:state.ballsBowled?.[candidateId]||0,lastBowlerId:state.lastBowlerId,priorDotStreak:state.priorDotStreak};
 return validObservableState(snapshot)?snapshot:null;
}
function featuresAt(state,history={}){
 const phase=phaseAt(state.legalBalls),remaining=120-state.legalBalls;
 const required=state.innings===2&&Number.isFinite(state.target)?Math.max(0,state.target-state.score):null;
 const workload=state.candidateId==null?null:(state.ballsBowled[state.candidateId]||0);
 const h=history.player||{},o=history.opponent||{};
 const values=[Number(state.innings===2),Number(phase==="powerplay"),Number(phase==="middle"),Number(phase==="death"),state.score,state.wickets,remaining,required,required==null?null:divide(required*6,remaining),state.priorDotStreak,
  state.strikerId==null?null:(state.ballsFaced[state.strikerId]||0),state.nonStrikerId==null?null:(state.ballsFaced[state.nonStrikerId]||0),workload,workload==null?null:Math.max(0,24-workload)/6,
  h.balls||null,divide(h.runs,h.balls),divide(h.wickets,h.balls),divide(h.dots,h.balls),o.balls||null,divide(o.runs,o.balls)];
 return Object.fromEntries(FEATURE_NAMES.map((name,n)=>[name,values[n]]));
}
function advanceState(s,e){
 const legalBalls=s.legalBalls+Number(e.legal),ballsFaced={...s.ballsFaced},ballsBowled={...s.ballsBowled};
 if(e.strikerId!=null)ballsFaced[e.strikerId]=(ballsFaced[e.strikerId]||0)+Number(e.countsAsFaced);
 if(e.bowlerId!=null)ballsBowled[e.bowlerId]=(ballsBowled[e.bowlerId]||0)+Number(e.legal);
 return {...s,score:s.score+e.runs,wickets:s.wickets+Number(e.wicket),legalBalls,phase:phaseAt(legalBalls),ballsFaced,ballsBowled,
  priorDotStreak:e.runs>0?0:e.legal?s.priorDotStreak+1:s.priorDotStreak,
  lastBowlerId:e.legal&&legalBalls%6===0?e.bowlerId:s.lastBowlerId};
}
function overTargets(events){
 const legal=events.filter(e=>e.legal);
 if(legal.length!==6||new Set(events.map(e=>e.bowlerId)).size!==1||!verifiedKey(events[0]?.bowlerId))return null;
 return {over_runs:events.reduce((s,e)=>s+e.runs,0),over_wicket:Number(events.some(e=>e.creditedWicket)),over_dot_fraction:legal.filter(e=>e.runs===0).length/6};
}
function entryTargets(events,id){
 let runs=0,balls=0;
 for(const e of events){if(e.strikerId===id){runs+=e.batterRuns;balls+=Number(e.countsAsFaced);}
  if(e.wicket&&e.playerOutId===id)return {entry_runs6:runs,entry_dismissed6:1};
  if(balls>=6)return {entry_runs6:runs,entry_dismissed6:0};
 }return null;
}
function buildExamples(matches,{cutoff,includeStates=false}){
 if(!validDate(cutoff))throw new Error("invalid_feature_cutoff");
 const sorted=[...matches].sort((a,b)=>a.date.localeCompare(b.date)||a.matchId.localeCompare(b.matchId)),rows=[],exclusions=[];
 const histories=new Map(),seenMatches=new Set();
 for(const m of sorted){
  if(!validDate(m.date)||m.date>cutoff){exclusions.push({matchId:m.matchId,reason:"outside_cutoff"});continue;}
  if(seenMatches.has(m.matchId))throw new Error("duplicate_match_revision");seenMatches.add(m.matchId);
  if(!histories.has(m.date))histories.set(m.date,createHistory(sorted,m.date));
  for(const i of m.innings){
   const exclude=(reason,extra={})=>exclusions.push({matchId:m.matchId,innings:i.number,reason,...extra});
   if(!i.reconciled){exclude("unreconciled_innings");continue;}
   const missingNonStriker=i.events.filter(e=>!verifiedKey(e.nonStrikerId)).length;
   if(missingNonStriker)exclude("missing_non_striker_context",{events:missingNonStriker,contextOnly:true});
   let s={innings:i.number,phase:"powerplay",score:0,wickets:0,legalBalls:0,target:i.target,priorDotStreak:0,strikerId:null,nonStrikerId:null,ballsFaced:{},ballsBowled:{},candidateId:null,lastBowlerId:null,availabilityConfirmed:false};
   const entries=new Set();let overStart=null,overEvents=[];
   const makeRow=(task,playerKey,state,targets,boundary)=>{
    const phase=phaseAt(state.legalBalls),opponent=task==="over"?i.battingTeam:i.bowlingTeam;
    const history=historyFor(sorted,{date:m.date,phase,task,playerKey,opponent,index:histories.get(m.date)});
    return {rowId:`${m.matchId}:${i.number}:${task}:${boundary}:${playerKey}`,matchId:m.matchId,date:m.date,season:m.date.slice(0,4),phase,task,playerKey,opponent,sourceRevision:m.sourceRevision,mode:m.mode,features:featuresAt({...state,candidateId:playerKey},history),targets,...(includeStates?{replayState:state}:{})};
   };
   for(let n=0;n<i.events.length;n++){
    const e=i.events[n];
    s={...s,strikerId:e.strikerId,nonStrikerId:e.nonStrikerId};
    if(!overStart){overStart={state:s,boundary:e.eventIndex};overEvents=[];}
    for(const id of [e.strikerId,e.nonStrikerId]){
     if(!verifiedKey(id)||entries.has(id))continue;entries.add(id);
     const targets=entryTargets(i.events.slice(n),id);
     if(targets)rows.push(makeRow("entry",id,s,targets,e.eventIndex));else exclude("entry_right_censored",{playerKey:id,eventBoundary:e.eventIndex});
    }
    overEvents.push(e);s=advanceState(s,e);
    if(e.legal&&s.legalBalls%6===0){
     const targets=overTargets(overEvents),bowler=overEvents[0].bowlerId,start=overStart.state;
     if(!targets)exclude("mixed_bowler_over",{eventBoundary:overStart.boundary});
     else if((start.ballsBowled[bowler]||0)>18)exclude("bowler_quota_exceeded",{eventBoundary:overStart.boundary});
     else if(start.lastBowlerId===bowler)exclude("consecutive_bowler_overs",{eventBoundary:overStart.boundary});
     else rows.push(makeRow("over",bowler,start,targets,overStart.boundary));
     overStart=null;overEvents=[];
    }
   }
   if(overEvents.length)exclude("partial_over",{eventBoundary:overStart.boundary});
  }
 }
 return {rows:rows.sort((a,b)=>a.date.localeCompare(b.date)||a.matchId.localeCompare(b.matchId)||a.task.localeCompare(b.task)||a.rowId.localeCompare(b.rowId)),exclusions};
}
module.exports={priorMatches,featuresAt,advanceState,overTargets,entryTargets,buildExamples,observableState,validObservableState,validDecisionState};
