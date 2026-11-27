'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {indexHistory,historyView}=require('./cross-league-role-index.cjs');
const row=(overrides={})=>({playerKey:'cricclubs:account:1',name:'Player',league:'NCCA',matchId:'m1',date:'2026-06-01',competition:'Premier A',allocatedOvers:45,role:'batting',passed:true,didNotBat:false,stats:{runs:12,balls:10,dismissals:1,scorelessBalls:4},firstSix:{runs:3,balls:6,complete:true},phases:null,provenance:[{file:'source.json',sha256:'a'.repeat(64),pointer:'/records/0'}],...overrides});
test('same source role repeated twice contributes only once',()=>{
 const d=indexHistory([row(),row()],['cricclubs:account:1']);assert.equal(d.records.length,1);assert.equal(d.duplicateCount,1);
 assert.equal(historyView(d.records,'2026-06-02')[0].runs,12);
});
test('conflicting copies cannot silently replace a player appearance',()=>{
 assert.throws(()=>indexHistory([row(),row({stats:{runs:13,balls:10}})],['cricclubs:account:1']),/conflicting_role/);
});
test('same-day and future rows never enter earlier-date history',()=>{
 assert.deepEqual(historyView([row()], '2026-06-01'),[]);
 assert.deepEqual(historyView([row()], '2026-05-31'),[]);
});
test('different formats and divisions remain separate groups',()=>{
 const r=[row(),row({matchId:'m2',allocatedOvers:20,competition:'T20 D1'}),row({matchId:'m3',allocatedOvers:20,competition:'T20 D2'})];
 const v=historyView(indexHistory(r,['cricclubs:account:1']).records,'2026-07-01');assert.equal(v.length,3);assert.deepEqual(v.map(x=>x.runs),[12,12,12]);
});
test('failed quality and unreviewed identities remain excluded',()=>{
 const d=indexHistory([row({passed:false}),row({matchId:'m2',playerKey:'cricclubs:account:2'})],['cricclubs:account:1']);
 assert.equal(d.records.length,0);assert.deepEqual(d.excluded.map(x=>x.reason),['role_validation_failed','identity_not_reviewed']);
});
test('DNB is not a zero-score innings and incomplete starts are not complete windows',()=>{
 const d=indexHistory([row({didNotBat:true,stats:null,firstSix:null}),row({matchId:'m2',stats:{runs:0,balls:2},firstSix:{runs:0,balls:2,complete:false}})],['cricclubs:account:1']);
 const v=historyView(d.records,'2026-07-01')[0];assert.equal(v.appearances,1);assert.equal(v.completeStarts,0);assert.equal(v.partialStarts,1);assert.equal(d.nonAppearances.length,1);
});
test('zero denominators remain null and unsupported phases fail closed',()=>{
 const d=indexHistory([row({stats:{runs:0,balls:0}})],['cricclubs:account:1']);assert.equal(historyView(d.records,'2026-07-01')[0].scoringRate,null);
 assert.throws(()=>indexHistory([row({phases:{powerplay:{runs:3,balls:2}}})],['cricclubs:account:1']),/phase_format_mismatch/);
});
test('negative values, impossible dates and incomplete provenance are rejected',()=>{
 assert.throws(()=>indexHistory([row({stats:{runs:-1,balls:10}})],['cricclubs:account:1']),/invalid_stat/);
 assert.throws(()=>indexHistory([row({date:'2026-02-30'})],['cricclubs:account:1']),/invalid_date/);
 assert.throws(()=>indexHistory([row({provenance:[]})],['cricclubs:account:1']),/provenance_required/);
});
test('unknown wickets stay unknown instead of becoming zero',()=>{
 const v=historyView(indexHistory([row({role:'bowling',stats:{runs:20,balls:24,wickets:null}})],['cricclubs:account:1']).records,'2026-07-01')[0];
 assert.equal(v.wickets,null);assert.equal(v.scoringRate,5);
});
test('history endpoints do not depend on input ordering',()=>{
 const v=historyView([row({date:'2026-06-03'}),row({date:'2026-06-01'})],'2026-07-01')[0];
 assert.equal(v.earliest,'2026-06-01');assert.equal(v.latest,'2026-06-03');
});
test('phase subtotals must reproduce the role, with no negative or invented phase',()=>{
 const r=row({allocatedOvers:20,stats:{runs:12,balls:10},phases:{powerplay:{runs:12,balls:9},middle:{runs:0,balls:0},death:{runs:0,balls:0}}});
 assert.throws(()=>indexHistory([r],['cricclubs:account:1']),/phase_total/);
 r.phases.powerplay={runs:12,balls:10};r.phases.middle.runs=-1;
 assert.throws(()=>indexHistory([r],['cricclubs:account:1']),/invalid_phase/);
});
