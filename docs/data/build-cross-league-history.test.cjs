'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {buildHistory}=require('./build-cross-league-history.cjs');
const sourceData={player:'One',ccPlayerId:'1',competition:'T20',matches:[{url:'https://cricclubs.com/NCCA/results/a',date:'2026-01-01',runs:9,sourceBallsFaced:7}]};
const roster={teams:[{name:'Team',players:[['One','1'],['Two','2']]}],u19ExcludedAccountIds:[],explicitCollectionExceptions:[]};
const identities={reviewed:[{canonicalKey:'cricclubs:account:1',status:'reviewed'}]};
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'cross-league-test-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const bytes=JSON.stringify(sourceData);fs.writeFileSync(path.join(root,'source.json'),bytes);
 return {roots:{local:root},roster:structuredClone(roster),identities:structuredClone(identities),asOfDate:'2026-01-02',manifest:{sources:[{root:'local',file:'source.json',adapter:'harish',options:{allocatedOvers:20,artifactValidated:true},sha256:crypto.createHash('sha256').update(bytes).digest('hex')}],notYetIndexed:[]}};
}
test('build produces role history and whole-cohort gaps without writing sources',t=>{
 const args=fixture(t),before=fs.readFileSync(path.join(args.roots.local,'source.json'),'utf8');
 const x=buildHistory(args);
 assert.equal(x.index.records.length,1);assert.equal(x.history[0].runs,9);assert.equal(x.coverage.length,2);
 assert.equal(x.coverage[1].status,'identity_review_needed');assert.equal(x.productionImported,false);
 assert.equal(fs.readFileSync(path.join(args.roots.local,'source.json'),'utf8'),before);
});
test('changed source bytes stop build instead of inheriting old verification',t=>{
 const args=fixture(t);fs.appendFileSync(path.join(args.roots.local,'source.json'),' ');
 assert.throws(()=>buildHistory(args),/source_hash_mismatch/);
});
test('unreviewed source identity cannot enter cohort history',t=>{
 const args=fixture(t);args.identities.reviewed[0].status='candidate';
 const x=buildHistory(args);assert.equal(x.index.records.length,0);assert.equal(x.index.excluded.length,1);
});
test('as-of coverage cannot leak same-day source rows',t=>{
 const args=fixture(t);args.asOfDate='2026-01-01';
 const x=buildHistory(args);assert.equal(x.history.length,0);assert.equal(x.coverage[0].acceptedRoles,0);
 assert.equal(x.index.records.length,1);
});
test('explicit team scope excludes other teams even when their identities and history are valid',t=>{
 const args=fixture(t);
 args.roster.teams=[{name:'San Ramon Grizzlies',players:[['Two','2']]},{name:'Other team',players:[['One','1']]}];
 args.manifest.cohortTeams=['San Ramon Grizzlies'];
 const x=buildHistory(args);
 assert.equal(x.coverage.length,1);assert.equal(x.coverage[0].name,'Two');
 assert.equal(x.index.records.length,0);assert.equal(x.index.excluded.length,1);
});
test('CLI accepts a pinned alternate manifest without replacing the original manifest',t=>{
 const args=fixture(t),manifest=path.join(args.roots.local,'manifest.json'),output=path.join(args.roots.local,'history.json');
 args.manifest.sources[0].root='legacy';
 fs.writeFileSync(manifest,JSON.stringify(args.manifest));
 const result=require('node:child_process').spawnSync(process.execPath,[path.join(__dirname,'build-cross-league-history.cjs'),args.roots.local,args.roots.local,output,'write','2026-01-02',manifest],{encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
 const saved=JSON.parse(fs.readFileSync(output,'utf8'));
 assert.equal(saved.sources.length,1);assert.equal(saved.sources[0].file,'source.json');
});
