"use strict";
const {NORMALIZER_VERSION,contentHash,validDate,verifiedKey}=require("./contracts");
const {resolveIdentity}=require("./identity");
const {normalizeRunEvidence,buildMatchProfile}=require("../analytics/t20TacticalIntelligence");
const int=x=>Number.isInteger(x)&&x>=0;
const innNo=x=>Number(x.innings??x.innings_no);
const cleanName=x=>String(x||"").replace(/^did not bat\s*/i,"").replace(/\([^)]*\)/g,"").replace(/\s+c&\s*$/i,"").trim();
const nameKey=x=>cleanName(x).toLowerCase().replace(/[^a-z0-9]/g,"");
function validateInnings(i) {
 const reasons=[];const seen=new Set();let runs=0,wickets=0,balls=0;
 const bats=new Map(),bowls=new Map();
 if(![1,2].includes(i.number)||i.scheduledBalls!==120||![i.runs,i.wickets,i.legalBalls].every(int)||i.wickets>10||i.legalBalls>120||i.number===2&&(!int(i.target)||i.target<1))reasons.push("scorecard_semantics");
 if(!Array.isArray(i.events)||!i.events.length)return {accepted:false,reasons:[...reasons,"events_missing"]};
 let last=-1;
 for(const e of i.events){
  if(!int(e.eventIndex)||seen.has(e.eventIndex)||e.eventIndex<=last)reasons.push("event_identity");seen.add(e.eventIndex);last=e.eventIndex;
  if(![e.runs,e.batterRuns,e.extras,e.bowlerRuns].every(int)||e.runs!==e.batterRuns+e.extras||e.bowlerRuns>e.runs)reasons.push("run_semantics");
  if(["legal","countsAsFaced","wicket","creditedWicket"].some(k=>typeof e[k]!=="boolean"))reasons.push("event_semantics");
  if(!verifiedKey(e.strikerId)||!verifiedKey(e.bowlerId)||(e.nonStrikerId!=null&&!verifiedKey(e.nonStrikerId)))reasons.push("unresolved_identity");
  if(e.creditedWicket&&!e.wicket||e.wicket&&!verifiedKey(e.playerOutId))reasons.push("wicket_semantics");
  if(wickets>=10||balls>=120||i.number===2&&runs>=i.target)reasons.push("event_after_terminal_state");
  if(!bats.has(e.strikerId))bats.set(e.strikerId,{runs:0,balls:0,out:0});
  const bat=bats.get(e.strikerId);if(bat.out>0)reasons.push("dismissed_batter_returned");bat.runs+=e.batterRuns;bat.balls+=Number(e.countsAsFaced);
  if(e.wicket){if(!bats.has(e.playerOutId))bats.set(e.playerOutId,{runs:0,balls:0,out:0});bats.get(e.playerOutId).out++;}
  if(!bowls.has(e.bowlerId))bowls.set(e.bowlerId,{runs:0,balls:0,wickets:0});
  const bowl=bowls.get(e.bowlerId);bowl.runs+=e.bowlerRuns;bowl.balls+=Number(e.legal);bowl.wickets+=Number(e.creditedWicket);
  runs+=e.runs;wickets+=Number(e.wicket);balls+=Number(e.legal);
 }
 if(runs!==i.runs||wickets!==i.wickets||balls!==i.legalBalls)reasons.push("scorecard_mismatch");
 if(balls<120&&wickets<10&&!(i.number===2&&runs>=i.target))reasons.push("incomplete_innings");
 if(!Array.isArray(i.batters)||!Array.isArray(i.bowlers))reasons.push("player_scorecards_missing");
 const validateCards=(cards,stats,kind)=>{
  const ids=new Set();
  for(const c of cards||[]){
   if(!verifiedKey(c.id))reasons.push("unresolved_identity");
   if(ids.has(c.id))reasons.push("duplicate_player_scorecard");ids.add(c.id);
   const s=stats.get(c.id)||{runs:0,balls:0,out:0,wickets:0};
   if(kind==="bowler"&&c.balls>24)reasons.push("bowler_quota_exceeded");
   if(![c.runs,c.balls].every(int)||s.runs!==c.runs||s.balls!==c.balls||(kind==="bowler"?s.wickets!==c.wickets:s.out>1||typeof c.dismissed!=="boolean"||Boolean(s.out)!==c.dismissed))reasons.push(`${kind}_scorecard_mismatch`);
  }
  if([...stats.keys()].some(id=>!ids.has(id)))reasons.push(`${kind}_scorecard_missing`);
 };
 validateCards(i.batters,bats,"batter");validateCards(i.bowlers,bowls,"bowler");
 return {accepted:reasons.length===0,reasons:[...new Set(reasons)]};
}
function aliasMap(cards){
 const map=new Map();
 for(const c of cards){const name=cleanName(c.player_name),tokens=name.split(/\s+/);for(const alias of [name,`${tokens[0]?.[0]} ${tokens.slice(1).join(" ")}`,`${tokens[0]?.[0]} ${tokens.at(-1)}`]){
  const key=nameKey(alias),id=String(c.player_id);if(!key)continue;
  if(!map.has(key))map.set(key,id);else if(map.get(key)!==id)map.set(key,null);
 }}return map;
}
function normalizeLearningMatch(row,{identityMap=[],playerSources={},seriesKeys={},availableAt,mode="retrospective"}={}){
 if(typeof availableAt!=="string"||!Number.isFinite(Date.parse(availableAt)))throw new Error("availability_timestamp_required");
 if(!["retrospective","prospective"].includes(mode))throw new Error("invalid_learning_mode");
 const matchId=String(row.match_id);const exclusions=[];
 const reject=reason=>({match:null,exclusions:[{matchId,reasons:[reason]}]});
 const date=row.match_date instanceof Date?row.match_date.toISOString().slice(0,10):String(row.match_date||"").slice(0,10);
 if(!validDate(date))return reject("unavailable_date");
 if(date>availableAt.slice(0,10))return reject("future_match_date");
 const seriesKey=seriesKeys[String(row.series_id)];if(typeof seriesKey!=="string"||!seriesKey)return reject("unresolved_series");
 if(row.match_status!=="completed"||row.parse_status!=="parsed"||row.analytics_status!=="computed")return reject("source_not_verified");
 const rawInnings=row.innings_json||[],first=rawInnings.find(x=>innNo(x)===1);
 if(/\bDLS\b|Duckworth|revised\s+target|rain.?(?:rule|reduc)/i.test(row.result_text||""))return reject("unsupported_revised_target");
 // A full first innings supplies an observed standard allocation. An early
 // all-out without explicit allocation is not enough to infer a 20-over game.
 const allocation=row.scheduled_balls??(first?.legalBalls===120?120:null);
 if(allocation!==120)return reject("unsupported_or_unknown_allocation");
 if(new Set(rawInnings.map(innNo)).size!==rawInnings.length)return reject("duplicate_innings");
 const identity=id=>id==null?null:resolveIdentity(playerSources[String(id)]||{},identityMap).key;
 const repairs=[],innings=[];
 const crossCheck=buildMatchProfile(row);
 for(const raw of rawInnings){
  const number=innNo(raw),reasons=[];
  const bats=(row.batting_json||[]).filter(x=>innNo(x)===number&&!x.did_not_bat);
  const bowls=(row.bowling_json||[]).filter(x=>innNo(x)===number);
  if(bats.some(b=>b.retired_hurt||/retired|obstruct|timed.out/i.test(b.dismissal_type||"")))reasons.push("unsupported_dismissal");
  const aliases={striker:aliasMap(bats),bowler:aliasMap(bowls)};
  const resolveEventId=(rawId,observed,kind,index)=>{
   const key=nameKey(observed),map=aliases[kind];const known=map.get(key);
   if(map.has(key)&&known===null){reasons.push("ambiguous_commentary_identity");return null;}
   if(known!=null&&rawId!=null&&known!==String(rawId)){reasons.push("conflicting_source_identity");return null;}
   if(rawId==null&&known!=null)repairs.push({innings:number,eventIndex:index,kind:"explicit_commentary_identity",role:kind,playerId:known});
   return identity(rawId??known);
  };
  const events=(row.ball_events_json||[]).filter(e=>innNo(e)===number).sort((a,b)=>a.eventIndex-b.eventIndex).map(original=>{
   const e=normalizeRunEvidence(original);const text=String(e.commentaryText||"");
   if(e!==original)repairs.push({innings:number,eventIndex:e.eventIndex,kind:"explicit_no_ball_total",before:{runs:original.runs,batterRuns:original.batterRuns,extras:original.extras},after:{runs:e.runs,batterRuns:e.batterRuns,extras:e.extras}});
   if(text&&/\bOUT!/i.test(text)!==e.wicket)reasons.push("conflicting_wicket_evidence");
   const sides=text.split(/\s+to\s+/i);
   const strikerName=(sides[1]||"").split(/\s+OUT!|,|\s+(?:\d+\s+)?WIDES?|\s+NO\s*BALL/i)[0];
   const strikerId=resolveEventId(e.strikerPlayerId,strikerName,"striker",e.eventIndex);
   const bowlerId=resolveEventId(e.bowlerPlayerId,sides.length>1?sides[0]:"","bowler",e.eventIndex);
   const isWide=e.extraType==="wide",noBall=e.extraType==="no_ball";
   if(![null,undefined,"wide","no_ball","bye","leg_bye"].includes(e.extraType))reasons.push("unsupported_extras");
   if(isWide&&(e.legal||e.batterRuns!==0)||noBall&&e.legal)reasons.push("extra_ball_semantics");
   const credited=Boolean(e.wicket)&&!/run.?out|retired|obstruct/i.test(`${e.dismissalType||""} ${text}`);
   if(e.wicket&&typeof e.wicketCreditedToBowler==="boolean"&&e.wicketCreditedToBowler!==credited)reasons.push("conflicting_wicket_credit");
   return {eventIndex:e.eventIndex,runs:e.runs,batterRuns:e.batterRuns,extras:e.extras,bowlerRuns:["bye","leg_bye"].includes(e.extraType)?e.batterRuns:e.runs,legal:e.legal,countsAsFaced:!isWide,wicket:e.wicket,creditedWicket:credited,strikerId,nonStrikerId:identity(e.nonStrikerPlayerId),bowlerId,playerOutId:e.wicket?identity(e.playerOutId):null};
  });
  const target=number===2?Number(raw.targetRuns??(first?.runs+1)):null;
  if(number===2&&target!==first?.runs+1)reasons.push("unsupported_revised_target");
  const i={number,battingTeam:raw.battingTeam,bowlingTeam:[row.home_team,row.away_team].find(t=>t!==raw.battingTeam)||null,scheduledBalls:120,target,runs:raw.runs,wickets:raw.wickets,legalBalls:raw.legalBalls,events,
   batters:bats.map(b=>({id:identity(b.player_id),runs:b.runs,balls:b.balls_faced,dismissed:b.is_not_out===false})),bowlers:bowls.map(b=>({id:identity(b.player_id),runs:b.runs_conceded,balls:b.legal_balls,wickets:b.wickets})),reconciled:false};
  reasons.push(...validateInnings(i).reasons);
  if(!i.battingTeam||!i.bowlingTeam)reasons.push("team_identity_missing");
  const prior=crossCheck.innings.find(x=>innNo(x)===number);
  if(!prior?.reconciled)reasons.push("legacy_crosscheck_mismatch");
  if(reasons.length)exclusions.push({matchId,innings:number,reasons:[...new Set(reasons)]});else innings.push({...i,reconciled:true});
 }
 if(!innings.length)return {match:null,exclusions};
 // Include rejected source innings too: a correction must invalidate the
 // provenance even if the accepted training subset happens not to change.
 const rawEvidence={innings:rawInnings,batting:row.batting_json||[],bowling:row.bowling_json||[],events:[...(row.ball_events_json||[])].sort((a,b)=>innNo(a)-innNo(b)||a.eventIndex-b.eventIndex),result:row.result_text||null};
 const sourceRevision=contentHash({normalizerVersion:NORMALIZER_VERSION,seriesKey,date,innings,repairs,rawEvidence});
 return {match:{matchId,seriesKey,date,sourceRevision,availableAt,mode,normalizerVersion:NORMALIZER_VERSION,repairs,innings},exclusions};
}
module.exports={validateInnings,normalizeLearningMatch};
