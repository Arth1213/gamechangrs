"use strict";
const {spawn}=require('node:child_process'),fs=require('node:fs/promises'),path=require('node:path');
const {contentHash}=require('./contracts');
const {validateRunArtifact,predictTarget}=require('./inference');
const ML_DIR=path.resolve(__dirname,'../../../../ml');
async function pythonProcess(pythonPath,args,{timeoutMs=900000,signal}={}){
 return new Promise((resolve,reject)=>{
  const child=spawn(pythonPath,args,{cwd:ML_DIR,env:{PATH:path.dirname(pythonPath),LANG:'en_US.UTF-8',OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1',MKL_NUM_THREADS:'1',VECLIB_MAXIMUM_THREADS:'1',PYTHONHASHSEED:'0'},stdio:['ignore','pipe','pipe']});
  let size=0,stderr='',failure=null;
  const stop=()=>{failure=new Error('trainer_timeout');child.kill('SIGKILL');};
  const timer=setTimeout(stop,timeoutMs);signal?.addEventListener('abort',stop,{once:true});if(signal?.aborted)stop();
  const consume=data=>{size+=data.length;if(size>65536){failure=new Error('trainer_output_limit');child.kill('SIGKILL');}};
  child.stdout.on('data',consume);child.stderr.on('data',data=>{stderr=(stderr+data).slice(-4000);consume(data);});
  const cleanup=()=>{clearTimeout(timer);signal?.removeEventListener('abort',stop);};
  child.on('error',error=>{cleanup();reject(error);});
  child.on('close',code=>{cleanup();if(failure)reject(failure);else if(code!==0)reject(new Error(`trainer_failed_${code}: ${stderr}`));else resolve(code);});
 });
}
async function runTrainer({datasetPath,policyPath,outDir,pythonPath=path.join(ML_DIR,'.venv/bin/python'),timeoutMs=900000,signal}){
 if(![datasetPath,policyPath,outDir,pythonPath].every(p=>typeof p==='string'&&path.isAbsolute(p)))throw new Error('absolute_trainer_paths_required');
 if(!Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>900000)throw new Error('invalid_trainer_timeout');
 const dataset=JSON.parse(await fs.readFile(datasetPath)),policy=JSON.parse(await fs.readFile(policyPath));
 if(dataset.datasetHash!==contentHash({manifest:dataset.manifest,rows:dataset.rows}))throw new Error('dataset_hash_mismatch');
 if(dataset.manifest.policyHash!==contentHash(policy))throw new Error('policy_hash_mismatch');
 await fs.mkdir(outDir,{recursive:true,mode:0o700});
 const exitCode=await pythonProcess(pythonPath,['-m','t20_learning.train','--dataset',datasetPath,'--policy',policyPath,'--output',outDir],{timeoutMs,signal});
 const artifactPath=path.join(outDir,'artifact.json'),metricsPath=path.join(outDir,'metrics.json');
 const artifact=JSON.parse(await fs.readFile(artifactPath));
 if(artifact.datasetHash!==dataset.datasetHash||artifact.policyHash!==dataset.manifest.policyHash)throw new Error('trainer_provenance_mismatch');
 const artifactHash=contentHash(artifact);
 validateRunArtifact(artifact,artifactHash,{identityVersion:dataset.manifest.identityVersion});
 const parity=JSON.parse(await fs.readFile(path.join(outDir,'parity.json')));
 for(const [target,a] of Object.entries(artifact.targets)){
  if(!Array.isArray(parity[target])||parity[target].length<2)throw new Error('missing_trainer_parity');
  for(const row of parity[target])if(!Number.isFinite(row.expected)||Math.abs(predictTarget(a,row.features).value-row.expected)>1e-8)throw new Error('trainer_parity_failed');
 }
 await fs.writeFile(path.join(outDir,'artifact-hash.json'),JSON.stringify({artifactHash}),{mode:0o600,flag:'wx'});
 return {artifactPath,metricsPath,artifactHash,parityPassed:true,exitCode};
}
module.exports={runTrainer,pythonProcess,ML_DIR};
