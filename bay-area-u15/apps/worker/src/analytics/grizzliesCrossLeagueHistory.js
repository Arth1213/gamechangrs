"use strict";

// Supplementary scouting evidence only. Never feed partial role records into ML features.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync, statSync } = require("node:fs");
const identities = require("../../../../config/t20-learning-identities.json");
const { canonicalJson } = require("../learning/contracts");
const TEAM = "San Ramon Grizzlies";
const PHASES = { powerplay: "Powerplay · overs 1–6", middle: "Middle overs · 7–15", death: "Death overs · 16–20" };
const round = n => Math.round(n * 100) / 100;
const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
const knownTotal = (rows, key) => rows.every(r => r[key] != null) ? sum(rows, key) : null;

function validDate(value) {
  assert(typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value), "invalid history date");
  const date = new Date(value + "T00:00:00Z");
  assert(Number.isFinite(+date) && date.toISOString().slice(0, 10) === value, "invalid history date");
}

function validateRole(row) {
  assert(row.provenance?.length && row.provenance.every(p => p.file && /^[a-f0-9]{64}$/.test(p.sha256) && p.pointer?.startsWith("/")), "history provenance required");
  assert(["batting", "bowling"].includes(row.role) && row.league && row.competition && row.matchId, "invalid history grain");
  assert(Number.isInteger(row.allocatedOvers) && row.allocatedOvers > 0, "history allocation required");
  assert(row.stats && Number.isFinite(row.stats.runs) && Number.isFinite(row.stats.balls), "history statistics required");
  for (const v of Object.values(row.stats)) assert(v === null || (Number.isFinite(v) && v >= 0), "invalid history statistic");
  if (row.role === "bowling") assert(row.stats.balls === row.stats.legalBalls, "bowling denominator must be legal balls");
  if (row.firstSix) {
    const start = row.firstSix;
    assert(Number.isInteger(start.balls) && start.balls >= 0 && start.balls <= 6 && Number.isFinite(start.runs) && start.runs >= 0, "invalid start window");
    assert(start.complete === (start.balls === 6) && start.balls <= row.stats.balls && start.runs <= row.stats.runs, "invalid start totals");
  }
  if (!row.phases) return;
  assert(row.allocatedOvers === 20, "phase format must be standard T20");
  assert.deepEqual(Object.keys(row.phases).sort(), Object.keys(PHASES).sort(), "invalid phase names");
  const phases = Object.values(row.phases);
  for (const phase of phases) {
    assert(Number.isFinite(phase.runs) && Number.isFinite(phase.balls), "phase totals required");
    for (const v of Object.values(phase)) assert(v === null || (Number.isFinite(v) && v >= 0), "invalid phase statistic");
    if (phase.teamDotBalls != null) assert(phase.teamDotBalls <= phase.balls, "invalid phase dots");
  }
  for (const key of ["runs", "balls", "wickets", "legalBalls"]) {
    if (row.stats[key] != null && phases.every(p => p[key] != null)) assert.equal(sum(phases, key), row.stats[key], `phase total mismatch: ${key}`);
  }
}

function selectHistory(history, cutoff, currentPlayerNames) {
  validDate(cutoff);
  assert(history?.schemaVersion === 1 && Array.isArray(history.index?.records) && Array.isArray(history.coverage), "unsupported cross-league history schema");
  const cohort = new Set(history.coverage.filter(p => p.team === TEAM).map(p => p.playerKey));
  const available = currentPlayerNames == null ? null : new Set(currentPlayerNames.map(n => n.trim().toLowerCase()));
  const reviewed = new Map(identities.reviewed.filter(p => p.status === "reviewed" && cohort.has(p.canonicalKey) && (!available || available.has(p.displayName.toLowerCase()))).map(p => [p.canonicalKey, p.displayName]));
  const selected = new Map();
  for (const source of history.index.records) {
    if (!reviewed.has(source.playerKey) || source.passed !== true || source.didNotBat === true) continue;
    // MiLC is already read through the complete-match pipeline; never count it twice here.
    if (String(source.league).toLowerCase() === "milc") continue;
    validDate(source.date);
    if (source.date >= cutoff) continue;
    const key = canonicalJson([source.league, source.matchId, source.playerKey, source.role]);
    const content = canonicalJson(Object.fromEntries(Object.entries(source).filter(([key]) => !["name", "provenance"].includes(key))));
    if (selected.has(key)) {
      const prior = selected.get(key);
      assert.equal(prior.content, content, "conflicting history role");
      validateRole(source);
      prior.row.provenance = [...new Map([...prior.row.provenance, ...source.provenance].map(p => [canonicalJson(p), p])).values()];
      continue;
    }
    validateRole(source);
    selected.set(key, { content, row: { ...structuredClone(source), name: reviewed.get(source.playerKey) } });
  }
  return [...selected.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, value]) => value.row);
}

function groupHistory(rows) {
  const groups = new Map();
  for (const row of rows) {
    // Exact competition + observation year, not a strength-adjusted inter-league pool.
    const key = canonicalJson([row.playerKey, row.league, row.competition, row.date.slice(0, 4), row.allocatedOvers, row.role]);
    if (!groups.has(key)) groups.set(key, { playerKey: row.playerKey, name: row.name, league: row.league,
      competition: row.competition, year: row.date.slice(0, 4), allocatedOvers: row.allocatedOvers, role: row.role, rows: [] });
    groups.get(key).rows.push(row);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, group]) => group);
}

function evidenceRefs(rows) {
  return rows.flatMap(r => r.provenance.map(p => `${r.league}/${r.matchId} · ${r.date} · ${p.file}${p.pointer} · sha256:${p.sha256}`));
}

function baseCard(group, rows) {
  return { playerKey: group.playerKey, player: group.name, team: TEAM, confidence: "limited",
    classification: "cross_league_observation", evidenceRefs: evidenceRefs(rows),
    sourceScope: { league: group.league, competition: group.competition, year: group.year, allocatedOvers: group.allocatedOvers } };
}

function bowlingCards(group) {
  return Object.entries(PHASES).flatMap(([phase, label]) => {
    const rows = group.rows.filter(r => r.phases?.[phase]?.balls > 0);
    if (!rows.length) return [];
    const stats = rows.map(r => r.phases[phase]);
    const balls = sum(stats, "balls"), runs = sum(stats, "runs"), wickets = knownTotal(stats, "wickets"), dots = knownTotal(stats, "teamDotBalls");
    if (balls < 12) return [];
    const economy = round(runs * 6 / balls), dotPercentage = dots == null ? null : round(100 * dots / balls);
    const figures = `${wickets == null ? "Wickets unknown" : `${wickets} wickets`} · economy ${economy.toFixed(2)} · ${balls} balls / ${rows.length} match${rows.length === 1 ? "" : "es"}`;
    // A transparent caution threshold, not a fitted ranking or a win-probability estimate.
    const costly = economy >= 12;
    const decision = costly
      ? `${group.name}: ${phase} caution—do not make this the automatic containment choice.`
      : `${group.name}: conditional ${phase} ${wickets > 0 ? "wicket" : "containment"} option; confirm XI and remaining overs.`;
    const action = costly
      ? `If ${group.name} is available, compare alternatives before a ${phase} containment assignment: this source sample conceded ${economy.toFixed(2)} RPO. The 12-RPO caution threshold is a scouting rule, not proof of a persistent weakness.`
      : `If ${group.name} is available in the XI, consider a ${phase} over as a conditional option; compare the existing MiLC options and current match pressure before assigning it. This is not a proven matchup against the opposition.`;
    return [{ ...baseCard(group, rows), phase, title: `${group.name} · ${label}`,
      bullets: [decision, `${figures}${dotPercentage == null ? "" : ` · dots ${dotPercentage}%`} (${group.league}, ${group.competition}, ${group.year}).`],
      action, observation: `${figures}. ${group.league} · ${group.competition} · ${group.year}. ${dotPercentage == null ? "Team-dot rate unknown." : `Team-dot rate ${dotPercentage}%.`} Individual role checks only; no opponent-strength adjustment or complete pressure-state validation.`,
      statistics: { runs, balls, wickets, economy, dotPercentage, matches: rows.length } }];
  });
}

function battingCards(group) {
  const rows = group.rows.filter(r => r.firstSix?.balls > 0);
  if (rows.length < 3) return [];
  const startBalls = sum(rows.map(r => r.firstSix), "balls"), startRuns = sum(rows.map(r => r.firstSix), "runs");
  const startStrikeRate = round(100 * startRuns / startBalls), startRunRate = round(6 * startRuns / startBalls);
  const shortStarts = rows.filter(r => !r.firstSix.complete).length, unknownDismissals = rows.filter(r => r.stats.dismissals == null).length;
  const action = `For an immediate-acceleration entry, compare the required rate with ${group.name}'s observed starting rate (${startRunRate.toFixed(2)} RPO). Do not promote him solely on this sample when the required rate is higher. Confirm the XI; this sample cannot establish collapse-recovery or survival ability.`;
  const scope = `${group.league} · ${group.competition} · ${group.year}`;
  return [{ ...baseCard(group, rows), title: `${group.name} · Starting tempo`, action,
    bullets: [`Immediate acceleration: ${group.name} started at ${startRunRate.toFixed(2)} RPO (SR ${startStrikeRate}); compare with the rate needed.`, `${startRuns} runs / ${startBalls} opening balls in ${rows.length} innings, including ${shortStarts} short starts. ${scope}.`],
    observation: `${scope}. First up-to-six balls of every available start, including short innings. Dismissal status unknown for ${unknownDismissals}/${rows.length}; reaching six balls does not establish survival. ${group.rows.length - rows.length} other innings lack a usable start window. Pressure at entry and opponent quality are not validated.`,
    statistics: { startRuns, startBalls, startStrikeRate, matches: rows.length, shortStarts, unknownDismissals } }];
}

function enrichWithCrossLeagueHistory(plan, { history, cutoff, currentPlayerNames }) {
  if (!history) return plan;
  const rows = selectHistory(history, cutoff, currentPlayerNames), groups = groupHistory(rows);
  const eligible = groups.filter(g => g.allocatedOvers === 20);
  return { ...plan,
    bowlingPlan: [...plan.bowlingPlan, ...eligible.filter(g => g.role === "bowling").flatMap(bowlingCards)],
    battingScenarios: [...plan.battingScenarios, ...eligible.filter(g => g.role === "batting").flatMap(battingCards)],
    crossLeagueEvidence: { version: 1, cutoff, acceptedRoles: rows.length, playerCount: new Set(rows.map(r => r.playerKey)).size,
      evidenceHash: createHash("sha256").update(canonicalJson(rows)).digest("hex"), trainingReady: false,
      strata: groups.map(({ rows: records, ...meta }) => ({ ...meta, matches: records.length,
        runs: sum(records.map(r => r.stats), "runs"), balls: sum(records.map(r => r.stats), "balls"),
        phaseRoles: records.filter(r => r.phases).length, startWindows: records.filter(r => r.firstSix?.balls > 0).length,
        use: meta.allocatedOvers === 20 ? "conditional_scouting" : "background_only" })) },
    limitations: [...plan.limitations, "Cross-league history is Grizzlies-only, partial and separated by league, competition, observation year and allocated length. Only standard T20 phases inform supplementary cards; other formats are background only.",
      "Supplementary cards are conditional observations, not calibrated predictions or opponent-specific advantages. Full pressure states, partnership context, current selection and historical data-availability are not verified. No cross-league records enter ML training."] };
}

function loadCrossLeagueHistory(file, expectedHash) {
  if (!file && !expectedHash) return undefined;
  assert(file && /^[a-f0-9]{64}$/.test(expectedHash || ""), "cross-league file and SHA-256 are required together");
  assert(statSync(file).size <= 10 * 1024 * 1024, "cross-league history exceeds 10 MB");
  const bytes = readFileSync(file);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), expectedHash, "cross-league SHA-256 mismatch");
  return JSON.parse(bytes);
}

module.exports = { enrichWithCrossLeagueHistory, loadCrossLeagueHistory };
