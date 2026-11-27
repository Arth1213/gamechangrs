"use strict";
function eligibleCandidates({kind,players,state}){
 if(!['bowler','batter'].includes(kind)||!Array.isArray(players)||!state)throw new Error('invalid_eligibility_context');
 const eligible=[],conditional=[],exclusions=[],seen=new Set();
 for(const p of players){
  let reason=null,unknown=state.availabilityConfirmed!==true||p.available!==true;
  if(typeof p.id!=='string'||!p.id||seen.has(p.id))reason='invalid_or_duplicate_identity';seen.add(p.id);
  if(p.available===false)reason='unavailable';
  if(kind==='bowler'){
   if(p.ballsBowled==null)unknown=true;
   else if(!Number.isInteger(p.ballsBowled)||p.ballsBowled<0)reason='invalid_workload';
   else if(p.ballsBowled>18)reason='insufficient_over_quota';
   if(state.lastBowlerId===p.id)reason='consecutive_over';
   if(state.lastBowlerId===undefined)unknown=true;
  }else if(['out','batting'].includes(p.status))reason='already_used_batter';else if(p.status!=='unbatted')unknown=true;
  if(reason)exclusions.push({id:p.id,reason});else (unknown?conditional:eligible).push(p);
 }
 return {eligible,conditional,exclusions};
}
module.exports={eligibleCandidates};
