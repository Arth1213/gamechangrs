export const reportStyles = Object.freeze({
  frame: "grizzlies-report min-w-0 rounded-2xl border p-3 sm:p-6 lg:p-8",
  inset: "min-w-0 rounded-lg border border-border p-4",
  muted: "text-muted-foreground",
  focus: "cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground",
});

export function presentEvidence(meta, kind = "rule") {
  if (kind === "observed") return { label: "Observed", showNumeric: false };
  if (!meta || meta.status === "fallback") return { label: "Rule-based option", showNumeric: false };
  const targets = ["over_runs", "over_wicket", "over_dot_fraction", "entry_runs6", "entry_dismissed6"];
  const supported = meta.status === "promoted" && targets.includes(meta.target) &&
    (!["over_wicket", "entry_dismissed6"].includes(meta.target) || meta.calibrated === true) &&
    typeof meta.modelVersion === "string" && meta.modelVersion.length > 0 &&
    typeof meta.cutoff === "string" && Number.isFinite(Date.parse(meta.cutoff)) &&
    ["powerplay", "middle", "death"].includes(meta.phase) && Array.isArray(meta.evaluatedScope) && meta.evaluatedScope.includes(meta.phase);
  return { label: supported ? "ML estimate" : "Limited evidence", showNumeric: supported };
}

export const tacticalSections = Object.freeze([
  ["bowlingPlan", "Who bowls, when, and why"],
  ["strikeBowlers", "Strike bowlers: threats and pressure points"],
  ["phaseBattingThreats", "Phase-specific batting threats and counters"],
  ["dotBallPressure", "Dot-ball pressure: where to maintain control"],
  ["partnershipPlans", "Named partnership decisions"],
  ["battingScenarios", "Batting order by situation"],
  ["matchPassages", "Scoring changes"],
  ["oppositionBowling", "Opposition bowling"],
  ["fieldPlans", "Field-setting trials—not inferred shot maps"],
]);
export function tacticalOpponents(plan) {
  return [...new Set(tacticalSections.flatMap(([key]) => (plan?.[key] || []).map(c => c.team))
    .filter(team => team && team !== "San Ramon Grizzlies"))];
}
export function selectTacticalClaims(items = [], opponent, scope = "interactive") {
  return items.filter(c => {
    const shared = !c.team || c.team === "San Ramon Grizzlies";
    if (scope === "shared") return shared;
    if (scope === "opponent") return !shared && c.team === opponent;
    return shared || c.team === opponent;
  });
}

export function crossLeagueCoverage(evidence) {
  const players = new Map();
  for (const stratum of evidence?.strata || []) {
    if (!players.has(stratum.playerKey)) players.set(stratum.playerKey, {
      playerKey: stratum.playerKey, name: stratum.name, leagues: new Set(), t20Roles: 0, otherRoles: 0,
    });
    const player = players.get(stratum.playerKey);
    player.leagues.add(stratum.league);
    player[stratum.allocatedOvers === 20 ? "t20Roles" : "otherRoles"] += stratum.matches;
  }
  return [...players.values()].sort((a, b) => a.name.localeCompare(b.name))
    .map(player => ({ ...player, leagues: [...player.leagues].sort() }));
}
