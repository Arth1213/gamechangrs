"use strict";
function event(overrides = {}) {
  return {eventIndex:0,runs:1,batterRuns:1,extras:0,bowlerRuns:1,legal:true,countsAsFaced:true,wicket:false,creditedWicket:false,strikerId:"source:a",nonStrikerId:"source:b",bowlerId:"source:c",playerOutId:null,...overrides};
}
function innings(overrides = {}) {
  return {number:2,battingTeam:"A",bowlingTeam:"B",scheduledBalls:120,target:6,runs:6,wickets:0,legalBalls:6,
    events:Array.from({length:6},(_,i)=>event({eventIndex:i})),batters:[{id:"source:a",runs:6,balls:6,dismissed:false},{id:"source:b",runs:0,balls:0,dismissed:false}],bowlers:[{id:"source:c",runs:6,balls:6,wickets:0}],reconciled:true,...overrides};
}
function match(overrides = {}) {
  return {matchId:"1",seriesKey:"milc-fixture",date:"2026-09-18",sourceRevision:"r1",availableAt:"2026-09-19T00:00:00Z",mode:"retrospective",innings:[innings()],...overrides};
}
function rawMatch() {
  const events=Array.from({length:120},(_,i)=>({innings:1,eventIndex:i+1,over:Math.floor(i/6),ballInOver:i%6+1,runs:1,batterRuns:1,extras:0,extraType:null,legal:true,wicket:false,wicketCreditedToBowler:false,strikerPlayerId:1,nonStrikerPlayerId:2,bowlerPlayerId:3+Math.floor(i/6)%5,playerOutId:null,commentaryText:""}));
  return {series_id:1,match_id:1,match_date:"2026-09-18",match_status:"completed",parse_status:"parsed",analytics_status:"computed",result_text:"B won",home_team:"A",away_team:"B",scheduled_balls:120,
    innings_json:[{innings:1,battingTeam:"A",runs:120,wickets:0,legalBalls:120,targetRuns:null}],ball_events_json:events,
    batting_json:[{innings_no:1,player_id:1,player_name:"Alpha Batter",runs:120,balls_faced:120,is_not_out:true},{innings_no:1,player_id:2,player_name:"Beta Batter",runs:0,balls_faced:0,is_not_out:true}],
    bowling_json:Array.from({length:5},(_,n)=>({innings_no:1,player_id:3+n,player_name:n===0?"Gamma Bowler":`Bowler ${n}`,runs_conceded:24,legal_balls:24,wickets:0})),players_json:[]};
}
const sourceOptions = () => ({identityMap:[],playerSources:Object.fromEntries(Array.from({length:7},(_,n)=>[n+1,{sourceSystem:"cricclubs",league:"MiLC",sourceId:String(n+1)}])),seriesKeys:{1:"milc-fixture"},availableAt:"2026-09-19T00:00:00Z",mode:"retrospective"});
module.exports={event,innings,match,rawMatch,sourceOptions};
