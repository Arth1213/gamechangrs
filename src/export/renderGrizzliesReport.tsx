import { renderToStaticMarkup } from "react-dom/server";
import { GrizzliesMatchReportContent } from "../components/GrizzliesMatchReportContent";
import type { CricketGrizzliesMatchAnalysisResponse } from "../lib/cricketApi";

export function renderGrizzliesReport(report: CricketGrizzliesMatchAnalysisResponse) {
  return renderToStaticMarkup(<main className="mx-auto max-w-7xl p-4"><GrizzliesMatchReportContent report={report} mode="export" /></main>);
}
