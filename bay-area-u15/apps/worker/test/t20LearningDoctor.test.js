"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {learningDoctor}=require('../../../scripts/t20LearningDoctor');
const pythonPath=path.resolve(__dirname,'../../../ml/.venv/bin/python'),now=Date.now();
function database({schema=true,age=null,invalid=false,failed=0}={}){return {query:async sql=>{
 assert.ok(!/insert|update|delete/i.test(sql));
 if(sql.includes('doctor:schema'))return {rows:[{ready:schema}]};
 if(sql.includes('doctor:state'))return {rows:[{heartbeat:age===null?null:new Date(now-age*1000),queue_depth:0,failed_jobs:failed}]};
 if(sql.includes('doctor:models'))return {rows:invalid?[{target:'over_runs',run_key:'x',invalidated:true}]:[]};throw Error('unexpected_query');
 }};}
test('CLI without persistent consumer is inactive, missing Python/schema blocked',async()=>{
 const r=await learningDoctor({client:database(),pythonPath,now});assert.equal(r.status,'inactive');assert.equal(r.workerHeartbeatAgeSeconds,null);assert.equal(r.pythonReady,true);
 assert.equal((await learningDoctor({client:database({schema:false}),pythonPath,now})).status,'blocked');
 assert.equal((await learningDoctor({client:database(),pythonPath:'/missing/python',now})).status,'blocked');
});
test('stale worker or invalidated target is degraded, recent persistent heartbeat healthy',async()=>{
 for(const state of [{age:121},{age:10,invalid:true},{age:10,failed:1}])assert.equal((await learningDoctor({client:database(state),pythonPath,now})).status,'degraded');
 assert.equal((await learningDoctor({client:database({age:10}),pythonPath,now})).status,'healthy');
});
test('one-shot never advertises continuity; persistent idle consumer does and shuts down',async()=>{
 const db=await require('./helpers/learningTestDb').createTestDatabase();
 try{
 await db.migrate('20260921010000_t20_learning_ledger.sql');await db.migrate('20260921012000_t20_learning_control.sql');
 const {runLearningWorker}=require('../src/learning/runner');
 assert.equal((await runLearningWorker({client:db.client,enabled:true,once:true,log:()=>{}})).status,'idle');
 assert.equal((await learningDoctor({client:db.client,pythonPath})).status,'inactive');
 const stop=new AbortController();let active;
 await runLearningWorker({client:db.client,enabled:true,signal:stop.signal,pollMs:10,log:()=>{if(!active){active=learningDoctor({client:db.client,pythonPath});active.finally(()=>stop.abort());}}});
 assert.equal((await active).status,'healthy');
 assert.equal((await learningDoctor({client:db.client,pythonPath})).status,'inactive');
 }finally{await db.close();}
});
