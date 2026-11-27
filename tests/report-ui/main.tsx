import { createRoot } from "react-dom/client";
import { GrizzliesMatchReportContent } from "../../src/components/GrizzliesMatchReportContent";
import "../../src/index.css";
import report from "./fixture.json";
import type {CricketGrizzliesMatchAnalysisResponse, LearningDisclosure} from "../../src/lib/cricketApi";
const shown:CricketGrizzliesMatchAnalysisResponse=structuredClone(report);
const status=new URLSearchParams(location.search).get('learning');
if (new URLSearchParams(location.search).has('crossLeague') && shown.analysis.tacticalGamePlan) {
  Object.assign(shown.analysis.tacticalGamePlan, { crossLeagueEvidence: {
    version: 1, cutoff: "2026-09-22", acceptedRoles: 9, playerCount: 2, evidenceHash: "synthetic-qa-only", trainingReady: false,
    strata: [
      { playerKey: "sahil", name: "Sahil Garg", league: "NCCA", allocatedOvers: 20, matches: 4 },
      { playerKey: "sahil", name: "Sahil Garg", league: "NCCA", allocatedOvers: 45, matches: 2 },
      { playerKey: "ayan", name: "Ayan Desai", league: "SCCA", allocatedOvers: 20, matches: 3 },
    ],
  } });
}
if(status&&shown.analysis.tacticalGamePlan){
 const learning:LearningDisclosure={status:status==='invalidated'?'invalidated':'promoted',modelVersion:'synthetic-qa-only',cutoff:'2026-09-01',evaluatedScope:['middle'],phase:'middle',calibrated:false,target:'over_runs'};
 shown.learning=status==='invalidated'?learning:undefined;
 shown.analysis.tacticalGamePlan.bowlingPlan.unshift({title:'Synthetic forecast option',action:'Local test only.',observation:'Synthetic data, not a real player recommendation.',evidenceRefs:['synthetic'],learning,
 forecasts:[{target:'over_runs',value:7.2,learning,artifactHash:'synthetic'},{target:'over_wicket',value:.23,learning:{...learning,status:'shadow',target:'over_wicket'},artifactHash:'synthetic'}]});
}
createRoot(document.getElementById("root")!).render(
  <main className="mx-auto max-w-7xl p-4"><GrizzliesMatchReportContent report={shown} /></main>
);
