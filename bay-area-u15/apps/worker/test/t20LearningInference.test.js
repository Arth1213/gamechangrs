"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const {predictTarget,validateArtifact,validatedForecast}=require('../src/learning/inference');
const {eligibleCandidates}=require('../src/learning/eligibility');
const golden=require('../../../ml/tests/fixtures/parity.json');
for(const g of golden.targets)for(const row of g.rows)test(`Python/Node parity ${row.id}`,()=>assert.ok(Math.abs(predictTarget(g.artifact,row.features).value-row.expected)<1e-8));
test('reject malformed, unknown, nonfinite and oversized coefficient artifacts',()=>{
 const a=golden.targets[0].artifact;
 for(const bad of [{...a,unknown:1},{...a,scale:[0,...a.scale.slice(1)]},{...a,coef:[NaN,...a.coef.slice(1)]},{...a,featureNames:['madeUp']},{...a,target:'unknown'}])assert.throws(()=>validateArtifact(bad),/artifact/);
 assert.throws(()=>predictTarget(a,{score:Infinity}),/nonfinite/);
});
test('cannot allocate unavailable exhausted partial-quota or consecutive bowlers',()=>{
 const r=eligibleCandidates({kind:'bowler',state:{lastBowlerId:'b',availabilityConfirmed:true},players:[{id:'a',available:true,ballsBowled:24},{id:'b',available:true,ballsBowled:6},{id:'c',available:false,ballsBowled:0},{id:'d',available:true,ballsBowled:6},{id:'e',available:true,ballsBowled:19}]});
 assert.deepEqual(r.eligible.map(p=>p.id),['d']);assert.equal(r.exclusions.length,4);
});
test('unknown roster/workload is conditional, while out/batting cannot enter',()=>{
 const r=eligibleCandidates({kind:'batter',state:{availabilityConfirmed:false},players:[{id:'x',available:null,status:'unbatted'},{id:'y',available:true,status:'out'},{id:'z',available:true,status:'batting'}]});
 assert.equal(r.eligible.length,0);assert.deepEqual(r.conditional.map(p=>p.id),['x']);
 const b=eligibleCandidates({kind:'bowler',state:{availabilityConfirmed:true},players:[{id:'x',available:true,ballsBowled:null}]});assert.equal(b.conditional.length,1);
});
test('invalid artifact and unsupported contextual state select honest fallback',()=>{
 const a=golden.targets[0].artifact;
 const selection={artifact:a,phaseScope:['middle'],calibrated:false,valid:true,promoted:true,support:Object.fromEntries(a.featureNames.map(k=>[k,[0,100]]))};
 const context={innings2:0,phasePowerplay:0,phaseMiddle:1,phaseDeath:0,score:10,wickets:1,ballsRemaining:60,candidateBallsBowled:6,candidateOversRemaining:3};
 assert.equal(validatedForecast({selection,phase:'death',features:{score:10}}).status,'fallback');
 assert.equal(validatedForecast({selection,phase:'middle',features:{score:1000}}).status,'fallback');
 assert.equal(validatedForecast({selection:{...selection,valid:false},phase:'middle',features:{}}).status,'fallback');
 assert.equal(validatedForecast({selection,phase:'middle',features:{score:10}}).status,'fallback');
 assert.equal(validatedForecast({selection,phase:'middle',features:context}).status,'estimate');
 for(const patch of [{ballsRemaining:83},{ballsRemaining:83.5},{ballsRemaining:0},{wickets:10},{innings2:1,runsRequired:0,requiredRate:0}])assert.equal(validatedForecast({selection,phase:'middle',features:{...context,...patch}}).status,'fallback',JSON.stringify(patch));
});
