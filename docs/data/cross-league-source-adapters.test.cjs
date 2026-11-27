'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {adaptSource,coverage}=require('./cross-league-source-adapters.cjs');
const {indexHistory}=require('./cross-league-role-index.cjs');
const source={file:'fixture.json',sha256:'a'.repeat(64)};
const key='cricclubs:account:1';
const match={id:'m1',sourceUrl:'https://cricclubs.com/NCCA/results/m1',date:'2026-06-01',competition:'T20 D1'};
const bat={runs:12,sourceBallsFaced:10,legalBallsFaced:9,fours:1,sixes:0,scorelessFaced:4};
const bowl={runs:12,legalBalls:12,wickets:1,zeroTeamRunLegalBalls:7,zeroBowlerRunLegalBalls:8};
test('NCCA maps source BF and legal bowling balls separately, excludes failed role',()=>{
 const rows=adaptSource('ncca-long',{records:[
  {...match,name:'Player',canonicalKey:key,matchId:'m1',allocatedOvers:45,role:'batting',balls:10,runs:12,notOut:false,deliveryEvidence:{passed:true,metrics:bat,sequenceIssues:[],firstSixSourceFaced:{runs:2,sourceBallsFaced:6}}},
  {...match,name:'Player',canonicalKey:key,matchId:'m2',allocatedOvers:45,role:'bowling',deliveryEvidence:{passed:false,metrics:bowl}}
 ]},source);
 assert.equal(rows.length,2);assert.equal(rows[0].stats.balls,10);assert.equal(rows[0].stats.legalBalls,9);
 assert.equal(rows[1].stats.balls,12);assert.equal(rows[1].stats.teamDotBalls,7);assert.equal(rows[1].stats.bowlerZeroBalls,8);
 const d=indexHistory(rows,[key]);assert.equal(d.records.length,1);assert.equal(d.excluded.length,1);
 assert.equal(rows[0].phases,null);assert.equal(rows[0].provenance[0].pointer,'/records/0');
});
test('Ayan requires explicit format and target identity, not truthy status strings',()=>{
 const data={canonicalKey:key,player:'Ayan',matches:[{...match,batting:bat,bowling:bowl,checks:{formatExplicit:true,targetIdentity:true,battingTotals:true,bowlingTotals:true}}]};
 const rows=adaptSource('ayan-scca',data,source);assert.equal(rows.length,2);assert.equal(rows[0].passed,true);
 data.matches[0].checks.targetIdentity='not checked';
 assert.equal(adaptSource('ayan-scca',data,source)[0].passed,false);
});
test('UCCL retains 30-over format and incomplete batting starts',()=>{
 const rows=adaptSource('uccl',{player:'Player',sourceAccount:'1',competition:'UCCL SUMMER 2026',matches:[{...match,allocatedOvers:30,batting:bat,bowling:bowl,battingTotalsReconciled:true,bowlingTotalsReconciled:true,firstSixSourceBalls:{runs:8,balls:4,complete:false}}]},source);
 assert.equal(rows.length,2);assert.equal(rows[0].allocatedOvers,30);assert.deepEqual(rows[0].firstSix,{runs:8,balls:4,complete:false});
 assert.equal(rows[0].phases,null);
});
test('Vedant preserves failed extracts and DNB without fabricating innings',()=>{
 const rows=adaptSource('vedant-scca',{player:'Player',ccPlayerId:'1',matches:[
 {...match,url:match.sourceUrl,allocatedOvers:[13,13],battingDNB:true,bowling:{actual:bowl,passed:true,phases:null}},
 {...match,id:'m2',url:'https://cricclubs.com/SCCA/results/m2',allocatedOvers:[20,20],batting:{actual:bat,expected:{notOut:false},passed:false}}
 ]},source);
 assert.equal(rows.length,3);assert.equal(rows[0].stats,null);assert.equal(rows[1].allocatedOvers,13);assert.equal(rows[2].passed,false);
 const d=indexHistory(rows,[key]);assert.equal(d.nonAppearances.length,1);assert.equal(d.excluded.length,1);
});
test('shared semifinal uses explicit source identity mapping, never a name-only fallback',()=>{
 const d={...match,browserTransferPassed:true,targets:[{name:'Linked',batting:bat},{name:'Unlinked',batting:bat}]};
 const rows=adaptSource('scca-semifinal',d,source,{identities:{Linked:key}});
 assert.equal(rows.length,2);assert.equal(rows[0].playerKey,key);assert.notEqual(rows[1].playerKey,key);
 assert.equal(indexHistory(rows,[key]).excluded[0].reason,'identity_not_reviewed');
});
test('winter batch retains distinct competitions and partial starts',()=>{
 const rows=adaptSource('winter-followups',{matches:[{...match,playerExtractReconciliationPassed:true,batting:[{...bat,balls:10,name:'Player',canonicalKey:key,notOut:true,firstSix:{runs:2,balls:3}}],bowling:null}]},source,{allocatedOvers:20});
 assert.equal(rows.length,1);assert.equal(rows[0].stats.dismissals,0);assert.equal(rows[0].firstSix.complete,false);
 assert.equal(rows[0].competition,'T20 D1');
});
test('Calgary reduced match has no T20 phases or unsupported start',()=>{
 const rows=adaptSource('calgary',{player:'Player',canonicalKey:key,competition:'Smash',matches:[{...match,allocatedOvers:[16,16],individualTotalsReconciled:true,batting:{runs:70,balls:37},battingFirstSix:{runs:2,balls:6},phaseSummaries:{powerplay:{batting:{runs:70,balls:37}}},firstSixAndPhasesWithheld:true}]},source);
 assert.equal(rows.length,1);assert.equal(rows[0].allocatedOvers,16);assert.equal(rows[0].firstSix,null);assert.equal(rows[0].phases,null);
});
test('coverage includes every in-scope player, distinguishes no data and unreviewed identity',()=>{
 const roster={u19ExcludedAccountIds:['3'],explicitCollectionExceptions:[{ccPlayerId:'4'}],teams:[{name:'Team',players:[['One','1'],['Two','2'],['Youth','3'],['Exception','4']]}]};
 const c=coverage(roster,[key],{records:[{playerKey:key,role:'batting',allocatedOvers:20,league:'NCCA',matchId:'m1',date:'2026-06-01'}],excluded:[],nonAppearances:[]});
 assert.equal(c.length,3);assert.equal(c[0].acceptedRoles,1);assert.equal(c[1].acceptedRoles,0);assert.equal(c[1].identityReviewed,false);assert.equal(c[2].name,'Exception');
});
test('unknown adapter cannot silently drop a source',()=>{
 assert.throws(()=>adaptSource('typo',{},source),/unknown_adapter/);
});
test('Harish source DNB remains null, unknown dismissals remain unknown',()=>{
 const rows=adaptSource('harish',{player:'Player',ccPlayerId:'1',competition:'SBS',matches:[{...match,url:match.sourceUrl,...bat},{...match,url:'https://cricclubs.com/NCCA/results/m2',didNotBat:true}]},source,{allocatedOvers:20,artifactValidated:true});
 assert.equal(rows.length,2);assert.equal(rows[0].stats.dismissals,null);assert.equal(rows[1].didNotBat,true);assert.equal(rows[1].stats,null);
});
test('Shivam followups retain role-specific acceptance and explicit identity',()=>{
 const rows=adaptSource('shivam',{completeInnings:[{...match,scorecardReconciliationPassed:true,dotContinuityFlags:[],batting:[{...bat,canonicalKey:key,name:'Player'}],bowling:[]}],playerExtracts:[{...match,id:'m2',...bat,canonicalKey:key,name:'Player',playerExtractReconciliationPassed:false}]},source,{allocatedOvers:20});
 assert.equal(rows.length,2);assert.equal(rows[0].passed,true);assert.equal(rows[1].passed,false);
});
test('Jan eleven full-innings audit supplies verified player totals',()=>{
 const rows=adaptSource('jan-eleven',{sourceUrl:match.sourceUrl,matchDate:'2025-01-11',competition:'D1',validation:{passed:true},players:[{canonicalKey:key,name:'Player',batting:{runs:112,balls:56,legalBalls:54},firstSix:{runs:2,balls:6}}]},source,{allocatedOvers:20});
 assert.equal(rows.length,1);assert.equal(rows[0].stats.runs,112);assert.equal(rows[0].date,'2025-01-11');assert.equal(rows[0].firstSix.runs,2);
});
test('February innings does not merge names without identity evidence',()=>{
 const rows=adaptSource('feb-twenty-two',{sourceUrl:match.sourceUrl,matchDate:'2025-02-22',seriesLabel:'D1',innings:[{scorecardReconciliationPassed:true,batting:[{...bat,name:'Player',identity:{canonicalKey:key}},{...bat,name:'Same name',identity:null}],bowling:[]}]},source,{allocatedOvers:20});
 const d=indexHistory(rows,[key]);assert.equal(d.records.length,1);assert.equal(d.excluded.length,1);
});
test('SBS normalized innings retain explicit IDs and scheduled length',()=>{
 const rows=adaptSource('sbs-normalized',{sourceUrl:match.sourceUrl,matchDate:'2025-05-24',competition:'SBS',innings:[{scheduledBalls:120,reconciled:true,batters:[{id:key,name:'Player',runs:95,balls:60,dismissed:true}],bowlers:[]}]},source);
 assert.equal(rows.length,1);assert.equal(rows[0].stats.dismissals,1);assert.equal(rows[0].allocatedOvers,20);assert.equal(rows[0].firstSix,null);
});
test('Calgary remainder keeps 40-over batting and DNB separate with reviewed identity',()=>{
 const data={player:'Player',september:{...match,allocatedOvers:[40,40],batting:{runs:36,balls:21,dismissed:true},firstSixRuns:4,scorelessBalls:6,checks:{individualBatting:true,deliveryTransfer:true,targetBallLabels:true}},dnbAppearances:[{...match,id:'dnb',allocatedOvers:[10,10],batting:null,bowling:null}],checks:{allDnbBowlingTransfers:true}};
 const rows=adaptSource('calgary-remainder',data,source,{playerKey:key});
 const result=indexHistory(rows,[key]);
 assert.equal(result.records.length,1);assert.equal(result.nonAppearances.length,1);
 assert.equal(result.records[0].allocatedOvers,40);assert.equal(result.records[0].stats.runs,36);
 assert.deepEqual(result.records[0].firstSix,{runs:4,balls:6,complete:true});
 assert.equal(result.records[0].phases,null);assert.equal(result.nonAppearances[0].stats,null);
 assert.equal(result.nonAppearances[0].allocatedOvers,10);
 assert.equal(indexHistory(adaptSource('calgary-remainder',data,source),[key]).records.length,0);
 data.september.checks.individualBatting=false;
 assert.equal(indexHistory(adaptSource('calgary-remainder',data,source,{playerKey:key}),[key]).excluded.length,1);
});
test('Pittsburgh retains T25 allocation and converts cricket overs to legal balls',()=>{
 const data={...match,id:undefined,canonicalKey:key,allocatedOvers:[25,25],batting:{runs:33,balls:11,firstSixRuns:19},bowling:{runs:41,overs:'5',wickets:1},checks:{transfer:true,individualBatting:true,individualBowling:true,bowlingOverSequences:true}};
 let rows=adaptSource('pcl-t25',data,source);
 assert.equal(rows.length,2);assert.equal(rows[0].allocatedOvers,25);
 assert.deepEqual(rows[0].firstSix,{runs:19,balls:6,complete:true});
 assert.equal(rows[1].stats.balls,30);assert.equal(rows[1].stats.legalBalls,30);
 assert.equal(rows[1].phases,null);
 data.bowling.overs='4.3';rows=adaptSource('pcl-t25',data,source);
 assert.equal(rows[1].stats.balls,27);
 data.bowling.overs='4.6';assert.throws(()=>adaptSource('pcl-t25',data,source),/invalid_cricket_overs/);
 data.bowling.overs='5';data.checks.individualBowling=false;
 assert.equal(indexHistory(adaptSource('pcl-t25',data,source),[key]).excluded.length,1);
});
test('winter audit admits individual batting but withholds starts, dismissal outcomes and failed bowling',()=>{
 const data={canonicalKey:key,player:'Player',competition:'2025 Winter T20 WB DIV 2',matches:[{...match,competition:undefined,batting:{runs:23,ballsFaced:14,legalBallsFaced:14,individualTotalsAgree:true,retiredHurt:true,firstSix:{runs:20,balls:6}},bowling:{sourceScorecard:{runs:28,legalBalls:24,wickets:4},numericAgreement:true,strictParsingPass:false}}]};
 const rows=adaptSource('winter-batting-audit',data,source,{allocatedOvers:20});
 const result=indexHistory(rows,[key]);
 assert.equal(result.records.length,1);assert.equal(result.excluded.length,1);
 assert.equal(result.records[0].stats.dismissals,null);
 assert.equal(result.records[0].firstSix,null);assert.equal(result.records[0].phases,null);
 assert.equal(result.records[0].competition,'2025 Winter T20 WB DIV 2');
 assert.equal(result.records[0].fullContextValidated,false);assert.equal(result.records[0].trainingReady,false);
 data.matches[0].batting.individualTotalsAgree=false;
 assert.equal(indexHistory(adaptSource('winter-batting-audit',data,source,{allocatedOvers:20}),[key]).records.length,0);
});
