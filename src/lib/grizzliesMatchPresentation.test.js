import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import * as presentation from "./grizzliesMatchPresentation.js";

const { formatGrizzliesFixtureDate } = presentation;

test("completed schedule excludes unfinished games and sorts newest first without changing report links", () => {
  assert.equal(typeof presentation.completedGrizzliesFixtures, "function");
  const rows = [
    { matchId: 2375, status: "completed", startsAt: "2026-09-19", report: { path: "/analytics/grizzlies/2026/matches/2375" } },
    { matchId: 3000, status: "scheduled", startsAt: "2026-10-21" },
    { matchId: 2423, status: "completed", startsAt: "2026-09-27", report: { path: null } },
    { matchId: 3001, status: "live", startsAt: "2026-10-22" },
    { matchId: 3002, status: "unavailable", startsAt: "2026-09-28" },
  ];
  const completed = presentation.completedGrizzliesFixtures(rows);
  assert.deepEqual(completed.map(row => row.matchId), [2423, 2375]);
  assert.equal(completed[1].report.path, "/analytics/grizzlies/2026/matches/2375");
  assert.equal(completed[0].report.path, null);
  assert.equal(rows[0].matchId, 2375);
});

test("completed schedule handles missing service data and sorts undated results last", () => {
  assert.equal(typeof presentation.completedGrizzliesFixtures, "function");
  assert.deepEqual(presentation.completedGrizzliesFixtures(undefined), []);
  assert.deepEqual(presentation.completedGrizzliesFixtures([
    { matchId: 1, status: "completed", startsAt: null, dateLabel: "Date pending" },
    { matchId: 2, status: "completed", startsAt: null, dateLabel: "2026-09-19" },
  ]).map(row => row.matchId), [2, 1]);
});

test("formats date-only fixture values without leaking time or timezone text", () => {
  assert.equal(formatGrizzliesFixtureDate("2026-09-19"), "Sep 19, 2026");
  assert.equal(formatGrizzliesFixtureDate("2026-09-19T00:00:00.000Z"), "Sep 19, 2026");
  assert.equal(formatGrizzliesFixtureDate(""), "Date pending");
  assert.equal(formatGrizzliesFixtureDate("not-a-date"), "Date pending");
  assert.doesNotMatch(formatGrizzliesFixtureDate("2026-09-19T00:00:00.000Z"), /GMT|00:00:00|Coordinated Universal Time/);
});

test("formats the same calendar date in positive and negative UTC offsets", () => {
  const modulePath = fileURLToPath(new URL("./grizzliesMatchPresentation.js", import.meta.url));
  const script = `import { pathToFileURL } from "node:url"; const mod = await import(pathToFileURL(process.argv[1]).href); process.stdout.write(mod.formatGrizzliesFixtureDate("2026-09-19T00:00:00.000Z"));`;
  for (const timezone of ["Pacific/Honolulu", "Pacific/Kiritimati"]) {
    const output = execFileSync(process.execPath, ["--input-type=module", "-e", script, modulePath], {
      env: { ...process.env, TZ: timezone },
      encoding: "utf8",
    });
    assert.equal(output, "Sep 19, 2026", timezone);
  }
});

test("shared report renders one frame, preserved sections and escaped source content", async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, mode: "test", optimizeDeps: { noDiscovery: true, include: [], entries: [] } });
  try {
    const { GrizzliesMatchReportContent } = await server.ssrLoadModule("/src/components/GrizzliesMatchReportContent.tsx");
    const html = renderToStaticMarkup(createElement(GrizzliesMatchReportContent, { report: {
      match: { homeTeam: "East", awayTeam: "Valley", date: "2026-09-19" }, analysis: {}, evidence: {},
      matchSummary: "<script>alert(1)</script>", sourceDataChecksum: "abc", reportStatus: "draft",
    } }));
    assert.equal((html.match(/data-testid="grizzlies-report-frame"/g) || []).length, 1);
    for (const heading of ["Match Summary", "Top performances", "Critical Moments", "Turning Points", "Grizzlies Watch-out", "Grizzlies Game Plan"]) assert.ok(html.includes(heading), heading);
    assert.doesNotMatch(html, />Match narrative<|>Scorecard snapshot<|>Match intelligence</i);
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.match(html, /Rule-based option/);
    assert.doesNotMatch(html, /ML estimate|Reviewed analysis only/);
  } finally { await server.close(); }
});

test("formats the verified innings as compact hero score cards", () => {
  assert.equal(typeof presentation.formatGrizzliesMatchScores, "function");
  assert.deepEqual(presentation.formatGrizzliesMatchScores([
    { battingTeam: "East Bay Blazers", runs: 166, wickets: 7, legalBalls: 120 },
    { battingTeam: "Silicon Valley Strikers", runs: 167, wickets: 4, legalBalls: 114 },
  ]), [
    { teamName: "East Bay Blazers", score: "166/7", overs: "20.0 overs" },
    { teamName: "Silicon Valley Strikers", score: "167/4", overs: "19.0 overs" },
  ]);
});
