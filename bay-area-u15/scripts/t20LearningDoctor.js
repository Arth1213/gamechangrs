"use strict";
const path=require('node:path');
const {pythonProcess,ML_DIR}=require('../apps/worker/src/learning/trainerProcess');
async function learningDoctor({client,pythonPath=process.env.T20_LEARNING_PYTHON||process.env.T20_PYTHON_PATH||path.join(ML_DIR,'.venv/bin/python'),now=Date.now()}={}){
 if(!client)return require('../apps/worker/src/lib/db').withClient(c=>learningDoctor({client:c,pythonPath,now}));
 let pythonReady=false,schemaReady=false,state={},models=[];
 try{if(path.isAbsolute(pythonPath)){await pythonProcess(pythonPath,['-c',"import sys; from importlib.metadata import version; assert sys.version_info[:2]==(3,12); assert all(version(k)==v for k,v in {'scikit-learn':'1.7.2','numpy':'2.2.6','scipy':'1.15.3','joblib':'1.5.2','threadpoolctl':'3.6.0'}.items())"],{timeoutMs:10000});pythonReady=true;}}catch{}
 try{
  schemaReady=(await client.query(`/* doctor:schema */ select bool_and(to_regclass('public.'||name) is not null) ready from unnest(array['t20_learning_snapshot','t20_model_run','t20_model_run_event','t20_decision','t20_outcome','t20_feedback','t20_learning_family','t20_learning_source','t20_learning_job','t20_evaluation_reservation','t20_evaluation_receipt','t20_model_registry','t20_model_selection_event']) name`)).rows[0].ready;
  if(schemaReady){
   state=(await client.query(`/* doctor:state */ select (select consumer_heartbeat_at from public.t20_learning_family where family='t20-v1' and consumer_id is not null) heartbeat,
    count(*) filter(where status in ('pending','retry','running'))::int queue_depth,count(*) filter(where status='failed')::int failed_jobs from public.t20_learning_job`)).rows[0];
   models=(await client.query(`/* doctor:models */ select g.target,g.run_key,exists(select 1 from public.t20_model_run_event e where e.run_key=g.run_key and e.kind='invalidated') invalidated from public.t20_model_registry g where family='t20-v1'`)).rows;
  }
 }catch{schemaReady=false;}
 const age=state.heartbeat?Math.max(0,(now-Date.parse(state.heartbeat))/1000):null;
 const invalidatedTargets=models.filter(m=>m.invalidated).map(m=>m.target),failedJobs=Number(state.failed_jobs)||0;
 return {schemaReady,pythonReady,workerHeartbeatAgeSeconds:age,queueDepth:Number(state.queue_depth)||0,failedJobs,activeTargets:models.filter(m=>!m.invalidated).map(m=>m.target),invalidatedTargets,
  status:!schemaReady||!pythonReady?'blocked':age===null?'inactive':!Number.isFinite(age)||age>120||invalidatedTargets.length||failedJobs?'degraded':'healthy'};
}
module.exports={learningDoctor};
if(require.main===module)learningDoctor().then(r=>{console.log(JSON.stringify(r));process.exitCode=r.status==='blocked'?1:0;}).catch(()=>{console.error('Learning doctor could not reach analytics database.');process.exitCode=1;}).finally(()=>require('../apps/worker/src/lib/db').closePool());
