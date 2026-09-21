"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {verifyT20Learning}=require('../../../scripts/verifyT20Learning');
test('real historical two-cycle fitting, duplicate suppression, correction and unsafe rejection',async()=>{
 if(!process.env.T20_TEST_SNAPSHOT)throw new Error('T20_TEST_SNAPSHOT required for real acceptance, never silently skipped');
 const outDir=await fs.mkdtemp(path.join(os.tmpdir(),'t20-real-acceptance-'));
 const r=await verifyT20Learning({snapshotPath:process.env.T20_TEST_SNAPSHOT,sourceMetadataPath:process.env.T20_TEST_METADATA,localDatabaseUrl:process.env.LEARNING_TEST_DATABASE_URL,outDir,pythonPath:path.resolve(__dirname,'../../../ml/.venv/bin/python')});
 assert.notEqual(r.cycle1.datasetHash,r.cycle2.datasetHash);assert.equal(r.cycle1.fitted,true);assert.equal(r.cycle2.fitted,true);
 assert.equal(r.duplicateReplay.additionalTrainingRuns,0);assert.equal(r.correction.oldDecisionHash,r.correction.retainedDecisionHash);
 assert.equal(r.correction.receiptInvalidated,true);assert.equal(r.failedCandidate.registryChanged,false);assert.ok(r.maxParityError<1e-8);
 assert.equal(r.cycle2.untouched,false);assert.equal(r.cycle2.fittedTargets.length,5);
 console.log(JSON.stringify({receipt:path.join(outDir,'receipt.json'),elapsedSeconds:r.elapsedSeconds,targets:r.cycle2.fittedTargets.length}));
});
