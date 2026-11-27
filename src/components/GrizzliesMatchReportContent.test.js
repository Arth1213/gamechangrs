import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const output = buildSync({entryPoints:[fileURLToPath(new URL('./GrizzliesMatchReportContent.tsx',import.meta.url))],bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',external:['react','react-dom'],loader:{'.css':'empty'},alias:{'@':fileURLToPath(new URL('../',import.meta.url))}});
const compiled={exports:{}};
new Function('require','module','exports',output.outputFiles[0].text)(createRequire(import.meta.url),compiled,compiled.exports);
const fixture=JSON.parse(fs.readFileSync(new URL('../../tests/report-ui/fixture.json',import.meta.url)));
const plan={schemaVersion:1,version:'test',updatedThrough:'2026-10-04',opponent:'Silicon Valley Strikers',headline:'Protect the new ball',boundaryMatch:'Latest full T20',boundarySourceId:'m1',phases:['1-6','7-15','16-20'].map((overs,i)=>({name:['Powerplay','Middle','Death'][i],overs,boundaries:2,legalBalls:12,cue:'Confirm XI.'})),sections:[{title:'Who bowls to whom',cards:[{title:'Test Bowler to Test Batter',trigger:'Powerplay',actions:['Use a short first spell.'],confidence:'Limited',evidence:'Twelve balls.',sourceIds:['m1']}]}],sources:[{id:'m1',label:'Synthetic scorecard',detail:'Synthetic evidence'}],limitations:['Confirm XI.']};
function render(report,view){return renderToStaticMarkup(React.createElement(compiled.exports.GrizzliesMatchReportContent,{report,view}));}

test('game-plan view preserves the reviewed coach plan rather than showing the historical report',()=>{
 const html=render({...fixture,analysis:{...fixture.analysis,coachPlan:plan}},'game-plan');
 assert.match(html,/Who bowls to whom/);
 assert.match(html,/Test Bowler to Test Batter/);
 assert.match(html,/Print \/ Save PDF/);
 assert.doesNotMatch(html,/The deciding story/);
});
test('missing coach plan is explicitly unavailable, not replaced with a different analysis',()=>{
 const html=render(fixture,'game-plan');
 assert.match(html,/reviewed game plan is not available/);
 assert.doesNotMatch(html,/The deciding story|Use a short first spell/);
});
test('historical report uses the reviewed historical summary instead of next-game coaching copy',()=>{
 const report={...fixture,analysisModelVersion:'coach-plan-20260926-v1',matchSummary:'Future opponent advice',analysis:{...fixture.analysis,coachPlan:plan,matchSummary:'Historical innings facts.'}};
 const html=render(report);
 assert.match(html,/Historical innings facts\./);
 assert.doesNotMatch(html,/Future opponent advice/);
});
