import assert from "node:assert/strict";
import test from "node:test";
import { presentEvidence, selectTacticalClaims, tacticalOpponents } from "./grizzliesReportPresentation.js";
import * as presentation from "./grizzliesReportPresentation.js";

test("legacy observations and advice are distinguished without model claims", () => {
  assert.deepEqual(presentEvidence(), { label: "Rule-based option", showNumeric: false });
  assert.deepEqual(presentEvidence(undefined, "observed"), { label: "Observed", showNumeric: false });
});

test("cross-league coverage separates T20 roles from other formats without implying full matches", () => {
  assert.equal(typeof presentation.crossLeagueCoverage, "function");
  const rows = presentation.crossLeagueCoverage({ strata: [
    { playerKey: "sahil", name: "Sahil Garg", league: "NCCA", allocatedOvers: 20, matches: 4 },
    { playerKey: "sahil", name: "Sahil Garg", league: "NCCA", allocatedOvers: 45, matches: 2 },
    { playerKey: "ayan", name: "Ayan Desai", league: "SCCA", allocatedOvers: 20, matches: 3 },
  ] });
  assert.deepEqual(rows, [
    { playerKey: "ayan", name: "Ayan Desai", leagues: ["SCCA"], t20Roles: 3, otherRoles: 0 },
    { playerKey: "sahil", name: "Sahil Garg", leagues: ["NCCA"], t20Roles: 4, otherRoles: 2 },
  ]);
  assert.deepEqual(presentation.crossLeagueCoverage(undefined), []);
});
test("only a calibrated promoted target inside its evaluated scope can show numbers", () => {
  const valid = { status: "promoted", modelVersion: "v1", cutoff: "2026-09-01", evaluatedScope: ["middle"], phase: "middle", target: "over_wicket", calibrated: true };
  assert.deepEqual(presentEvidence(valid), { label: "ML estimate", showNumeric: true });
  for (const changes of [{ status: "shadow" }, { status: "invalidated" }, { calibrated: false }, { evaluatedScope: [] }, { target: "unknown" }, { modelVersion: null }, { cutoff: null }]) {
    assert.equal(presentEvidence({ ...valid, ...changes }).showNumeric, false);
  }
  assert.equal(presentEvidence({ status: "fallback" }).label, "Rule-based option");
  assert.equal(presentEvidence({ status: "invalidated", calibrated: true }).label, "Limited evidence");
  assert.equal(presentEvidence({...valid,target:'over_runs',calibrated:false}).showNumeric,true);
  assert.equal(presentEvidence({...valid,phase:'death'}).showNumeric,false);
});
test("opposition comes from every tactical section; filters retain focal actions only once in export", () => {
  const focal = { title: "Recovery", team: "San Ramon Grizzlies" };
  const universal = { title: "Confirm XI" };
  const east = { title: "East", team: "East Bay Blazers" };
  const valley = { title: "Valley", team: "Silicon Valley Strikers" };
  assert.deepEqual(tacticalOpponents({ bowlingPlan: [east, focal], strikeBowlers: [valley], fieldPlans: [universal] }), ["East Bay Blazers", "Silicon Valley Strikers"]);
  const all = [focal, universal, east, valley];
  assert.deepEqual(selectTacticalClaims(all, "East Bay Blazers"), [focal, universal, east]);
  assert.deepEqual(selectTacticalClaims(all, "Silicon Valley Strikers", "opponent"), [valley]);
  assert.deepEqual(selectTacticalClaims(all, undefined, "shared"), [focal, universal]);
});
