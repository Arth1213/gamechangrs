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
test('failed validation and inventory-only changes still invoke source invalidation',async()=>{
 const calls=[],options={series:{slug:'milc'},operations:{enqueueLearning:async args=>{calls.push(args);return {queued:false};}}};
 await enqueueAfterValidation(options,{validation:{publishReady:false},pipeline:{processedMatchCount:2},candidates:[{matchId:1}]},()=>{});
 await enqueueAfterValidation(options,{inventoryWrite:{updatedMatchCount:1},pipeline:null,candidates:[]},()=>{});
 assert.equal(calls.length,2);assert.ok(calls.every(c=>c.validation.publishReady===false));
 assert.deepEqual(calls[1].matchIds,[]);
});
test('source invalidation inventory includes withdrawn parse/computation status',async()=>{
 const {readSources}=require('../src/learning/runtimeAdapters');let discovery;
 const client={query:async(sql,params)=>{
  if(sql.includes('select m.id')){discovery={sql,params};return {rows:[{id:1}]};}
  if(sql.includes('grizzlies-match-analysis:load'))return {rows:[{match_id:1,series_id:7,parse_status:'failed',analytics_status:'stale'}]};
  throw Error('unexpected_query');
 }};
 const result=await readSources(client,['milc'],[],{includeUnverified:true});
 assert.equal(discovery.params[2],true);assert.match(discovery.sql,/left join public.match_refresh_state/);
 assert.equal(result.matches[0].parse_status,'failed');
});
test('source fingerprint is stable across array order but changes with identity metadata',()=>{
 const {sourceRow,sourceRevision}=require('../src/learning/runtimeAdapters');
 const row={match_id:1,players_json:[{id:2},{id:1}],ball_events_json:[{strikerPlayerId:1,bowlerPlayerId:2,eventIndex:1}]};
 const a=sourceRow(row),b=sourceRow({...row,players_json:[...row.players_json].reverse()});
 assert.deepEqual(a,b);
 assert.notEqual(sourceRevision(a,{1:{sourceId:'one'},2:{sourceId:'two'}}),sourceRevision(a,{1:{sourceId:'corrected'},2:{sourceId:'two'}}));
});
