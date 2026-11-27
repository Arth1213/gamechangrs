import type { CricketTacticalClaim, CricketTacticalGamePlan, LearningDisclosure } from "./cricketApi";
export const reportStyles: Readonly<Record<"frame" | "inset" | "muted" | "focus", string>>;
export function presentEvidence(meta?: LearningDisclosure, kind?: "observed" | "rule"): { label: string; showNumeric: boolean };
export const tacticalSections: ReadonlyArray<readonly ["bowlingPlan" | "strikeBowlers" | "phaseBattingThreats" | "dotBallPressure" | "partnershipPlans" | "battingScenarios" | "matchPassages" | "oppositionBowling" | "fieldPlans", string]>;
export function tacticalOpponents(plan?: CricketTacticalGamePlan): string[];
export function selectTacticalClaims(items: CricketTacticalClaim[] | undefined, opponent?: string, scope?: "interactive" | "shared" | "opponent"): CricketTacticalClaim[];
export function crossLeagueCoverage(evidence?: CricketTacticalGamePlan["crossLeagueEvidence"]): Array<{
  playerKey: string; name: string; leagues: string[]; t20Roles: number; otherRoles: number;
}>;
