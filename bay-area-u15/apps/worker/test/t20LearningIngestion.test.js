"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const {enqueueAfterValidation}=require('../src/ops/localRefresh');
test('missing validation and inventory-only never invoke learning',async()=>{
 let calls=0;const options={series:{slug:'milc'},operations:{enqueueLearning:async()=>{calls++;}}};
 for(const summary of [{validation:null},{validation:{publishReady:false}},{validation:{publishReady:true},pipeline:{processedMatchCount:0}}])await enqueueAfterValidation(options,summary,()=>{});
 assert.equal(calls,0);
});
test('validated successful ingestion survives learning enqueue failure',async()=>{
 const summary={status:'completed',validation:{publishReady:true},pipeline:{processedMatchCount:2},candidates:[{matchId:1}]};
 await enqueueAfterValidation({series:{slug:'milc'},operations:{enqueueLearning:async()=>{throw Error('unavailable');}}},summary,()=>{});
 assert.equal(summary.status,'completed');assert.equal(summary.learning.reason,'enqueue_failed');assert.equal(summary.learning.retryRequired,true);
});
test('source fingerprint is stable across array order but changes with identity metadata',()=>{
 const {sourceRow,sourceRevision}=require('../src/learning/runtimeAdapters');
 const row={match_id:1,players_json:[{id:2},{id:1}],ball_events_json:[{strikerPlayerId:1,bowlerPlayerId:2,eventIndex:1}]};
 const a=sourceRow(row),b=sourceRow({...row,players_json:[...row.players_json].reverse()});
 assert.deepEqual(a,b);
 assert.notEqual(sourceRevision(a,{1:{sourceId:'one'},2:{sourceId:'two'}}),sourceRevision(a,{1:{sourceId:'corrected'},2:{sourceId:'two'}}));
});
