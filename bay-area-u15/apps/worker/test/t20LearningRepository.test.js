"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createTestDatabase}=require("./helpers/learningTestDb");
const {createLearningRepository}=require("../src/learning/repository");
const {persistCandidate,reviewGrizzliesMatchAnalysis}=require("../src/ops/grizzliesMatchAnalysis");
let db,repo,legacy,decision;
test.before(async()=>{
 db=await createTestDatabase();
 legacy=(await db.client.query("select id,status,evidence_json,analysis_json,source_data_checksum,analysis_model_version from public.grizzlies_match_analysis_report order by id")).rows;
 await db.migrate("20260921010000_t20_learning_ledger.sql");await db.migrate("20260921011000_grizzlies_report_revisions.sql");repo=createLearningRepository(db.client);
 await repo.putSnapshot({hash:"a".repeat(64),manifest:{test:true}});
 await repo.putRun({runKey:"run1",snapshotHash:"a".repeat(64),payload:{policyHash:"p",artifactHash:"h"}});
 decision=await repo.appendDecision({decisionKey:"d1",reportId:1,snapshotHash:"a".repeat(64),runKey:"run1",payload:{mode:"prospective"}});
});
test.after(async()=>{if(db)await db.close();});
test("migration preserves legacy report content and IDs",async()=>{
 assert.deepEqual((await db.client.query("select id,status,evidence_json,analysis_json,source_data_checksum,analysis_model_version from public.grizzlies_match_analysis_report order by id")).rows,legacy);
 assert.equal((await db.client.query("select count(*)::int n from public.grizzlies_match_analysis_report where report_revision_key is not null")).rows[0].n,2);
});
test("same source replay deduplicates and correction appends",async()=>{
 const args={decisionId:decision.id,sourceRevision:"r1",status:"observed",payload:{runs:6}};
 const a=await repo.appendOutcome(args),replay=await repo.appendOutcome(args),b=await repo.appendOutcome({...args,sourceRevision:"r2",payload:{runs:7}});
 assert.equal(a.id,replay.id);assert.notEqual(a.id,b.id);assert.equal((await repo.getCurrentOutcome(decision.id)).id,b.id);
 await assert.rejects(repo.appendOutcome({...args,payload:{runs:8}}),/immutable/);
});
test("every learning ledger is immutable and browser roles have no privileges",async()=>{
 const tables=["t20_learning_snapshot","t20_model_run","t20_decision","t20_outcome","t20_feedback","t20_model_run_event"];
 await repo.appendFeedback({idempotencyKey:"f1",decisionId:decision.id,author:"external-auth-user",category:"commentary",correctionRef:null,payload:{note:"test"}});
 await repo.appendRunEvent({eventKey:"e1",runKey:"run1",kind:"evaluated",payload:{status:"shadow"}});
 for(const table of tables){
  const col=table==="t20_learning_snapshot"?"manifest":"payload";
  await assert.rejects(db.client.query(`update public.${table} set ${col}='{}'`),/immutable/);
  await assert.rejects(db.client.query(`delete from public.${table}`),/immutable/);
  for(const role of ["anon","authenticated"]){const q=await db.client.query("select has_table_privilege($1,$2,'select') r, has_table_privilege($1,$2,'insert') w",[role,`public.${table}`]);assert.deepEqual(q.rows[0],{r:false,w:false});}
 }
});
test("concurrent identical inserts return one immutable row; conflicting content fails",async()=>{
 const second=await db.connect();try{
 const args={decisionId:decision.id,sourceRevision:"race",status:"observed",payload:{runs:9}};
 const [a,b]=await Promise.all([repo.appendOutcome(args),createLearningRepository(second).appendOutcome(args)]);assert.equal(a.id,b.id);
 await assert.rejects(createLearningRepository(second).appendOutcome({...args,status:"not_used"}),/immutable/);
 }finally{await second.end();}
});
test("candidate revisions do not overwrite published output; review/publish/rollback are revision-specific",async()=>{
 const c={seriesId:7,matchId:2376,analysisModelVersion:"v4",checksum:"new-checksum",evidence:{fact:2},analysis:{summary:"candidate"}};
 const a=await persistCandidate(db.client,c),replay=await persistCandidate(db.client,c);assert.equal(a.id,replay.id);
 const b=await persistCandidate(db.client,{...c,checksum:"corrected",evidence:{fact:3}});assert.notEqual(a.id,b.id);
 const selected=async()=>Number((await db.client.query("select id from public.grizzlies_match_analysis_report where status in ('reviewed','published') order by (status='published') desc,published_at desc nulls last,reviewed_at desc nulls last,id desc limit 1")).rows[0].id);
 assert.equal(await selected(),1);
 await assert.rejects(db.client.query("update public.grizzlies_match_analysis_report set analysis_json='{}' where id=1"),/immutable/);
 await assert.rejects(reviewGrizzliesMatchAnalysis({client:db.client,matchId:2376,analysisModelVersion:"v4",reviewerUserId:"operator",action:"review"}),/reportId/);
 await reviewGrizzliesMatchAnalysis({client:db.client,reportId:a.id,reviewerUserId:"operator",action:"review"});assert.equal(await selected(),1);
 await reviewGrizzliesMatchAnalysis({client:db.client,reportId:a.id,reviewerUserId:"operator",action:"publish"});assert.equal(await selected(),Number(a.id));
 assert.equal((await db.client.query("select status from public.grizzlies_match_analysis_report where id=1")).rows[0].status,"superseded");
 await reviewGrizzliesMatchAnalysis({client:db.client,reportId:1,reviewerUserId:"operator",action:"rollback"});assert.equal(await selected(),1);
 assert.equal((await db.client.query("select analysis_json from public.grizzlies_match_analysis_report where id=1")).rows[0].analysis_json.summary,"legacy");
});
