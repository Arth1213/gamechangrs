import type { CricketGrizzliesMatchAnalysisResponse, LearningDisclosure } from "@/lib/cricketApi";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { GrizzliesTacticalPlan } from "@/components/GrizzliesTacticalPlan";
import { GrizzliesCoachPlan } from "@/components/GrizzliesCoachPlan";
import { historicalMatchSummary } from "@/lib/grizzliesCoachPlan";
import { formatGrizzliesMatchScores, formatGrizzliesFixtureDate } from "@/lib/grizzliesMatchPresentation";
import { presentEvidence, reportStyles } from "@/lib/grizzliesReportPresentation.js";

type Claim = { team?: string; statement?: string; confidence?: string };
function ClaimList({ items }: { items?: Claim[] }) {
  if (!items?.length) return <p className="text-sm text-muted-foreground">Insufficient verified evidence for this section.</p>;
  return <ul className="flex flex-col gap-3">{items.map((item, index) => <li key={index} className={reportStyles.inset}><p className="leading-7">{item.team ? `${item.team}: ` : ""}{item.statement}</p>{item.confidence ? <p className="mt-2 text-xs text-muted-foreground">Evidence support: {item.confidence}</p> : null}</li>)}</ul>;
}

function TeamHero({ team, strength, weakness }: { team: string; strength?: Claim; weakness?: Claim }) {
  return <Card data-report-card className="min-w-0"><CardHeader><CardTitle>{team}</CardTitle></CardHeader><CardContent className="flex flex-col gap-4">
    <section><h4 className="mb-2 text-sm font-semibold">Strength</h4><p className="leading-7">{strength?.statement || "Verified strength pending."}</p></section>
    <section><h4 className="mb-2 text-sm font-semibold">Exploit area</h4><p className="leading-7">{weakness?.statement || "Verified exploit area pending."}</p></section>
  </CardContent></Card>;
}

function ScorecardSnapshot({ report }: { report: CricketGrizzliesMatchAnalysisResponse }) {
  const batting = report.scorecard?.topBatting || [];
  const bowling = report.scorecard?.topBowling || [];
  return <Card data-report-card className="min-w-0"><CardHeader><CardTitle>Top performances</CardTitle><div className="pt-2"><Badge variant="outline">Observed</Badge></div></CardHeader><CardContent className="grid gap-5 sm:grid-cols-2">
    <section className="min-w-0"><h4 className="mb-3 text-sm font-semibold">Batting</h4><div className="flex flex-col gap-3">{batting.length ? batting.map(item => <div key={`${item.teamName}-${item.playerName}`} className={reportStyles.inset}><p className="font-semibold">{item.playerName}</p><p className="text-xs text-muted-foreground">{item.teamName}</p><p className="mt-2 text-sm"><strong>{item.runs}</strong> off {item.ballsFaced} · SR {item.strikeRate.toFixed(1)}</p></div>) : <p className="text-sm text-muted-foreground">Verified batting figures unavailable.</p>}</div></section>
    <section className="min-w-0"><h4 className="mb-3 text-sm font-semibold">Bowling</h4><div className="flex flex-col gap-3">{bowling.length ? bowling.map(item => <div key={`${item.teamName}-${item.playerName}`} className={reportStyles.inset}><p className="font-semibold">{item.playerName}</p><p className="text-xs text-muted-foreground">{item.teamName}</p><p className="mt-2 text-sm"><strong>{item.wickets}/{item.runsConceded}</strong> · Econ {item.economy.toFixed(2)}</p></div>) : <p className="text-sm text-muted-foreground">Verified bowling figures unavailable.</p>}</div></section>
  </CardContent></Card>;
}

function EvidenceDisclosure({ learning }: { learning?: LearningDisclosure }) {
  return <details className="text-sm text-muted-foreground"><summary className={reportStyles.focus}>Model and evidence · {presentEvidence(learning).label}</summary><div className="mt-3 flex flex-col gap-2">
    <p>{learning?.reason || "Historical evidence and rule-based scenario options. No validated numerical forecasts are attached to this report."}</p>
    {learning ? <><p>Status: {learning.status} · Model: {learning.modelVersion || "None"}</p><p>Data cutoff: {learning.cutoff || "Not supplied"}</p><p>Evaluated scope: {learning.evaluatedScope?.join(", ") || "None"}</p></> : null}
  </div></details>;
}

export function GrizzliesMatchReportContent({ report, mode = "interactive", view = "report" }: { report: CricketGrizzliesMatchAnalysisResponse; mode?: "interactive" | "export"; view?: "report" | "game-plan" }) {
  if (view === "game-plan") return report.analysis.coachPlan
    ? <GrizzliesCoachPlan plan={report.analysis.coachPlan} />
    : <Card className="border-red-500/50"><CardContent className="py-8">The reviewed game plan is not available yet. The original match analysis is still available from the schedule.</CardContent></Card>;
  const teams = [report.match.homeTeam, report.match.awayTeam];
  const claim = (items: Claim[] | undefined, team: string) => items?.find(item => item.team === team);
  return <section data-testid="grizzlies-report-frame" className={reportStyles.frame}>
    <div className="flex min-w-0 flex-col gap-8">
      <header className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,0.65fr)] xl:items-center">
        <div><p className="report-brand mb-2 text-sm font-semibold">Grizzlies AI Match Analysis</p><h1 className="text-2xl font-bold leading-tight sm:text-3xl">{report.match.homeTeam} vs {report.match.awayTeam}</h1><p className="mt-3 text-muted-foreground">{report.match.resultText || "Verified result pending"}</p><p className="mt-1 text-sm text-muted-foreground">{formatGrizzliesFixtureDate(report.match.date)}{report.match.venue ? ` · ${report.match.venue}` : ""}</p></div>
        <div className="grid min-w-0 grid-cols-2 gap-3">{formatGrizzliesMatchScores(report.evidence?.innings).map(item => <div key={item.teamName} className={reportStyles.inset}><p className="text-xs text-muted-foreground">{item.teamName}</p><p className="mt-2 text-2xl font-bold tabular-nums">{item.score}</p><p className="text-xs text-muted-foreground">{item.overs}</p></div>)}</div>
      </header>
      <EvidenceDisclosure learning={report.learning} />
      <section className="flex flex-col gap-4"><h2 className="text-2xl font-semibold">Match Summary</h2><div className="grid min-w-0 items-stretch gap-5 lg:grid-cols-2">
        <Card data-report-card className="min-w-0"><CardHeader><CardTitle>The deciding story</CardTitle></CardHeader><CardContent><p className="leading-8">{historicalMatchSummary(report)}</p></CardContent></Card><ScorecardSnapshot report={report} />
      </div></section>
      <section className="flex flex-col gap-4"><div><h2 className="text-2xl font-semibold">AI Insights</h2><p className="mt-1 text-sm text-muted-foreground">Team strengths, risks, and Grizzlies actions</p></div>
        <div className="grid min-w-0 gap-5 lg:grid-cols-2">{teams.map(team => <TeamHero key={team} team={team} strength={claim(report.analysis.strengths, team)} weakness={claim(report.analysis.weaknesses, team)} />)}</div>
        <div className="grid min-w-0 gap-5 lg:grid-cols-2">
          <Card data-report-card className="min-w-0"><CardHeader><CardTitle>Critical Moments</CardTitle></CardHeader><CardContent><p className="leading-7">{report.analysis.criticalMomentNarrative || "A verified critical-moment narrative is not available for this report version."}</p></CardContent></Card>
          <Card data-report-card className="min-w-0"><CardHeader><CardTitle>Turning Points</CardTitle></CardHeader><CardContent><ClaimList items={report.analysis.turningPoints} /></CardContent></Card>
          <Card data-report-card className="min-w-0"><CardHeader><CardTitle>Grizzlies Watch-out</CardTitle></CardHeader><CardContent><ClaimList items={report.analysis.grizzliesWatchOut} /></CardContent></Card>
          <Card data-report-card className="min-w-0"><CardHeader><CardTitle>Grizzlies Game Plan</CardTitle></CardHeader><CardContent><ClaimList items={report.analysis.grizzliesGamePlan} /></CardContent></Card>
        </div>
      </section>
      <GrizzliesTacticalPlan plan={report.analysis.tacticalGamePlan} mode={mode} learning={report.learning} />
      <p className="text-xs text-muted-foreground">Evidence checksum: {report.sourceDataChecksum.slice(0, 12)} · {report.reportStatus === "published" ? "Published report" : "Local report preview"}.</p>
    </div>
  </section>;
}
