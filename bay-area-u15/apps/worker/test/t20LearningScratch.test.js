"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {assertScratchBudget,cleanupCompletedScratch}=require('../src/learning/scratch');
test('scratch budget blocks growth; only completed owned attempt can be removed',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'t20-scratch-test-')),folder=path.join(root,'12-3');await fs.mkdir(folder);await fs.writeFile(path.join(folder,'source.json'),'12345');
 await assert.rejects(assertScratchBudget(root,4),/scratch_budget/);
 const job={id:'12',fencing_token:'3'},client={query:async()=>({rows:[{status:'running'}]})};
 assert.equal(await cleanupCompletedScratch({client,job,root}),false);await fs.access(folder);
 client.query=async()=>({rows:[{status:'complete'}]});assert.equal(await cleanupCompletedScratch({client,job,root}),true);await assert.rejects(fs.access(folder));
 await assert.rejects(cleanupCompletedScratch({client,job:{...job,id:'../'},root}),/scratch_identity/);
 await fs.rmdir(root);
});
