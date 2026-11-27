"use strict";
const {createHash}=require("node:crypto");
const NORMALIZER_VERSION="t20-source-v1";
const FEATURE_VERSION="t20-features-v1";
const FEATURE_NAMES=Object.freeze(["innings2","phasePowerplay","phaseMiddle","phaseDeath","score","wickets","ballsRemaining","runsRequired","requiredRate","priorDotStreak","strikerBalls","nonStrikerBalls","candidateBallsBowled","candidateOversRemaining","priorPlayerBalls","priorPlayerRunsPerBall","priorPlayerWicketsPerBall","priorPlayerDotFraction","priorOpponentBalls","priorOpponentRunsPerBall"]);
const TARGETS=Object.freeze(["over_runs","over_wicket","over_dot_fraction","entry_runs6","entry_dismissed6"]);
function canonicalJson(value) {
 if(Array.isArray(value))return `[${value.map(canonicalJson).join(",")}]`;
 if(value&&typeof value==="object")return `{${Object.keys(value).sort().map(k=>`${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
 if(value===undefined||typeof value==="number"&&!Number.isFinite(value))throw new Error("invalid_canonical_value");
 return JSON.stringify(value);
}
const contentHash=value=>createHash("sha256").update(canonicalJson(value)).digest("hex");
function validDate(value) {return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
const verifiedKey=key=>typeof key==="string"&&key.length>0&&!key.startsWith("unresolved:");
module.exports={NORMALIZER_VERSION,FEATURE_VERSION,FEATURE_NAMES,TARGETS,canonicalJson,contentHash,validDate,verifiedKey};
