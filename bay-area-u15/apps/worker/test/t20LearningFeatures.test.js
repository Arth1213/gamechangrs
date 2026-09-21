"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {buildExamples,priorMatches,featuresAt,advanceState,entryTargets,overTargets}=require("../src/learning/features");
const {historyFor}=require("../src/learning/history");
const {FEATURE_NAMES}=require("../src/learning/contracts");
const {event,innings,match}=require("./helpers/t20LearningFixtures");
const cutoff="2026-09-20";
test("later and same-day matches cannot alter earlier features",()=>{
 const m=match(),future=match({matchId:"next",date:"2026-09-19"}),same=match({matchId:"same",date:m.date});
 const first=buildExamples([m],{cutoff}).rows;
 assert.deepEqual(buildExamples([future,same,m],{cutoff}).rows.filter(r=>r.matchId===m.matchId),first);
 assert.deepEqual(priorMatches([m,same,future],m.date),[]);
 assert.deepEqual(Object.keys(first[0].features),FEATURE_NAMES);
 assert.equal(first[0].features.priorPlayerRunsPerBall,null);
});
test("wide affects over runs not dot denominator; run-out is not bowler wicket",()=>{
 const events=[event({runs:1,batterRuns:0,extras:1,legal:false,countsAsFaced:false}),...Array.from({length:6},(_,n)=>event({eventIndex:n+1,runs:0,batterRuns:0,wicket:n===5,creditedWicket:false,playerOutId:n===5?"source:a":null}))];
 assert.deepEqual(overTargets(events),{over_runs:1,over_wicket:0,over_dot_fraction:1});
});
test("partial or two-bowler over is excluded",()=>{
 assert.equal(overTargets(innings().events.slice(0,5)),null);
 assert.equal(overTargets(innings().events.map((e,n)=>({...e,bowlerId:n===2?"source:d":e.bowlerId}))),null);
 for(const [reason,events] of [["partial_over",innings().events.slice(0,5)],["mixed_bowler_over",innings().events.map((e,n)=>({...e,bowlerId:n===2?"source:d":e.bowlerId}))]]){
  const r=buildExamples([match({innings:[innings({events})]})],{cutoff});assert.ok(r.exclusions.some(e=>e.reason===reason));assert.equal(r.rows.filter(x=>x.task==="over").length,0);
 }
});
test("first-ball dismissal retained; five-ball not-out is censored",()=>{
 assert.deepEqual(entryTargets([event({runs:0,batterRuns:0,wicket:true,creditedWicket:true,playerOutId:"source:a"})],"source:a"),{entry_runs6:0,entry_dismissed6:1});
 assert.equal(entryTargets(innings().events.slice(0,5),"source:a"),null);
 assert.deepEqual(entryTargets([event({wicket:true,creditedWicket:false,playerOutId:"source:b"})],"source:b"),{entry_runs6:0,entry_dismissed6:1});
});
test("eligible no-balls count as faced but wides do not",()=>{
 const events=[event({runs:1,batterRuns:0,extras:1,legal:false,countsAsFaced:false}),event({eventIndex:1,runs:5,batterRuns:4,extras:1,legal:false}),...Array.from({length:6},(_,n)=>event({eventIndex:n+2}))];
 assert.deepEqual(entryTargets(events,"source:a"),{entry_runs6:9,entry_dismissed6:0});
 assert.equal(overTargets(events).over_runs,12);
});
test("features are captured before label window; changes to future result don't leak",()=>{
 const m=match();const before=buildExamples([m],{cutoff}).rows.find(x=>x.task==="over");
 m.innings[0].events[5].runs=6;m.innings[0].events[5].batterRuns=6;m.result_text="later result";
 const after=buildExamples([m],{cutoff}).rows.find(x=>x.task==="over");
 assert.deepEqual(before.features,after.features);assert.notEqual(before.targets.over_runs,after.targets.over_runs);
});
test("non-striker entry freezes before any faced ball, including zero-ball run-out",()=>{
 const events=[event({eventIndex:0,strikerId:"source:a",nonStrikerId:"source:b"}),event({eventIndex:1,wicket:true,creditedWicket:false,playerOutId:"source:b"}),...Array.from({length:5},(_,n)=>event({eventIndex:n+2,nonStrikerId:"source:d"}))];
 const r=buildExamples([match({innings:[innings({events,wickets:1,target:100})]})],{cutoff});
 const b=r.rows.find(x=>x.task==="entry"&&x.playerKey==="source:b");
 assert.equal(b.features.score,0);assert.deepEqual(b.targets,{entry_runs6:0,entry_dismissed6:1});
});
test("state replay uses integer legal balls and prior dot pressure without mutation",()=>{
 const state={innings:2,score:50,wickets:2,legalBalls:22,target:140,priorDotStreak:2,strikerId:"source:a",nonStrikerId:"source:b",ballsFaced:{"source:a":5},ballsBowled:{"source:c":18},candidateId:"source:c"};
 const f=featuresAt(state,{});assert.equal(f.ballsRemaining,98);assert.equal(f.requiredRate,90*6/98);assert.equal(f.candidateOversRemaining,1);
 const next=advanceState(state,event({runs:0,batterRuns:0}));assert.equal(next.legalBalls,23);assert.equal(next.priorDotStreak,3);assert.equal(next.ballsFaced["source:a"],6);assert.equal(state.ballsFaced["source:a"],5);
});
test("raw player and opponent phase history stays separate and same-name IDs never merge",()=>{
 const m=match({date:"2025-09-01"});
 const h=historyFor([m],{date:cutoff,phase:"powerplay",task:"over",playerKey:"source:c",opponent:"A"});
 assert.deepEqual(h.player,{runs:6,balls:6,wickets:0,dots:0});assert.equal(h.opponent.balls,6);
 const absent=historyFor([m],{date:cutoff,phase:"powerplay",task:"over",playerKey:"source:other",opponent:"A"});assert.equal(absent.player.balls,0);
 const middle=historyFor([m],{date:cutoff,phase:"middle",task:"over",playerKey:"source:c",opponent:"A"});assert.equal(middle.player.balls,0);
});
test("unreconciled innings and future cutoff are excluded",()=>{
 assert.equal(buildExamples([match({date:"2026-09-21"})],{cutoff}).rows.length,0);
 assert.equal(buildExamples([match({innings:[innings({reconciled:false})]})],{cutoff}).rows.length,0);
});
test("unknown non-striker creates null context, never zero experience or fabricated entry",()=>{
 const m=match({innings:[innings({events:innings().events.map(e=>({...e,nonStrikerId:null}))})]});
 const r=buildExamples([m],{cutoff});assert.ok(r.exclusions.some(e=>e.reason==="missing_non_striker_context"));
 assert.equal(r.rows.find(r=>r.task==="over").features.nonStrikerBalls,null);
 assert.equal(r.rows.filter(r=>r.task==="entry").length,1);
});
