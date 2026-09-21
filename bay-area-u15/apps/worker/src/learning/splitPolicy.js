"use strict";
const {validDate}=require("./contracts");
function assignDateSplits(rows){
 const matchDates=new Map();for(const r of rows){if(!validDate(r.date))throw new Error("invalid_split_date");if(matchDates.has(r.matchId)&&matchDates.get(r.matchId)!==r.date)throw new Error("match_date_conflict");matchDates.set(r.matchId,r.date);}
 const dates=[...new Set(rows.map(r=>r.date))].sort(),a=Math.floor(dates.length*.7),b=Math.floor(dates.length*.85);
 return {status:a>0&&b>a&&b<dates.length?"ready":"insufficient_dates",trainDates:dates.slice(0,a),validationDates:dates.slice(a,b),testDates:dates.slice(b),matchIds:Object.fromEntries(dates.map(d=>[d,[...new Set(rows.filter(r=>r.date===d).map(r=>r.matchId))].sort()]))};
}
function validateSplit(split,rows){
 const groups=[split.trainDates,split.validationDates,split.testDates];
 if(groups.some(g=>!Array.isArray(g)||g.some(d=>!validDate(d))))throw new Error("invalid_split");
 const all=groups.flat();if(new Set(all).size!==all.length||all.join()!==[...all].sort().join())throw new Error("invalid_split");
 if(rows.some(r=>!all.includes(r.date)))throw new Error("invalid_split_unassigned_date");
 return {...split,status:groups.every(g=>g.length)?"ready":"insufficient_dates",matchIds:Object.fromEntries(all.map(d=>[d,[...new Set(rows.filter(r=>r.date===d).map(r=>r.matchId))].sort()]))};
}
module.exports={assignDateSplits,validateSplit};
