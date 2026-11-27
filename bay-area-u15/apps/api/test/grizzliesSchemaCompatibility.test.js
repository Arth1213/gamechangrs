"use strict";
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const {createRequire}=require('node:module');
const {createTestDatabase}=require('../../worker/test/helpers/learningTestDb');

test('portal fixtures and report reads support legacy and revision-enabled schemas without writes', async()=>{
  const db=await createTestDatabase();
  try {
    await db.client.query(`
      create table team(id bigint primary key,display_name text);
      insert into team values(1,'East Bay Blazers'),(2,'Silicon Valley Strikers');
      create table division(id bigint primary key,source_label text); insert into division values(1,'West');
      alter table match add column series_id bigint default 7,add column source_match_id text default 'fixture',
        add column match_date date default '2026-09-18',add column venue text default 'Fixture',
        add column status text default 'completed',add column result_text text default 'Silicon Valley Strikers won by 6 Wickets',
        add column team1_id bigint default 1,add column team2_id bigint default 2,add column division_id bigint default 1;
      create table match_refresh_state(match_id bigint,parse_status text,analytics_status text);
      insert into match_refresh_state values(2376,'parsed','computed');
      create table ball_event(match_id bigint); insert into ball_event values(2376);
      create table player(id bigint,display_name text);
      create table batting_innings(id bigint,player_id bigint,team_id bigint,match_id bigint,runs integer,balls_faced integer,strike_rate numeric,fours integer,sixes integer,did_not_bat boolean);
      create table bowling_spell(id bigint,player_id bigint,team_id bigint,match_id bigint,wickets integer,runs_conceded integer,economy numeric);
    `);
    const file=path.resolve(__dirname,'../src/services/grizzliesPortalService.js');
    const localRequire=createRequire(file), module={exports:{}};
    vm.runInNewContext(fs.readFileSync(file,'utf8'),{module,exports:module.exports,__dirname:path.dirname(file),console,setTimeout,clearTimeout,process,
      require: spec=>spec==='./seriesService' ? {
        withClient:fn=>fn(db.client),resolveSeriesContext:async()=>({seriesId:7}),
      }:localRequire(spec),
    },{filename:file});
    const {loadGrizzliesWestFixtures,getGrizzliesMatchAnalysis}=module.exports;
    for(const revisionEnabled of [false,true]) {
      if(revisionEnabled) await db.client.query("alter table grizzlies_match_analysis_report add column report_revision_key text default 'fixture-revision'");
      await db.client.query('begin read only');
      try {
        const fixtures=await loadGrizzliesWestFixtures({portal:{milcSeriesConfigKey:'milc-2026',milcWestDivisionLabel:'West'}});
        assert.equal(fixtures.fixtures.length,1);
        assert.equal(fixtures.fixtures[0].report.revisionKey,revisionEnabled?'fixture-revision':null);
        const report=await getGrizzliesMatchAnalysis(2376);
        assert.equal(report.match.matchId,2376);
        assert.equal(report.revisionKey,revisionEnabled?'fixture-revision':'');
        assert.equal(report.analysis.summary,'legacy');
      } finally {await db.client.query('rollback');}
    }
  } finally {await db.close();}
});
