'use strict';
// Read-only companion analysis of saved evidence. Not a report generator,
// source importer, training admission rule, or production code path.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { buildHistory } = require('./build-cross-league-history.cjs');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));

const [legacyRoot, evidenceRoot, indexFile, outputFile] = process.argv.slice(2);
assert(legacyRoot && evidenceRoot && indexFile && outputFile,
  'usage: node audit-grizzlies-scenario-readiness.cjs LEGACY EVIDENCE INDEX OUTPUT');
assert(!fs.existsSync(outputFile), 'refuse_to_overwrite_audit');
const indexBytes = fs.readFileSync(indexFile);
const saved = JSON.parse(indexBytes);
const reconstructed = buildHistory({
  manifest: read(path.join(__dirname, 'cross-league-source-manifest.json')),
  roots: { legacy: legacyRoot, workspace: evidenceRoot },
  roster: read(path.join(__dirname, 'milc-bay-roster-20260922.json')),
  identities: read(path.join(__dirname, '../../bay-area-u15/config/t20-learning-identities.json')),
  asOfDate: saved.asOfDate,
});
assert.deepEqual(reconstructed, saved, 'index_not_reproducible');

const checks = [
  ['validate-husnain-calgary-remaining.cjs', 'husnain-calgary-remaining-validated-v1.json'],
  ['validate-husnain-pcl.cjs', 'husnain-pcl-20260726-validated-v1.json'],
  ['validate-husnain-winter.cjs', 'husnain-ncca-winter-2026-audit-v1.json'],
];
// These inspected validators write only with --write; deliberately omit it.
const remainingArtifacts = checks.map(([script, artifact]) => {
  const file = path.join(legacyRoot, artifact);
  const before = fs.readFileSync(file);
  const result = JSON.parse(execFileSync(process.execPath, [path.join(legacyRoot, script)], {
    encoding: 'utf8', timeout: 30000, maxBuffer: 2 * 1024 * 1024,
  }));
  assert.equal(hash(before), result.outputSHA256, 'validator_replay_mismatch ' + artifact);
  assert.equal(hash(fs.readFileSync(file)), hash(before), 'source_changed ' + artifact);
  return { artifact, sha256: hash(before), validator: script, reproduced: true,
    indexed: false, limitations: JSON.parse(before).limitations };
});

const roster = saved.coverage.filter(player => player.team === 'San Ramon Grizzlies');
assert.equal(roster.length, 14, 'unexpected_grizzlies_cohort');
const players = roster.map(player => {
  const rows = saved.index.records.filter(row => row.playerKey === player.playerKey && row.date < saved.asOfDate);
  const t20 = rows.filter(row => row.allocatedOvers === 20);
  const batting = t20.filter(row => row.role === 'batting');
  const bowling = t20.filter(row => row.role === 'bowling');
  const phaseRows = t20.filter(row => row.phases);
  return {
    name: player.name, playerKey: player.playerKey, identityReviewed: player.identityReviewed,
    acceptedRoles: rows.length,
    t20BattingInnings: batting.length, t20BowlingSpells: bowling.length,
    t20BattingWithPhaseFigures: batting.filter(row => row.phases).length,
    t20BowlingWithPhaseFigures: bowling.filter(row => row.phases).length,
    t20BattingWithStartWindow: batting.filter(row => row.firstSix).length,
    completeSixBallWindows: batting.filter(row => row.firstSix?.complete).length,
    shorterStartWindows: batting.filter(row => row.firstSix && !row.firstSix.complete).length,
    t20BattingWithKnownDismissal: batting.filter(row => row.stats.dismissals !== null).length,
    t20BattingWithScorelessBallCount: batting.filter(row => row.stats.scorelessBalls !== null).length,
    t20BowlingWithTeamDotCount: bowling.filter(row => row.stats.teamDotBalls !== null).length,
    t20BowlingWithBowlerZeroCount: bowling.filter(row => row.stats.bowlerZeroBalls !== null).length,
    t20BowlingWithKnownWickets: bowling.filter(row => row.stats.wickets !== null).length,
    fullContextValidatedRoles: rows.filter(row => row.fullContextValidated === true).length,
    trainingReadyRoles: rows.filter(row => row.trainingReady === true).length,
    phaseSources: phaseRows.map(row => ({ league: row.league, competition: row.competition,
      matchId: row.matchId, date: row.date, role: row.role,
      supportedPhases: Object.entries(row.phases).filter(([, stats]) => stats.balls > 0).map(([phase]) => phase),
      provenance: row.provenance })),
  };
});
const result = {
  schemaVersion: 1, scope: 'Grizzlies only', asOfDate: saved.asOfDate,
  index: { file: path.basename(indexFile), sha256: hash(indexBytes), reproduced: true },
  remainingArtifacts, players,
  limits: [
    'Counts describe available fields, not sufficient sample size or automatic recommendation eligibility.',
    'Competition and format strata cannot be pooled as equal-strength MiLC observations.',
    'Six balls faced does not prove survival through the sixth ball; dismissal timing is separate.',
    'Player-role reconciliation does not prove entry pressure, partnerships or complete match context.',
    'Batting scoreless balls, team dots and zero bowler-charge balls are different measures.',
    'No same-day or future role rows enter these historical coverage counts.',
    'Two unresolved account crosswalks remain withheld; no name-only identity merging.',
  ],
  productCodeChanged: false, liveReportsChanged: false, modelTrainingPerformed: false,
};
fs.writeFileSync(outputFile, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ output: outputFile, indexReproduced: true,
  remainingArtifactsReproduced: remainingArtifacts.length,
  players: players.map(({ phaseSources, ...player }) => player),
}, null, 2));
