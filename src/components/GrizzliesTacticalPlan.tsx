import { useState } from "react";
import type { CricketTacticalClaim, CricketTacticalGamePlan, LearningDisclosure } from "@/lib/cricketApi";
import { tacticalActionBullets } from "@/lib/grizzliesTacticalPresentation.js";
import { crossLeagueCoverage, presentEvidence, reportStyles, selectTacticalClaims, tacticalOpponents, tacticalSections } from "@/lib/grizzliesReportPresentation.js";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

function DecisionCards({ title, items, learning }: { title: string; items: CricketTacticalClaim[]; learning?: LearningDisclosure }) {
  if (!items.length) return null;
  return <section className="flex flex-col gap-3">
    <h3 className="text-xl font-semibold">{title}</h3>
    <div className="grid gap-4 lg:grid-cols-2">{items.map((item, index) => {
      const bullets = item.bullets?.length ? item.bullets : tacticalActionBullets(item.action);
      // Global invalidation wins; promotion does not validate every rule-based claim.
      const disclosure = learning?.status === "invalidated" ? learning : item.learning;
      return <article key={`${item.title}-${index}`} className="min-w-0">
        <Card className="h-full" data-report-card>
          <CardHeader><CardTitle>{item.title}</CardTitle><div className="flex flex-wrap gap-2 pt-2"><Badge variant="outline">{presentEvidence(disclosure).label}</Badge>{item.classification ? <span className="text-xs text-muted-foreground">{item.classification.replace(/_/g, " ")}</span> : null}</div></CardHeader>
          <CardContent>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-6">{bullets.slice(0, 2).map((bullet, i) => <li key={i}>{bullet}</li>)}</ul>
            {learning?.status !== "invalidated" && item.forecasts?.filter(f=>Number.isFinite(f.value)&&presentEvidence(f.learning).showNumeric).map(f => <p key={f.target} className="mt-3 text-sm font-medium tabular-nums">
              {({over_runs:"Next over · runs",over_wicket:"Next over · wicket probability",over_dot_fraction:"Next over · dot-ball fraction",entry_runs6:"First six balls · runs",entry_dismissed6:"First six balls · dismissal probability"})[f.target]}: {f.target.includes("runs")?f.value.toFixed(1):`${(f.value*100).toFixed(0)}%`} <span className="font-normal text-muted-foreground">· ML estimate</span>
            </p>)}
            <details className="mt-4 text-sm text-muted-foreground">
              <summary className={reportStyles.focus}>Evidence and alternatives</summary>
              <div className="mt-3 flex flex-col gap-3 leading-6">
                <p>Evidence support: {item.confidence || "limited"}. Not a probability of success.</p>
                <p>{item.observation}</p><p>{item.action}</p>
                {bullets.length > 2 ? <ul className="flex list-disc flex-col gap-2 pl-5">{bullets.slice(2).map((b, i) => <li key={i}>{b}</li>)}</ul> : null}
                <p className="break-words text-xs">{item.evidenceRefs.join(" · ")}</p>
              </div>
            </details>
          </CardContent>
        </Card>
      </article>;
    })}</div>
  </section>;
}

function OpponentSections({ plan, opponent, scope, learning }: { plan: CricketTacticalGamePlan; opponent?: string; scope: "interactive" | "shared" | "opponent"; learning?: LearningDisclosure }) {
  const pairs = scope === "shared" ? [] : plan.directMatchups.filter(p => p.team === opponent && p.balls >= 6);
  return <div className="flex min-w-0 flex-col gap-6">
    {tacticalSections.map(([key, title]) => <DecisionCards key={key} title={title} items={selectTacticalClaims(plan[key], opponent, scope)} learning={learning} />)}
    {pairs.length ? <details className={reportStyles.inset}><summary className={reportStyles.focus}>Direct matchup evidence</summary><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><caption className="pb-4 text-left text-muted-foreground">Observed batter runs and bowler-credited dismissals. Small samples are not proven advantages.</caption><thead><tr>{["Batter", "Bowler", "Runs / balls", "Dismissals", "Strike rate", "Evidence support"].map(s => <th key={s} className="p-3 font-medium">{s}</th>)}</tr></thead><tbody>{pairs.map(p => <tr key={`${p.batter}-${p.bowler}`} className="border-t"><td className="p-3">{p.batter}</td><td className="p-3">{p.bowler}</td><td className="p-3">{p.runs} / {p.balls}</td><td className="p-3">{p.wickets}</td><td className="p-3">{p.strikeRate}</td><td className="p-3">{p.confidence}</td></tr>)}</tbody></table></div></details> : null}
  </div>;
}

export function GrizzliesTacticalPlan({ plan, mode = "interactive", learning }: { plan?: CricketTacticalGamePlan; mode?: "interactive" | "export"; learning?: LearningDisclosure }) {
  const teams = tacticalOpponents(plan);
  const [selected, setSelected] = useState<string>();
  if (!plan) return null;
  const history = plan.crossLeagueEvidence;
  const coverage = crossLeagueCoverage(history);
  const opponent = selected && teams.includes(selected) ? selected : teams[0];
  return <section className="flex min-w-0 flex-col gap-6" aria-label="Grizzlies tactical game plan">
    <Separator />
    <div><h2 className="text-2xl font-bold">Grizzlies: decisions for the next game</h2><p className="mt-2 text-sm text-muted-foreground">Player. Situation. Action. · MiLC 2025 + 2026{history?.playerCount ? " + separate cross-league observations" : ""} · {plan.asOfDate}</p><p className="mt-2 text-sm text-muted-foreground">Confirm the XI and bowling availability. Small samples—not guaranteed advantages.</p></div>
    {history && coverage.length > 0 ? <details className={reportStyles.inset}>
      <summary className={reportStyles.focus}>Cross-league coverage · {history.playerCount} Grizzlies players</summary>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">Partial history before {history.cutoff}. Each role is one batting innings or bowling spell—not a separate match. Only verified 20-over phases and starting windows support the supplementary cards. Other formats remain background; none of these records train the model.</p>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm">
        <caption className="sr-only">Grizzlies cross-league source coverage</caption>
        <thead><tr>{["Player", "Sources", "T20 roles", "Other-format roles"].map(label => <th key={label} className="px-2 py-3 font-medium">{label}</th>)}</tr></thead>
        <tbody>{coverage.map(player => <tr key={player.playerKey} className="border-t">
          <td className="px-2 py-3 font-medium">{player.name}</td><td className="px-2 py-3 text-muted-foreground">{player.leagues.join(", ")}</td>
          <td className="px-2 py-3 tabular-nums">{player.t20Roles}</td><td className="px-2 py-3 tabular-nums">{player.otherRoles}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="mt-3 break-all text-xs text-muted-foreground">Evidence SHA-256: {history.evidenceHash}</p>
    </details> : null}
    <details className="text-sm text-muted-foreground"><summary className={reportStyles.focus}>Partnership definition</summary><p className="mt-3 leading-6">{plan.partnershipDefinition}</p></details>
    {mode === "interactive" ? <>
      {teams.length ? <ToggleGroup type="single" variant="outline" value={opponent} onValueChange={value => { if (value) setSelected(value); }} className="flex-wrap justify-start gap-2" aria-label="Choose opposition">{teams.map(team => <ToggleGroupItem key={team} value={team} className="h-auto min-h-10 max-w-full whitespace-normal py-2">Against {team}</ToggleGroupItem>)}</ToggleGroup> : null}
      <OpponentSections plan={plan} opponent={opponent} scope="interactive" learning={learning} />
    </> : <>
      {teams.map(team => <section key={team} className="flex min-w-0 flex-col gap-4"><h3 className="text-xl font-semibold">Against {team}</h3><OpponentSections plan={plan} opponent={team} scope="opponent" learning={learning} /></section>)}
      <OpponentSections plan={plan} scope="shared" learning={learning} />
    </>}
    <details className={reportStyles.inset}><summary className={reportStyles.focus}>Scope and limitations · {plan.sourceMatchIds.length} source matches checked</summary><ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-sm text-muted-foreground">{plan.limitations.map(s => <li key={s}>{s}</li>)}</ul></details>
  </section>;
}
