import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, ShieldAlert } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { CricketGrizzliesMatchAnalysisResponse, fetchGrizzliesMatchAnalysis } from "@/lib/cricketApi";
import { GrizzliesMatchReportContent } from "@/components/GrizzliesMatchReportContent";

export default function AnalyticsGrizzliesMatchReport() {
  const { session } = useAuth();
  const { matchId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const showCoachPlan = searchParams.get("view") === "game-plan";
  const [report, setReport] = useState<CricketGrizzliesMatchAnalysisResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!session?.access_token || !matchId) return;
    const controller = new AbortController();
    fetchGrizzliesMatchAnalysis(session.access_token, matchId, controller.signal).then(setReport).catch((reason) => setError(reason.message));
    return () => controller.abort();
  }, [matchId, session?.access_token]);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="container flex flex-col gap-6 pb-16 pt-28">
        <Button asChild variant="outline" className="self-start">
          <Link to="/analytics/grizzlies/2026?tab=analysis"><ArrowLeft className="mr-2 h-4 w-4" />Back to Grizzlies 2026 Analytics</Link>
        </Button>
        {!report && !error ? <Card><CardContent className="flex gap-3 py-8 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading verified match analysis…</CardContent></Card> : null}
        {error ? <Card className="border-red-500/50"><CardContent className="flex gap-3 py-8 text-muted-foreground"><ShieldAlert className="h-4 w-4 text-red-400" />{error}</CardContent></Card> : null}
        {report ? <GrizzliesMatchReportContent report={report} view={showCoachPlan ? "game-plan" : "report"} /> : null}
      </main>
      <Footer />
    </div>
  );
}
