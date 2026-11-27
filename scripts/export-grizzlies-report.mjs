import { createHash } from "node:crypto";
import { open, readFile, readdir, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createServer } from "vite";
import { z } from "zod";

const root = fileURLToPath(new URL("../", import.meta.url));
const text = z.string(), number = z.number().finite();
const learning = z.object({ status: z.enum(["fallback", "shadow", "promoted", "invalidated"]), modelVersion: text.nullable(), cutoff: text.nullable(), evaluatedScope: z.array(text), calibrated: z.boolean(), target: text.optional(), phase: text.optional(), reason: text.optional() });
const claim = z.object({ team: text.optional(), statement: text.optional(), confidence: text.optional() });
const forecast = z.object({target:z.enum(["over_runs","over_wicket","over_dot_fraction","entry_runs6","entry_dismissed6"]),value:z.number().finite(),learning,artifactHash:text});
const tactic = z.object({ title: text, observation: text, action: text, team: text.optional(), confidence: text.optional(), evidenceRefs: z.array(text), classification: text.optional(), bullets: z.array(text).optional(), learning: learning.optional(), forecasts:z.array(forecast).optional(),playerIds:z.array(text).optional(),decisionId:text.optional() });
const claims = z.array(tactic).default([]);
const crossLeagueEvidence = z.object({ version: number, cutoff: text, acceptedRoles: number, playerCount: number, evidenceHash: text, trainingReady: z.literal(false),
  strata: z.array(z.object({ playerKey: text, name: text, league: text, competition: text, year: text, allocatedOvers: number, role: text, matches: number, runs: number, balls: number, phaseRoles: number, startWindows: number, use: text })) });
const plan = z.object({ crossLeagueEvidence: crossLeagueEvidence.optional(), asOfDate: text, rosterBasis: text.optional(), sourceMatchIds: z.array(number), bowlingPlan: claims, strikeBowlers: claims, dotBallPressure: claims, phaseBattingThreats: claims, battingScenarios: claims, matchPassages: claims, fieldPlans: claims, oppositionBowling: claims, partnershipDefinition: text, partnershipPlans: claims, limitations: z.array(text), directMatchups: z.array(z.object({ team: text, batter: text, bowler: text, runs: number, balls: number, wickets: number, strikeRate: number, confidence: text })).default([]) });
// This is deliberately a rendering allowlist, not a serializer for an API session.
const reportSchema = z.object({
  match: z.object({ matchId: number, sourceMatchId: text.optional(), homeTeam: text.optional(), awayTeam: text.optional(), date: text.nullable().optional(), venue: text.nullable().optional(), resultText: text.nullable().optional() }),
  reportStatus: text.optional(), analysisModelVersion: text.optional(),
  evidence: z.object({ innings: z.array(z.object({ innings: number.optional(), battingTeam: text.optional(), runs: number.optional(), wickets: number.optional(), legalBalls: number.optional() })).optional() }).default({}),
  analysis: z.object({ matchSummary: text.optional(), tacticalGamePlan: plan.optional(), strengths: z.array(claim).optional(), weaknesses: z.array(claim).optional(), criticalMomentNarrative: text.optional(), turningPoints: z.array(claim).optional(), grizzliesWatchOut: z.array(claim).optional(), grizzliesGamePlan: z.array(claim).optional() }),
  matchSummary: text.optional(), sourceDataChecksum: text.optional(),
  scorecard: z.object({ topBatting: z.array(z.object({ playerName: text, teamName: text, runs: number, ballsFaced: number, strikeRate: number, fours: number.optional(), sixes: number.optional() })), topBowling: z.array(z.object({ playerName: text, teamName: text, wickets: number, runsConceded: number, economy: number })) }).optional(),
  generatedAt: text.nullable().optional(), reviewedAt: text.nullable().optional(), publishedAt: text.nullable().optional(), learning: learning.optional(),
});

export function selectReportFields(input) { return reportSchema.parse(input); }

export async function exportReport({ input, output, cssPaths, overwrite = false }) {
  if (!path.isAbsolute(input) || !path.isAbsolute(output)) throw new Error("Input and output must be absolute private paths.");
  if (path.resolve(input) === path.resolve(output)) throw new Error("Output cannot replace the source report.");
  const file = await open(input, "r");
  let safe, sourceIdentity;
  try {
    sourceIdentity = await file.stat();
    if (sourceIdentity.size > 20 * 1024 * 1024) throw new Error("Report input exceeds 20 MiB.");
    try { safe = selectReportFields(JSON.parse(await file.readFile("utf8"))); }
    catch { throw new Error("Invalid report input: expected the protected report API shape."); }
  } finally { await file.close(); }
  if (!safe.match.homeTeam || !safe.match.awayTeam || !safe.matchSummary || !safe.sourceDataChecksum) throw new Error("Invalid report: missing teams, summary or source checksum.");
  const assets = await realpath(path.join(root, "dist/assets"));
  const files = cssPaths || (await readdir(assets)).filter(f => f.endsWith(".css")).sort().map(f => path.join(assets, f));
  if (!files.length) throw new Error("Build the app first: no production CSS exists.");
  const css = [];
  for (const item of files) {
    const resolved = await realpath(item);
    if (path.dirname(resolved) !== assets || !resolved.endsWith(".css")) throw new Error("CSS must come from built dist/assets.");
    // Offline exports do not fetch fonts or other remote resources; CSP also denies loads.
    css.push((await readFile(resolved, "utf8")).replace(/@import\s*(?:url\([^)]*\)|"[^"]*"|'[^']*')[^;]*;/gi, "").replace(/<\/style/gi, "<\\/style"));
  }
  const server = await createServer({ root, mode: "test", server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [], entries: [] } });
  let body;
  try { body = (await server.ssrLoadModule("/src/export/renderGrizzliesReport.tsx")).renderGrizzliesReport(safe); }
  finally { await server.close(); }
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>Grizzlies — private match report</title><style>${css.join("\n")}</style></head><body>${body}</body></html>`;
  // Open without truncating so aliases/hard links can be checked by file identity.
  const { constants } = await import("node:fs");
  const flags = constants.O_WRONLY | constants.O_CREAT | constants.O_NOFOLLOW | (overwrite ? 0 : constants.O_EXCL);
  const destination = await open(output, flags, 0o600);
  try {
    const targetIdentity = await destination.stat();
    if (targetIdentity.dev === sourceIdentity.dev && targetIdentity.ino === sourceIdentity.ino) throw new Error("Output cannot replace the source report.");
    if (!targetIdentity.isFile()) throw new Error("Output must be a regular file.");
    await destination.chmod(0o600);
    if (overwrite) await destination.truncate(0);
    await destination.writeFile(html, "utf8");
  }
  finally { await destination.close(); }
  return { output, checksum: createHash("sha256").update(html).digest("hex") };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2), value = name => args[args.indexOf(name) + 1];
  if (!args.includes("--input") || !args.includes("--output")) throw new Error("Usage: --input /private/report.json --output /private/report.html [--overwrite]. Protected content: do not publish or commit this HTML.");
  console.log(JSON.stringify(await exportReport({ input: value("--input"), output: value("--output"), overwrite: args.includes("--overwrite") })));
}
