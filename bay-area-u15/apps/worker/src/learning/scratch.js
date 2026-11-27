"use strict";
const fs=require('node:fs/promises'),path=require('node:path');
const SCRATCH_ROOT=path.resolve(__dirname,'../../../../storage/learning/jobs');
const MAX_BYTES=512*1024*1024;
function attemptPath(root,job){
 if(!/^\d+$/.test(String(job.id))||!/^\d+$/.test(String(job.fencing_token)))throw new Error('scratch_identity');
 return path.join(root,`${job.id}-${job.fencing_token}`);
}
async function bytesAt(folder){
 let info;try{info=await fs.lstat(folder);}catch(e){if(e.code==='ENOENT')return 0;throw e;}
 if(info.isSymbolicLink())throw new Error('scratch_symlink');
 if(!info.isDirectory())return info.size;
 let total=0;for(const name of await fs.readdir(folder))total+=await bytesAt(path.join(folder,name));return total;
}
async function assertScratchBudget(root=SCRATCH_ROOT,maxBytes=MAX_BYTES,reserveBytes=0){
 if(!Number.isFinite(reserveBytes)||reserveBytes<0)throw new Error('scratch_budget');
 const used=await bytesAt(root);
 if(used+reserveBytes>maxBytes)throw new Error('scratch_budget');
 return used;
}
async function cleanupCompletedScratch({client,job,root=SCRATCH_ROOT}){
 const folder=attemptPath(root,job);
 const result=await client.query('select status from public.t20_learning_job where id=$1 and fencing_token=$2',[job.id,job.fencing_token]);
 if(result.rows[0]?.status!=='complete')return false;
 // Validate the exact attempt tree before removing it; never traverse a symlink.
 await bytesAt(folder);await fs.rm(folder,{recursive:true,force:true});return true;
}
module.exports={SCRATCH_ROOT,MAX_BYTES,attemptPath,assertScratchBudget,cleanupCompletedScratch};
