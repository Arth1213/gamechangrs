"use strict";
const test=require("node:test");const assert=require("node:assert/strict");
const {resolveIdentity}=require("../src/learning/identity");
const {normalizeLearningMatch,validateInnings}=require("../src/learning/sourceQuality");
const {event,innings,rawMatch,sourceOptions}=require("./helpers/t20LearningFixtures");
test("names never link identities; incomplete and synthetic IDs remain unresolved",()=>{
  const a={sourceSystem:"cricclubs",league:"MiLC",sourceId:"123",name:"Aryan Patel"};
  assert.notEqual(resolveIdentity(a,[]).key,resolveIdentity({...a,sourceId:"987"},[]).key);
  for(const p of [{...a,sourceId:"synthetic:aryan-patel"},{...a,sourceId:""},{...a,league:null}])assert.equal(resolveIdentity(p,[]).key,null);
});
test("reviewed identity needs provenance and rejects conflicting mappings",()=>{
 const p={sourceSystem:"cricclubs",league:"MiLC",sourceId:"123"};
 const m={status:"reviewed",sourceKeys:["cricclubs:MiLC:123"],canonicalKey:"reviewed:123",evidenceRefs:["source:123"],reviewedBy:"operator"};
 assert.deepEqual(resolveIdentity(p,[m]),{key:"reviewed:123",basis:"reviewed"});
 assert.throws(()=>resolveIdentity(p,[m,{...m,canonicalKey:"other"}]),/ambiguous_identity/);
 assert.throws(()=>resolveIdentity(p,[{...m,evidenceRefs:[]}]),/identity_provenance/);
});
test("complete chase is valid",()=>assert.deepEqual(validateInnings(innings()),{accepted:true,reasons:[]}));
for(const [name,change,reason] of [
 ["duplicate",i=>({...i,events:[...i.events,i.events[0]]}),"event_identity"],
 ["inconsistent totals",i=>({...i,runs:7}),"scorecard_mismatch"],
 ["negative",i=>({...i,runs:-1}),"scorecard_semantics"],
 ["fractional runs",i=>({...i,events:[event({runs:.5,batterRuns:.5}),...i.events.slice(1)]}),"run_semantics"],
 ["after chase",i=>({...i,target:5}),"event_after_terminal_state"],
 ["after ten wickets",i=>({...i,target:null,events:Array.from({length:11},(_,n)=>event({eventIndex:n,wicket:true,creditedWicket:true,playerOutId:"source:a"})),runs:11,wickets:11,legalBalls:11}),"event_after_terminal_state"],
 ["unattributed wicket",i=>({...i,events:[event({wicket:true,playerOutId:null}),...i.events.slice(1)]}),"wicket_semantics"],
 ["missing full innings",i=>({...i,number:1,target:null}),"incomplete_innings"],
 ["scorecard batter",i=>({...i,batters:[{...i.batters[0],runs:5},i.batters[1]]}),"batter_scorecard_mismatch"],
 ["scorecard bowler",i=>({...i,bowlers:[{...i.bowlers[0],wickets:1}]}),"bowler_scorecard_mismatch"]
])test(name,()=>assert.ok(validateInnings(change(innings())).reasons.includes(reason)));
test("byes are team runs not bowler runs and run-out is not a credited wicket",()=>{
 const i=innings({target:6,events:[event({eventIndex:0,runs:1,batterRuns:0,extras:1,bowlerRuns:0}),...Array.from({length:5},(_,n)=>event({eventIndex:n+1,wicket:n===4,creditedWicket:false,playerOutId:n===4?"source:b":null}))],wickets:1,
 batters:[{id:"source:a",runs:5,balls:6,dismissed:false},{id:"source:b",runs:0,balls:0,dismissed:true}],bowlers:[{id:"source:c",runs:5,balls:6,wickets:0}]});
 assert.equal(validateInnings(i).accepted,true);
});
test("raw normalization is deterministic, records versions and rejects unavailable date",()=>{
 const raw=rawMatch();const opts=sourceOptions();const a=normalizeLearningMatch(raw,opts);
 assert.ok(a.match);assert.equal(a.exclusions.length,0);assert.equal(a.match.innings[0].events[0].strikerId,"cricclubs:MiLC:1");
 assert.equal(a.match.sourceRevision,normalizeLearningMatch({...raw,ball_events_json:[...raw.ball_events_json].reverse()},opts).match.sourceRevision);
 assert.ok(a.match.normalizerVersion);assert.equal(a.match.availableAt,opts.availableAt);
 assert.equal(normalizeLearningMatch({...raw,match_date:null},opts).match,null);
});
test("DLS, unknown allocation, missing series and unverified lifecycle cannot create labels",()=>{
 const raw=rawMatch();const opts=sourceOptions();
 for(const patch of [{result_text:"B won by DLS"},{scheduled_balls:90},{match_status:"scheduled"},{parse_status:"failed"},{analytics_status:"pending"}])assert.equal(normalizeLearningMatch({...raw,...patch},opts).match,null);
 assert.equal(normalizeLearningMatch(raw,{...opts,seriesKeys:{}}).match,null);
 assert.throws(()=>normalizeLearningMatch(raw,{...opts,availableAt:null}),/availability/);
});
test("conflicting commentary identity is excluded, never silently reassigned",()=>{
 const raw=rawMatch();raw.ball_events_json[0].commentaryText="Gamma Bowler to Beta Batter, 1 run";
 assert.equal(normalizeLearningMatch(raw,sourceOptions()).match,null);
});
test("ambiguous commentary aliases are excluded",()=>{
 const raw=rawMatch();raw.batting_json[0].player_name="Amit Batter";raw.batting_json[1].player_name="Arun Batter";
 raw.ball_events_json[0].commentaryText="Gamma Bowler to A Batter, 1 run";
 const r=normalizeLearningMatch(raw,sourceOptions());assert.equal(r.match,null);assert.ok(r.exclusions.some(e=>e.reasons.includes("ambiguous_commentary_identity")));
});
test("explicit no-ball total repair is recorded and faced-ball semantics reconciled",()=>{
 const raw=rawMatch();raw.ball_events_json.unshift({...raw.ball_events_json[0],eventIndex:0,runs:1,batterRuns:0,extras:1,extraType:"no_ball",legal:false,commentaryText:"Gamma Bowler to Alpha Batter, 5 runs NO BALL"});
 raw.innings_json[0].runs=125;raw.batting_json[0].runs=124;raw.batting_json[0].balls_faced=121;raw.bowling_json[0].runs_conceded=29;
 const r=normalizeLearningMatch(raw,sourceOptions());assert.ok(r.match);assert.equal(r.match.innings[0].events[0].countsAsFaced,true);assert.equal(r.match.repairs[0].kind,"explicit_no_ball_total");
});
test("missing source identity never falls back to name matching",()=>{
 const r=normalizeLearningMatch(rawMatch(),{...sourceOptions(),playerSources:{}});
 assert.equal(r.match,null);assert.ok(r.exclusions.some(e=>e.reasons.includes("unresolved_identity")));
});
test("impossible workload and batting after dismissal are rejected",()=>{
 const i=innings();i.events[0]={...i.events[0],wicket:true,creditedWicket:true,playerOutId:"source:a"};i.wickets=1;
 assert.ok(validateInnings(i).reasons.includes("dismissed_batter_returned"));
 const raw=rawMatch();raw.ball_events_json.forEach(e=>{e.bowlerPlayerId=3;});raw.bowling_json=[{...raw.bowling_json[0],legal_balls:120,runs_conceded:120}];
 assert.ok(normalizeLearningMatch(raw,sourceOptions()).exclusions[0].reasons.includes("bowler_quota_exceeded"));
});
test("valid second innings survives first event reconciliation failure",()=>{
 const raw=rawMatch();raw.ball_events_json[0].runs=2;
 const chase=Array.from({length:120},(_,n)=>({...rawMatch().ball_events_json[n],innings:2,runs:n===119?2:1,batterRuns:n===119?2:1}));
 raw.innings_json.push({innings:2,battingTeam:"B",runs:121,wickets:0,legalBalls:120,targetRuns:121});
 raw.ball_events_json.push(...chase);
 raw.batting_json.push(...raw.batting_json.map(b=>({...b,innings_no:2,runs:b.player_id===1?121:0})));
 raw.bowling_json.push(...raw.bowling_json.map(b=>({...b,innings_no:2,runs_conceded:b.player_id===7?25:24})));
 const r=normalizeLearningMatch(raw,sourceOptions());assert.deepEqual(r.match.innings.map(i=>i.number),[2]);assert.equal(r.exclusions[0].innings,1);
 const before=r.match.sourceRevision;raw.ball_events_json[0].runs=3;
 assert.notEqual(normalizeLearningMatch(raw,sourceOptions()).match.sourceRevision,before);
});
