"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs/promises"),path=require("node:path"),os=require("node:os"),{createHash}=require("node:crypto");
const {buildDataset,contentHash,exportDataset}=require("../src/learning/dataset");
const {assignDateSplits}=require("../src/learning/splitPolicy");
const {match,rawMatch,sourceOptions}=require("./helpers/t20LearningFixtures");
test("ordering and export clock cannot change dataset hash",()=>{
 assert.equal(contentHash({b:2,a:1}),contentHash({a:1,b:2}));
 const matches=[match(),match({matchId:"2",date:"2026-09-19"})];
 const args={identityVersion:"test-v1",featureVersion:"t20-features-v1",cutoff:"2026-09-20"};
 assert.equal(buildDataset({...args,matches}).datasetHash,buildDataset({...args,matches:[...matches].reverse()}).datasetHash);
 const first=buildDataset({...args,matches});matches[0].sourceRevision="corrected";
 assert.notEqual(buildDataset({...args,matches}).datasetHash,first.datasetHash);
 assert.equal(first.manifest.targets.over_wicket,"At least one credited bowler wicket in the next complete six-legal-ball over");
 assert.equal(first.manifest.coverage.acceptedInnings,2);
});
test("whole dates and matches occupy exactly one chronological partition",()=>{
 const rows=Array.from({length:20},(_,i)=>({date:`2025-09-${String(i+1).padStart(2,"0")}`,matchId:String(i)}));
 const s=assignDateSplits([...rows,{...rows[18],matchId:"extra"}]);
 assert.equal(new Set([...s.trainDates,...s.validationDates,...s.testDates]).size,20);
 assert.ok(s.trainDates.at(-1)<s.validationDates[0]);assert.ok(s.validationDates.at(-1)<s.testDates[0]);
 assert.equal(s.trainDates.length,14);assert.equal(s.validationDates.length,3);assert.equal(s.testDates.length,3);
 assert.equal(assignDateSplits(rows.slice(0,1)).status,"insufficient_dates");
 assert.throws(()=>assignDateSplits([...rows,{matchId:"0",date:"2025-09-30"}]),/match_date_conflict/);
});
test("frozen split rejects overlap and never silently re-splits new dates",()=>{
 const a=buildDataset({matches:[match()],identityVersion:"v1",featureVersion:"v1",cutoff:"2026-09-20"});
 assert.throws(()=>buildDataset({matches:[match()],identityVersion:"v1",featureVersion:"v1",cutoff:"2026-09-20",split:{trainDates:["2026-09-18"],validationDates:["2026-09-18"],testDates:[]}}),/invalid_split/);
 assert.equal(a.manifest.split.status,"insufficient_dates");
});
test("offline export requires hash-bound metadata, writes privately, and is idempotent",async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"learning-export-test-"));
 const snapshotPath=path.join(dir,"source.json"),sourceMetadataPath=path.join(dir,"metadata.json"),outDir=path.join(dir,"out");
 const bytes=JSON.stringify([rawMatch()]),opts=sourceOptions();await fs.writeFile(snapshotPath,bytes);
 await assert.rejects(exportDataset({snapshotPath,outDir,cutoff:"2026-09-20"}),/metadata_required/);
 const metadata={snapshotHash:createHash("sha256").update(bytes).digest("hex"),fetchedAt:opts.availableAt,playerSources:opts.playerSources,seriesKeys:opts.seriesKeys};
 await fs.writeFile(sourceMetadataPath,JSON.stringify(metadata));
 const a=await exportDataset({snapshotPath,sourceMetadataPath,outDir,cutoff:"2026-09-20"});const b=await exportDataset({snapshotPath,sourceMetadataPath,outDir,cutoff:"2026-09-20"});
 assert.equal(a.datasetHash,b.datasetHash);assert.equal(a.counts.matches,1);assert.equal(a.counts.over,20);assert.equal((await fs.stat(a.datasetPath)).mode&0o777,0o600);
 const data=JSON.parse(await fs.readFile(a.datasetPath));assert.equal(data.manifest.coverage.rawCandidateEvents,120);assert.ok(data.manifest.policyHash);assert.equal(data.manifest.coverage.rawCandidateMatches,1);
 await fs.writeFile(snapshotPath,JSON.stringify([{...rawMatch(),match_id:2}]));await assert.rejects(exportDataset({snapshotPath,sourceMetadataPath,outDir,cutoff:"2026-09-20"}),/metadata_snapshot_mismatch/);
});
