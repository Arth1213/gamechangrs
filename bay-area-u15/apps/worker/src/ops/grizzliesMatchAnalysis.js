"use strict";

const {
  buildGrizzliesMatchAnalysis,
  buildGrizzliesMatchEvidence,
  calculateEvidenceChecksum,
} = require("../analytics/grizzliesMatchEvidence");
const { normalizePersistedBallEvents } = require("../analytics/t20MatchIntelligence");
const { buildTacticalPlan, normalizeRunEvidence } = require("../analytics/t20TacticalIntelligence");
const { enrichWithCrossLeagueHistory, loadCrossLeagueHistory } = require("../analytics/grizzliesCrossLeagueHistory");
const { loadGrizzliesPortalConfig } = require("./playerIdentityOverrides");
const path = require("node:path");
const { withClient } = require("../lib/db");
const { contentHash, canonicalJson } = require("../learning/contracts");
const { buildForecastCards, persistDecisionDrafts } = require("../learning/reportIntegration");
const ANALYSIS_MODEL_VERSION = "t20-context-v5";

const REPORT_TYPE = "grizzlies_match_analysis";

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  }
  return [];
}

function toMatchIdList(matchIds) {
  return (Array.isArray(matchIds) ? matchIds : [])
    .map(Number)
    .filter((value) => Number.isInteger(value) && value > 0);
}

async function loadMatchEvidenceRows(client, { seriesConfigKey, matchIds }) {
  const ids = toMatchIdList(matchIds);
  const result = await client.query(
    `
      /* grizzlies-match-analysis:load */
      select
        s.id as series_id,
        m.id as match_id,
        m.source_match_id,
        m.match_date,
        m.status as match_status,
        m.result_text,
        d.source_label as division_label,
        mrs.parse_status,
        mrs.analytics_status,
        home_team.display_name as home_team,
        away_team.display_name as away_team,
        coalesce((
          select jsonb_agg(jsonb_build_object(
            'innings', i.innings_no,
            'battingTeam', batting_team.display_name,
            'runs', i.total_runs,
            'wickets', i.wickets,
            'legalBalls', i.legal_balls,
            'targetRuns', i.target_runs,
            'extras', i.extras_total
          ) order by i.innings_no)
          from public.innings i
          join public.team batting_team on batting_team.id = i.batting_team_id
          where i.match_id = m.id
        ), '[]'::jsonb) as innings_json,
        coalesce((
          select jsonb_agg(to_jsonb(batting_row) order by batting_row.innings_no, batting_row.batting_position, batting_row.id)
          from (
            select bi.*, batting_innings_row.innings_no, batting_player.display_name as player_name
            from public.batting_innings bi
            join public.innings batting_innings_row on batting_innings_row.id = bi.innings_id
            join public.player batting_player on batting_player.id = bi.player_id
            where bi.match_id = m.id
          ) batting_row
        ), '[]'::jsonb) as batting_json,
        coalesce((
          select jsonb_agg(to_jsonb(bowling_row) order by bowling_row.innings_no, bowling_row.id)
          from (
            select bs.*, bowling_innings_row.innings_no, bowling_player.display_name as player_name
            from public.bowling_spell bs
            join public.innings bowling_innings_row on bowling_innings_row.id = bs.innings_id
            join public.player bowling_player on bowling_player.id = bs.player_id
            where bs.match_id = m.id
          ) bowling_row
        ), '[]'::jsonb) as bowling_json,
        coalesce((
          select jsonb_agg(jsonb_build_object('id', player_rows.id, 'displayName', player_rows.display_name))
          from (
            select distinct p.id, p.display_name
            from public.player p
            join public.ball_event player_event
              on p.id in (
                player_event.striker_player_id,
                player_event.non_striker_player_id,
                player_event.bowler_player_id,
                player_event.player_out_id
              )
            where player_event.match_id = m.id
          ) player_rows
        ), '[]'::jsonb) as players_json,
        coalesce((
          select jsonb_agg(jsonb_build_object(
            'innings', be.innings_no,
            'eventIndex', be.event_index,
            'over', be.over_no,
            'ballInOver', be.ball_in_over,
            'phase', be.phase,
            'strikerPlayerId', be.striker_player_id,
            'nonStrikerPlayerId', be.non_striker_player_id,
            'bowlerPlayerId', be.bowler_player_id,
            'playerOutId', be.player_out_id,
            'batterRuns', be.batter_runs,
            'extras', be.extras,
            'extraType', be.extra_type,
            'dismissalType', be.dismissal_type,
            'wicketCreditedToBowler', be.wicket_credited_to_bowler,
            'runs', be.total_runs,
            'legal', be.is_legal_ball,
            'wicket', be.wicket_flag,
            'boundary', be.batter_runs in (4, 6),
            'scoreAfterRuns', be.score_after_runs,
            'wicketsAfter', be.wickets_after,
            'commentaryText', be.commentary_text
          ) order by be.innings_no, be.event_index, be.id)
          from public.ball_event be
          where be.match_id = m.id
        ), '[]'::jsonb) as ball_events_json,
        existing_v2.source_data_checksum as existing_v2_checksum,
        existing_v2.status as existing_v2_status
      from public.series_source_config config
      join public.series s on s.id = config.series_id
      join public.match m on m.series_id = s.id
      join public.division d on d.id = m.division_id
      join public.team home_team on home_team.id = m.team1_id
      join public.team away_team on away_team.id = m.team2_id
      left join public.match_refresh_state mrs on mrs.match_id = m.id
      left join lateral (
        select report.source_data_checksum, report.status
        from public.grizzlies_match_analysis_report report
        where report.series_id = s.id
          and report.match_id = m.id
          and report.report_type = $3
          and report.analysis_model_version = $4
        order by report.generated_at desc nulls last, report.id desc
        limit 1
      ) existing_v2 on true
      where config.config_key = $1
        and (cardinality($2::bigint[]) = 0 or m.id = any($2::bigint[]))
      order by m.match_date asc nulls last, m.id asc
    `,
    [seriesConfigKey, ids, REPORT_TYPE, ANALYSIS_MODEL_VERSION],
  );
  return result.rows;
}

function eligibilityReason(row, divisionLabel) {
  if (String(row.match_status || "").toLowerCase() !== "completed") return "match_not_completed";
  if (String(row.division_label || "").trim().toLowerCase() !== String(divisionLabel || "West").trim().toLowerCase()) {
    return "division_mismatch";
  }
  if (String(row.parse_status || "").toLowerCase() !== "parsed") return "match_not_parsed";
  if (String(row.analytics_status || "").toLowerCase() !== "computed") return "analytics_not_computed";
  if (!asArray(row.ball_events_json).length) return "ball_events_missing";
  return null;
}

function buildCandidate(row, options = {}) {
  const innings = asArray(row.innings_json);
  const batting = asArray(row.batting_json);
  const ballEvents = normalizePersistedBallEvents(asArray(row.ball_events_json).map(normalizeRunEvidence), batting);
  const bowling = asArray(row.bowling_json);
  const players = asArray(row.players_json);
  const playersById = new Map(players.map((player) => [Number(player.id), String(player.displayName || player.display_name || "")]));
  for (const batter of batting) {
    const id = Number(batter.player_id ?? batter.playerId);
    const name = String(batter.player_name ?? batter.playerName ?? "");
    if (Number.isInteger(id) && id > 0 && name) playersById.set(id, name);
  }
  const match = {
    id: Number(row.match_id),
    sourceMatchId: row.source_match_id || null,
    resultText: row.result_text || null,
    teams: [row.home_team, row.away_team].filter(Boolean),
  };
  const evidence = buildGrizzliesMatchEvidence({ match, innings, batting, bowling, ballEvents, playersById });
  const analysis = buildGrizzliesMatchAnalysis({ evidence, batting, bowling });
  analysis.tacticalGamePlan = buildTacticalPlan({ opponentMatch: row, contextMatches: options.contextMatches || [], asOfDate: options.asOfDate || row.match_date, currentPlayerNames: options.currentPlayerNames });
  analysis.tacticalGamePlan = enrichWithCrossLeagueHistory(analysis.tacticalGamePlan, {
    history: options.crossLeagueHistory, cutoff: String(options.asOfDate || row.match_date).slice(0, 10), currentPlayerNames: options.currentPlayerNames,
  });
  const learned = buildForecastCards({rulePlan:analysis.tacticalGamePlan,scenario:options.learningScenario||null,
    players:options.learningPlayers||[],registry:options.learningRegistry||{},history:options.learningHistory||{matches:[]},cutoff:String(options.asOfDate||row.match_date).slice(0,10)});
  analysis.tacticalGamePlan = learned.plan; analysis.learning = learned.learning;
  evidence.checksum = calculateEvidenceChecksum({ matchChecksum: evidence.checksum, tactics: analysis.tacticalGamePlan, batting, bowling });
  return {
    seriesId: Number(row.series_id),
    matchId: Number(row.match_id),
    sourceMatchId: row.source_match_id || null,
    analysisModelVersion: ANALYSIS_MODEL_VERSION,
    modelHashes: [...new Set(learned.decisionDrafts.map(d=>d.artifactHash))].sort(),
    decisionContext: options.learningScenario||null,
    decisionDrafts: learned.decisionDrafts,
    checksum: evidence.checksum,
    evidence,
    analysis,
  };
}

async function loadTacticalContext(client, options, targetRows) {
  if (options.contextMatches) return options.contextMatches;
  const config = loadGrizzliesPortalConfig(path.resolve(__dirname, "../../../../../config/grizzlies-2026-portal.yaml"));
  if (options.seriesConfigKey !== config.portal.milcSeriesConfigKey) return targetRows;
  const keys = [options.seriesConfigKey, ...(config.portal.milcHistorySeriesConfigKeys || [])];
  const teamNames = Object.keys(config.roster || {});
  const names = (config.roster?.["San Ramon Grizzlies"] || []).map(r => String(r[0]).toLowerCase());
  const ids = await client.query(`
    /* grizzlies-match-analysis:context-ids */
    select distinct c.config_key, m.id
    from public.series_source_config c join public.match m on m.series_id = c.series_id
    join public.team t1 on t1.id = m.team1_id join public.team t2 on t2.id = m.team2_id
    where c.config_key = any($1::text[]) and lower(m.status) = 'completed'
      and m.match_date < $2::date + interval '1 day'
      and (t1.display_name = any($3::text[]) or t2.display_name = any($3::text[])
        or exists (select 1 from public.batting_innings bi join public.player p on p.id = bi.player_id
          where bi.match_id = m.id and lower(p.display_name) = any($4::text[])))
    order by c.config_key, m.id
  `, [keys, options.asOfDate, teamNames, names]);
  const result = [];
  // Bounded, offline generation only. Never fetch history on the report GET path.
  for (const key of keys) {
    const matchIds = ids.rows.filter(r => r.config_key === key).map(r => Number(r.id));
    if (matchIds.length) result.push(...await loadMatchEvidenceRows(client, { seriesConfigKey: key, matchIds }));
  }
  return result;
}

async function persistCandidate(client, candidate) {
  const version = candidate.analysisModelVersion || ANALYSIS_MODEL_VERSION;
  const revisionKey = contentHash({version, checksum:candidate.checksum,
    modelHashes:candidate.modelHashes || [], decisionContext:candidate.decisionContext || null,
    evidence:candidate.evidence, analysis:candidate.analysis});
  const metadata = {
    analysisModelVersion: version,
    generator: "worker/grizzliesMatchAnalysis",
    generatedAt: new Date().toISOString(),
  };
  const result = await client.query(
    `
      /* grizzlies-match-analysis:upsert */
      insert into public.grizzlies_match_analysis_report (
        series_id,
        match_id,
        report_type,
        analysis_model_version,
        status,
        source_data_checksum,
        evidence_json,
        analysis_json,
        generation_metadata,
        generated_at,
        report_revision_key
      ) values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::jsonb, now(), $10)
      on conflict (series_id, match_id, report_type, report_revision_key) do nothing
      returning *
    `,
    [
      candidate.seriesId,
      candidate.matchId,
      REPORT_TYPE,
      version,
      "generated",
      candidate.checksum,
      JSON.stringify(candidate.evidence),
      JSON.stringify(candidate.analysis),
      JSON.stringify(metadata),
      revisionKey,
    ],
  );
  const stored = result.rows[0] || (await client.query(`/* grizzlies-match-analysis:revision */
    select * from public.grizzlies_match_analysis_report where series_id=$1 and match_id=$2 and report_type=$3 and report_revision_key=$4`,
    [candidate.seriesId,candidate.matchId,REPORT_TYPE,revisionKey])).rows[0];
  if (!stored || stored.source_data_checksum !== candidate.checksum ||
      stored.analysis_model_version !== version || canonicalJson(stored.evidence_json) !== canonicalJson(candidate.evidence) ||
      canonicalJson(stored.analysis_json) !== canonicalJson(candidate.analysis)) throw new Error("immutable_report_revision_conflict");
  return {...stored, reused:!result.rows.length};
}

async function generateWithClient(client, options) {
  if (options.learningScenario) {
    const {loadSelection}=require("../learning/promotion");
    options.learningRegistry=Object.fromEntries(await Promise.all(require("../learning/contracts").TARGETS.map(async target=>[target,await loadSelection(client,target)])));
  }
  const rows = await loadMatchEvidenceRows(client, options);
  const contextMatches = rows.some(r => !eligibilityReason(r, options.divisionLabel)) ? await loadTacticalContext(client, options, rows) : [];
  const generated = [];
  const rejected = [];
  for (const row of rows) {
    const reason = eligibilityReason(row, options.divisionLabel);
    if (reason) {
      rejected.push({ matchId: Number(row.match_id), sourceMatchId: row.source_match_id || null, reason });
      continue;
    }
    const candidate = buildCandidate(row, { ...options, contextMatches });
    if (options.dryRun === true) {
      generated.push({ ...candidate, status: "dry_run" });
      continue;
    }
    let persisted;
    await client.query("BEGIN");
    try {
      persisted = await persistCandidate(client, candidate);
      await persistDecisionDrafts(client,persisted,candidate);
      await client.query("COMMIT");
    } catch(error) {await client.query("ROLLBACK");throw error;}
    generated.push({ ...candidate, id: Number(persisted.id), reportRevisionKey:persisted.report_revision_key,
      status: persisted.reused ? "unchanged" : persisted.status, persistedStatus:persisted.status });
  }
  return {
    seriesConfigKey: options.seriesConfigKey,
    divisionLabel: options.divisionLabel,
    analysisModelVersion: ANALYSIS_MODEL_VERSION,
    dryRun: options.dryRun === true,
    asOfDate: options.asOfDate || new Date().toISOString().slice(0,10),
    generated,
    rejected,
  };
}

async function generateGrizzliesMatchAnalysis(options = {}) {
  if (!String(options.seriesConfigKey || "").trim()) throw new Error("seriesConfigKey is required.");
  // Explicit, hash-pinned input loaded once offline. Report GETs never read this file.
  const crossLeagueHistory = loadCrossLeagueHistory(options.crossLeagueHistoryPath, options.crossLeagueHistorySha256);
  const normalized = {
    seriesConfigKey: String(options.seriesConfigKey).trim(),
    divisionLabel: String(options.divisionLabel || "West").trim(),
    matchIds: toMatchIdList(options.matchIds),
    dryRun: options.dryRun === true,
    asOfDate: options.asOfDate || new Date().toISOString().slice(0,10),
    contextMatches: options.contextMatches,
    currentPlayerNames: options.currentPlayerNames,
    crossLeagueHistory,
    learningScenario: options.learningScenario,
    learningPlayers: options.learningPlayers,
    learningHistory: options.learningHistory,
  };
  if (options.client) return generateWithClient(options.client, normalized);
  return withClient((client) => generateWithClient(client, normalized));
}

async function transitionWithClient(client, options) {
  await client.query("BEGIN");
  try {
    const lookup = await client.query(
      `
        /* grizzlies-match-analysis:lookup */
        select id, series_id, match_id, report_type, status, reviewed_at
        from public.grizzlies_match_analysis_report
        where report_type=$3 and (($4::bigint is not null and id=$4)
          or ($4::bigint is null and match_id=$1 and analysis_model_version=$2))
      `,
      [options.matchId, options.analysisModelVersion, REPORT_TYPE, options.reportId],
    );
    if (lookup.rows.length > 1) throw new Error("Multiple report revisions exist; specify reportId.");
    const found = lookup.rows[0];
    if (!found) throw new Error("The requested Grizzlies match report was not found.");
    // Lock the match before rows: two publishes of different revisions must
    // not lock each other's target and deadlock while superseding.
    await client.query("/* grizzlies-match-analysis:advisory */ select pg_advisory_xact_lock(hashtextextended($1,0))",
      [`grizzlies:${found.series_id}:${found.match_id}`]);
    const locked = await client.query("/* grizzlies-match-analysis:lock */ select * from public.grizzlies_match_analysis_report where id=$1 for update",[found.id]);
    const target = locked.rows[0];
    if (!target) throw new Error("The requested Grizzlies match report was not found.");
    let result;
    if (options.action === "review") {
      if (target.status !== "generated") throw new Error(`Cannot review report from status ${target.status}.`);
      result = await client.query(
        `
          /* grizzlies-match-analysis:review */
          update public.grizzlies_match_analysis_report
          set status = 'reviewed',
              reviewed_at = now(),
              generation_metadata = generation_metadata || jsonb_build_object('reviewedBy', $2::text),
              updated_at = now()
          where id = $1
          returning id, status
        `,
        [target.id, options.reviewerUserId],
      );
    } else {
      if (options.action === "rollback" ? target.status !== "superseded" || !target.reviewed_at : target.status !== "reviewed") throw new Error(`Cannot ${options.action} report from status ${target.status}.`);
      await client.query(
        `
          /* grizzlies-match-analysis:supersede */
          update public.grizzlies_match_analysis_report
          set status = 'superseded', updated_at = now()
          where series_id = $1 and match_id = $2 and report_type = $3
            and id <> $4
            and status = 'published'
        `,
        [target.series_id, target.match_id, target.report_type, target.id],
      );
      result = await client.query(
        `
          /* grizzlies-match-analysis:publish */
          update public.grizzlies_match_analysis_report
          set status = 'published',
              published_at = now(),
              generation_metadata = generation_metadata || jsonb_build_object('publishedBy', $2::text),
              updated_at = now()
          where id = $1
          returning id, status
        `,
        [target.id, options.reviewerUserId],
      );
    }
    await client.query("COMMIT");
    return { id: Number(result.rows[0]?.id) || null, status: result.rows[0]?.status || null };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function reviewGrizzliesMatchAnalysis(options = {}) {
  if (!String(options.reviewerUserId || "").trim()) throw new Error("reviewerUserId is required.");
  const matchId = Number(options.matchId);
  const reportId = options.reportId == null ? null : Number(options.reportId);
  if (reportId !== null ? !Number.isSafeInteger(reportId) || reportId <= 0 : !Number.isSafeInteger(matchId) || matchId <= 0) throw new Error("A valid reportId or matchId is required.");
  const action = String(options.action || "").toLowerCase();
  if (!new Set(["review", "publish", "rollback"]).has(action)) throw new Error("action must be review, publish or rollback.");
  const normalized = {
    matchId: Number.isSafeInteger(matchId) ? matchId : null,
    reportId,
    analysisModelVersion: String(options.analysisModelVersion || ANALYSIS_MODEL_VERSION),
    action,
    reviewerUserId: String(options.reviewerUserId).trim(),
  };
  if (options.client) return transitionWithClient(options.client, normalized);
  return withClient(client => transitionWithClient(client, normalized));
}

module.exports = {
  ANALYSIS_MODEL_VERSION,
  REPORT_TYPE,
  loadMatchEvidenceRows,
  buildCandidate,
  persistCandidate,
  generateGrizzliesMatchAnalysis,
  reviewGrizzliesMatchAnalysis,
};
