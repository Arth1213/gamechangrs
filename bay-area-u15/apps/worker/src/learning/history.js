"use strict";
const {verifiedKey}=require("./contracts");
const phaseAt=balls=>balls<36?"powerplay":balls<90?"middle":"death";
const empty=()=>({runs:0,balls:0,wickets:0,dots:0});
const key=(role,phase,id,opponent="*")=>JSON.stringify([role,phase,id,opponent]);
function createHistory(matches,date){
 const index=new Map();
 const add=(role,phase,id,opponent,values)=>{
  if(!verifiedKey(id))return;
  for(const team of ["*",opponent]){const k=key(role,phase,id,team),stats=index.get(k)||empty();for(const field of Object.keys(stats))stats[field]+=values[field];index.set(k,stats);}
 };
 for(const m of matches.filter(m=>m.date<date))for(const i of m.innings.filter(i=>i.reconciled)){
  let legalBalls=0;
  for(const e of i.events){const phase=phaseAt(legalBalls);
   add("over",phase,e.bowlerId,i.battingTeam,{runs:e.bowlerRuns,balls:Number(e.legal),wickets:Number(e.creditedWicket),dots:Number(e.legal&&e.runs===0)});
   add("entry",phase,e.strikerId,i.bowlingTeam,{runs:e.batterRuns,balls:Number(e.countsAsFaced),wickets:0,dots:Number(e.countsAsFaced&&e.batterRuns===0)});
   if(e.wicket)add("entry",phase,e.playerOutId,i.bowlingTeam,{runs:0,balls:0,wickets:1,dots:0});
   legalBalls+=Number(e.legal);
  }
 }
 return index;
}
function historyFor(matches,{date,phase,task,playerKey,opponent,index}){
 const lookup=index||createHistory(matches,date);
 return {player:{...(lookup.get(key(task,phase,playerKey))||empty())},opponent:{...(lookup.get(key(task,phase,playerKey,opponent))||empty())}};
}
module.exports={phaseAt,createHistory,historyFor};
