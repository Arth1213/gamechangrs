import { createRoot } from "react-dom/client";
import { GrizzliesMatchReportContent } from "../../src/components/GrizzliesMatchReportContent";
import "../../src/index.css";
import report from "./fixture.json";
createRoot(document.getElementById("root")!).render(
  <main className="mx-auto max-w-7xl p-4"><GrizzliesMatchReportContent report={report} /></main>
);
