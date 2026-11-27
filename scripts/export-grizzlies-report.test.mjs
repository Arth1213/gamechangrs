import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, stat, writeFile, link, symlink, mkdir } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { exportReport, selectReportFields } from "./export-grizzlies-report.mjs";

const fixture = { match: { matchId: 2376, homeTeam: "East", awayTeam: "Valley", date: "2026-09-19" }, analysis: {}, evidence: {}, matchSummary: "<script>alert(1)</script>", sourceDataChecksum: "abc", reportStatus: "draft" };
test("allowlists rendered report fields, including nested fields", () => {
  const safe = selectReportFields({ ...fixture, access_token: "DO_NOT_EXPORT", user: { email: "private" }, match: { ...fixture.match, authorization: "DO_NOT_EXPORT" }, analysis: { cookie: "DO_NOT_EXPORT" } });
  assert.equal(safe.match.matchId, 2376);
  assert.doesNotMatch(JSON.stringify(safe), /DO_NOT_EXPORT|private/);
});
test("exports source coverage while continuing to strip private nested data", () => {
  const plan = { asOfDate: "2026-09-22", sourceMatchIds: [], partnershipDefinition: "test", limitations: [],
    crossLeagueEvidence: { version: 1, cutoff: "2026-09-22", acceptedRoles: 4, playerCount: 1, evidenceHash: "abc", trainingReady: false,
      access_token: "DO_NOT_EXPORT", strata: [{ playerKey: "sahil", name: "Sahil Garg", league: "NCCA", competition: "Winter", year: "2025", allocatedOvers: 20, role: "batting", matches: 4, runs: 43, balls: 24, phaseRoles: 4, startWindows: 4, use: "conditional_scouting", cookie: "DO_NOT_EXPORT" }] } };
  const safe = selectReportFields({ ...fixture, analysis: { tacticalGamePlan: plan } });
  assert.equal(safe.analysis.tacticalGamePlan.crossLeagueEvidence?.playerCount, 1);
  assert.doesNotMatch(JSON.stringify(safe), /DO_NOT_EXPORT/);
});
test("export escapes source text, blocks remote loads and writes private files without clobber", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "grizzlies-export-test-"));
  const input = path.join(dir, "input.json"), output = path.join(dir, "report.html");
  await writeFile(input, JSON.stringify(fixture), { mode: 0o600 });
  const receipt = await exportReport({ input, output });
  assert.match(receipt.checksum, /^[a-f0-9]{64}$/);
  assert.equal((await stat(output)).mode & 0o777, 0o600);
  const html = await readFile(output, "utf8");
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script\b|@import\b|https:\/\/fonts/);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /data-testid="grizzlies-report-frame"/);
  await assert.rejects(exportReport({ input, output }), /EEXIST/);
  await writeFile(output, 'old content'.repeat(50000));
  await exportReport({ input, output, overwrite: true });
  assert.equal(await readFile(output, 'utf8'), html);
});
test("exports the historical summary rather than a future coach-plan summary", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "grizzlies-export-history-"));
  const input = path.join(dir, "input.json"), output = path.join(dir, "report.html");
  await writeFile(input, JSON.stringify({ ...fixture,
    analysisModelVersion: "coach-plan-20260926-v1",
    matchSummary: "Future opponent instructions must not replace the match story.",
    analysis: { matchSummary: "Reviewed historical match story.", cookie: "DO_NOT_EXPORT" },
    coachPlan: { access_token: "DO_NOT_EXPORT" },
  }), { mode: 0o600 });
  await exportReport({ input, output });
  const html = await readFile(output, "utf8");
  assert.match(html, /Reviewed historical match story\./);
  assert.doesNotMatch(html, /Future opponent instructions|DO_NOT_EXPORT/);
});
test("rejects missing required data, oversized input and relative outputs", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "grizzlies-export-invalid-"));
  const input = path.join(dir, "bad.json"), output = path.join(dir, "bad.html");
  await writeFile(input, "{}");
  await assert.rejects(exportReport({ input, output }), /report/i);
  await assert.rejects(exportReport({ input, output: "report.html" }), /absolute/);
  await writeFile(input, " ".repeat(20 * 1024 * 1024 + 1));
  await assert.rejects(exportReport({ input, output }), /20 MiB/);
});
test("overwrite cannot destroy input through a hard link or a directory alias", async () => {
  for (const kind of ["hard-link", "directory-alias"]) {
    const dir = await mkdtemp(path.join(os.tmpdir(), "grizzlies-export-alias-"));
    const originalDir = path.join(dir, "original"); await mkdir(originalDir);
    const input = path.join(originalDir, "input.json");
    const bytes = JSON.stringify(fixture); await writeFile(input, bytes, { mode: 0o600 });
    let output;
    if (kind === "hard-link") { output = path.join(dir, "output.html"); await link(input, output); }
    else { await symlink(originalDir, path.join(dir, "alias")); output = path.join(dir, "alias/input.json"); }
    const outcome = await exportReport({ input, output, overwrite: true }).then(() => null, error => error);
    assert.equal(await readFile(input, "utf8"), bytes, `${kind} must preserve source bytes`);
    assert.match(outcome?.message || "", /source report/);
  }
});
