"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {createTestDatabase}=require('./helpers/learningTestDb');
const run=promisify(execFile);
test('legacy coach publisher supplies immutable revision and atomically supersedes after migration',async()=>{
 const db=await createTestDatabase();
 try{
  await db.client.query("insert into public.series values(16); insert into public.match values(2375)");
  await db.client.query(`insert into public.grizzlies_match_analysis_report(id,series_id,match_id,status,source_data_checksum,analysis_model_version,analysis_json)
   values(6,16,2375,'published','db95f4eb34c11b9b93f8f6d0cea313f4fc3222718d5120d5832dbafd6cef3175','t20-context-v3','{"matchSummary":"Reviewed original"}')`);
  await db.migrate('20260921010000_t20_learning_ledger.sql');
  await db.migrate('20260921011000_grizzlies_report_revisions.sql');
  const original=(await db.client.query('select analysis_json,report_revision_key from public.grizzlies_match_analysis_report where id=6')).rows[0];
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'coach-publisher-test-'));
  const plan={schemaVersion:1,version:'coach-plan-20260926-v1',updatedThrough:'2026-09-26',opponent:'Silicon Valley Strikers',headline:'Synthetic local release',boundaryMatch:'Test match',boundarySourceId:'test',
   phases:['1-6','7-15','16-20'].map((overs,i)=>({name:['Powerplay','Middle','Death'][i],overs,boundaries:1,legalBalls:6,cue:'Keep pressure.'})),
   sections:[{title:'Who bowls to whom',cards:[{title:'Test bowler',trigger:'Powerplay',actions:['Use one over.'],evidence:'Synthetic six-ball sample.',confidence:'Trial',sourceIds:['test']}]}],
   sources:[{id:'test',label:'Synthetic',detail:'Local test only',url:'https://cricclubs.com/MiLC/results/test'}],limitations:['Local fixture.']};
  await fs.writeFile(path.join(dir,'plan.json'),JSON.stringify(plan),{mode:0o600});
  await fs.writeFile(path.join(dir,'evidence.json'),'{}',{mode:0o600});
  await fs.writeFile(path.join(dir,'test.env'),'',{mode:0o600});
  const url=new URL(process.env.LEARNING_TEST_DATABASE_URL);
  url.pathname='/'+(await db.client.query('select current_database() as name')).rows[0].name;
  const script=path.resolve(__dirname,'../../../../scripts/publish-grizzlies-coach-plan.mjs');
  const args=[script,'--input',path.join(dir,'plan.json'),'--env',path.join(dir,'test.env'),'--tactical-snapshot',path.join(dir,'evidence.json'),'--supplemental-history',path.join(dir,'evidence.json')];
  const opts={cwd:dir,env:{PATH:process.env.PATH,DATABASE_URL:url.toString(),DATABASE_SSL_MODE:'disable'},timeout:20000};
  assert.equal(JSON.parse((await run(process.execPath,args,opts)).stdout).status,'dry-run');
  assert.equal((await db.client.query("select status from public.grizzlies_match_analysis_report where id=6")).rows[0].status,'published');
  await db.client.query(`create function public.reject_test_supersede() returns trigger language plpgsql as $$ begin
   if old.id=6 and new.status='superseded' then raise exception 'publication test rollback'; end if; return new; end $$;
   create trigger reject_test_supersede before update on public.grizzlies_match_analysis_report for each row execute function public.reject_test_supersede()`);
  await assert.rejects(run(process.execPath,[...args,'--publish'],opts),/publication test rollback/);
  assert.equal((await db.client.query('select count(*)::int n from public.grizzlies_match_analysis_report where series_id=16')).rows[0].n,1);
  assert.equal((await db.client.query('select status from public.grizzlies_match_analysis_report where id=6')).rows[0].status,'published');
  await db.client.query('drop trigger reject_test_supersede on public.grizzlies_match_analysis_report; drop function public.reject_test_supersede()');
  const result=JSON.parse((await run(process.execPath,[...args,'--publish'],opts)).stdout);
  assert.equal(result.status,'published');
  const rows=(await db.client.query('select * from public.grizzlies_match_analysis_report where series_id=16 order by id')).rows;
  const inserted=rows.find(r=>Number(r.id)===Number(result.id)),base=rows.find(r=>Number(r.id)===6);
  assert.match(inserted.report_revision_key,/^[a-f0-9]{64}$/);
  assert.equal(inserted.analysis_json.coachPlan.version,plan.version);
  assert.equal(inserted.status,'published');assert.equal(base.status,'superseded');
  assert.deepEqual(base.analysis_json,original.analysis_json);assert.equal(base.report_revision_key,original.report_revision_key);
  assert.equal(JSON.parse((await run(process.execPath,[...args,'--publish'],opts)).stdout).status,'already-published');
  assert.equal((await db.client.query('select count(*)::int n from public.grizzlies_match_analysis_report where series_id=16')).rows[0].n,2);
 }finally{await db.close();}
});
