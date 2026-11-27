"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {runTrainer}=require('../src/learning/trainerProcess');
test('trainer refuses relative paths and never falls back to global Python',async()=>{
 await assert.rejects(runTrainer({datasetPath:'data.json',policyPath:'/private/tmp/p.json',outDir:'/private/tmp/out'}),/absolute/);
});
test('trainer validates dataset hash before launching child',async()=>{
 const fs=require('node:fs/promises'),dir=await fs.mkdtemp('/private/tmp/t20-trainer-test-');
 await fs.writeFile(path.join(dir,'data.json'),JSON.stringify({datasetHash:'bad',manifest:{},rows:[]}));
 await fs.writeFile(path.join(dir,'policy.json'),'{}');
 await assert.rejects(runTrainer({datasetPath:path.join(dir,'data.json'),policyPath:path.join(dir,'policy.json'),outDir:path.join(dir,'out'),pythonPath:'/does/not/exist'}),/dataset_hash/);
});
