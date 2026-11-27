"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildCandidate, generateGrizzliesMatchAnalysis } = require("../src/ops/grizzliesMatchAnalysis");
const { mkdtempSync, writeFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { createHash } = require("node:crypto");
const identities = require("../../../config/t20-learning-identities.json");
const ayan = identities.reviewed.find(p => p.displayName === "Ayan Desai");
function event(index, overrides = {}) {
  return { innings: 1, eventIndex: index, over: Math.ceil(index / 6), ballInOver: ((index - 1) % 6) + 1,
    strikerPlayerId: 10, nonStrikerPlayerId: 11, playerOutId: null, batterRuns: 1, runs: 1,
    legal: true, wicket: false, boundary: false, scoreAfterRuns: index, wicketsAfter: 0, ...overrides };
}
const target = { match_id: 2376, series_id: 7, match_date: "2026-09-19",
  home_team: "East Bay Blazers", away_team: "Silicon Valley Strikers",
  innings_json: [
    { innings: 1, battingTeam: "East Bay Blazers", runs: 12, wickets: 0, legalBalls: 12 },
    { innings: 2, battingTeam: "Silicon Valley Strikers", runs: 13, wickets: 0, legalBalls: 8, targetRuns: 13 },
  ], batting_json: [], bowling_json: [],
  players_json: [{ id: 10, displayName: "Vivaan Jagtiani" }, { id: 11, displayName: "Bilal Basheer" }],
  ball_events_json: [ ...Array.from({ length: 12 }, (_, i) => event(i + 1)),
    ...Array.from({ length: 8 }, (_, i) => event(i + 1, { innings: 2, runs: i < 5 ? 2 : 1,
      batterRuns: i < 5 ? 2 : 1, scoreAfterRuns: i < 5 ? (i + 1) * 2 : 10 + (i - 4) })) ] };
function role(overrides = {}) {
  return { playerKey: ayan.canonicalKey, name: ayan.displayName, league: "SCCA", competition: "2025 Fall T20 D1",
    matchId: "one", date: "2025-09-01", allocatedOvers: 20, role: "bowling", passed: true, didNotBat: false,
    stats: { runs: 10, balls: 12, legalBalls: 12, wickets: 2, dismissals: null, teamDotBalls: 6 },
    phases: { powerplay: { runs: 10, balls: 12, wickets: 2, teamDotBalls: 6 },
      middle: { runs: 0, balls: 0, wickets: 0, teamDotBalls: 0 }, death: { runs: 0, balls: 0, wickets: 0, teamDotBalls: 0 } },
    firstSix: null, provenance: [{ file: "captured.json", sha256: "a".repeat(64), pointer: "/matches/0" }],
    sourceUrl: "https://cricclubs.com/SCCA/results/one", fullContextValidated: false, trainingReady: false, ...overrides };
}
function bundle(rows) {
  return { schemaVersion: 1, index: { records: rows }, coverage: [
    { team: "San Ramon Grizzlies", playerKey: ayan.canonicalKey, name: ayan.displayName },
  ] };
}
function candidate(rows, more = {}) {
  return buildCandidate(target, { asOfDate: "2026-09-20", crossLeagueHistory: bundle(rows), ...more });
}

test("verified Grizzlies phase history reaches the report as a named conditional bowling option", () => {
  const out = candidate([role(), role({ matchId: "two", date: "2025-09-02" })]);
  const card = out.analysis.tacticalGamePlan.bowlingPlan.find(c => c.playerKey === ayan.canonicalKey);
  assert.ok(card, "cross-league evidence must reach the existing report section");
  assert.equal(card.player, "Ayan Desai");
  assert.equal(card.phase, "powerplay");
  assert.equal(card.statistics.balls, 24);
  assert.equal(card.statistics.wickets, 4);
  assert.equal(card.statistics.economy, 5);
  assert.equal(card.statistics.matches, 2);
  assert.match(card.action, /available|XI/);
  assert.equal(card.forecasts, undefined);
  assert.equal(out.decisionDrafts.length, 0);
});

test("unknown identities, failed roles, other teams and same-day history cannot recommend a player", () => {
  const rows = [role({ date: "2026-09-20" }), role({ matchId: "future", date: "2026-09-21" }),
    role({ matchId: "failed", passed: false }), role({ playerKey: "cricclubs:account:unknown" }),
    role({ playerKey: "cricclubs:account:1987526", name: "Shivam Mishra" })];
  const out = candidate(rows).analysis.tacticalGamePlan;
  assert.deepEqual(out.bowlingPlan, []);
  assert.equal(out.crossLeagueEvidence.acceptedRoles, 0);
});

test("identical source roles count once; conflicting duplicates are rejected", () => {
  const out = candidate([role(), role()]).analysis.tacticalGamePlan;
  assert.equal(out.crossLeagueEvidence.acceptedRoles, 1);
  assert.throws(() => candidate([role(), role({ stats: { runs: 11, balls: 12, legalBalls: 12, wickets: 2 } })]), /conflicting/i);
});

test("longer formats remain background and cannot enter standard T20 phase cards", () => {
  const out = candidate([role({ allocatedOvers: 40, competition: "2025 40 Overs D1", phases: null })]).analysis.tacticalGamePlan;
  assert.deepEqual(out.bowlingPlan, []);
  assert.equal(out.crossLeagueEvidence.strata[0].allocatedOvers, 40);
  assert.throws(() => candidate([role({ allocatedOvers: 40 })]), /phase.*format/i);
});

test("competition and season strata remain separate instead of increasing a pooled sample", () => {
  const out = candidate([role(), role({ matchId: "other", competition: "2025 Fall T20 D2" }),
    role({ matchId: "later", date: "2026-01-01" })]).analysis.tacticalGamePlan;
  assert.equal(out.crossLeagueEvidence.strata.length, 3);
  assert.ok(out.bowlingPlan.every(c => c.statistics.matches === 1));
});

test("first-six acceleration includes short dismissed starts and never treats unknown dismissal as survival", () => {
  const batting = { role: "batting", phases: null, stats: { runs: 12, balls: 10, dismissals: null, scorelessBalls: 3 }, firstSix: { runs: 6, balls: 6, complete: true } };
  const rows = [role(batting), role({ ...batting, matchId: "two" }), role({ ...batting, matchId: "three",
    stats: { runs: 0, balls: 2, dismissals: 1, scorelessBalls: 2 }, firstSix: { runs: 0, balls: 2, complete: false } })];
  const plan = candidate(rows).analysis.tacticalGamePlan;
  const card = plan.battingScenarios.find(c => c.playerKey === ayan.canonicalKey);
  assert.ok(card);
  assert.equal(card.statistics.startBalls, 14);
  assert.equal(card.statistics.startRuns, 12);
  assert.equal(card.statistics.startStrikeRate, 85.71);
  assert.equal(card.statistics.unknownDismissals, 2);
  assert.doesNotMatch(card.title, /recovery|survival|fastest/i);
  assert.match(card.observation, /unknown/i);
});

test("source provenance and complete phase totals are mandatory", () => {
  assert.throws(() => candidate([role({ provenance: [] })]), /provenance/i);
  const broken = role(); broken.phases.powerplay.runs = 9;
  assert.throws(() => candidate([broken]), /phase.*total/i);
});

test("unchanged baseline is preserved when no supplement is supplied, and new evidence changes report checksum", () => {
  const before = buildCandidate(target, { asOfDate: "2026-09-20" });
  const after = candidate([role()]);
  assert.notEqual(before.checksum, after.checksum);
  assert.equal(before.analysis.tacticalGamePlan.crossLeagueEvidence, undefined);
  assert.deepEqual(after.analysis.turningPoints, before.analysis.turningPoints);
});

test("an explicit available roster can exclude a reviewed historical Grizzlies player", () => {
  assert.deepEqual(candidate([role()], { currentPlayerNames: ["Manav Nayak"] }).analysis.tacticalGamePlan.bowlingPlan, []);
});

function historyFile(t) {
  const dir = mkdtempSync(join(tmpdir(), "grizzlies-history-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "history.json"), bytes = JSON.stringify(bundle([role()]));
  writeFileSync(file, bytes);
  return { crossLeagueHistoryPath: file, crossLeagueHistorySha256: createHash("sha256").update(bytes).digest("hex") };
}

test("the report-generation entry point loads pinned history in dry-run mode without database writes", async t => {
  const queries = [];
  const client = { query: async sql => {
    queries.push(sql);
    assert.match(sql, /grizzlies-match-analysis:load/);
    return { rows: [{ ...target, match_status: "completed", division_label: "West", parse_status: "parsed", analytics_status: "computed" }] };
  } };
  const result = await generateGrizzliesMatchAnalysis({ seriesConfigKey: "test-series", client, dryRun: true,
    contextMatches: [], asOfDate: "2026-09-20", ...historyFile(t) });
  assert.equal(result.generated.length, 1);
  assert.equal(result.generated[0].status, "dry_run");
  assert.equal(result.generated[0].analysis.tacticalGamePlan.crossLeagueEvidence?.acceptedRoles, 1);
  assert.equal(queries.length, 1);
});

test("missing or mismatched history hash fails before a database query", async t => {
  let queries = 0;
  const client = { query: async () => { queries++; return { rows: [] }; } };
  const file = historyFile(t);
  for (const hash of [undefined, "0".repeat(64)]) {
    await assert.rejects(() => generateGrizzliesMatchAnalysis({ seriesConfigKey: "test-series", client, dryRun: true,
      ...file, crossLeagueHistorySha256: hash }), /SHA-256/);
  }
  assert.equal(queries, 0);
});

test("bowling phases require legal-ball semantics and reconcile credited wickets", () => {
  const illegal = role(); illegal.stats.legalBalls = 11;
  assert.throws(() => candidate([illegal]), /legal/);
  const wickets = role(); wickets.phases.powerplay.wickets = 1;
  assert.throws(() => candidate([wickets]), /phase total.*wickets/);
});

test("a costly phase is presented as a caution, not automatically recommended", () => {
  const expensive = role({ stats: { runs: 30, balls: 12, legalBalls: 12, wickets: 0, teamDotBalls: 1 },
    phases: { powerplay: { runs: 0, balls: 0, wickets: 0, teamDotBalls: 0 },
      middle: { runs: 0, balls: 0, wickets: 0, teamDotBalls: 0 }, death: { runs: 30, balls: 12, wickets: 0, teamDotBalls: 1 } } });
  const card = candidate([expensive]).analysis.tacticalGamePlan.bowlingPlan[0];
  assert.match(card.bullets[0], /caution|do not|avoid/i);
  assert.doesNotMatch(card.action, /consider a death over/i);
});
