'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {adaptSource,coverage}=require('./cross-league-source-adapters.cjs');
const {indexHistory,historyView}=require('./cross-league-role-index.cjs');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function buildHistory({manifest,roots,roster,identities,asOfDate}){
 const scopedRoster=manifest.cohortTeams?{...roster,teams:roster.teams.filter(team=>manifest.cohortTeams.includes(team.name))}:roster;
 const all=[],sources=[];
 for(const source of manifest.sources){
  assert(roots[source.root]&&!path.isAbsolute(source.file)&&!source.file.split('/').includes('..'),'invalid_source_path');
  const bytes=fs.readFileSync(path.join(roots[source.root],source.file));
  assert.equal(hash(bytes),source.sha256,'source_hash_mismatch '+source.file);
  const data=JSON.parse(bytes);
  const rows=adaptSource(source.adapter,data,{file:path.basename(source.file),sha256:source.sha256},source.options);
  assert(rows.length>0,'empty_source '+source.file);
  sources.push({...source,roleRows:rows.length,limitations:data.limitations??data.caveats??[]});
  all.push(...rows);
 }
 const cohort=coverage(scopedRoster,[],{records:[],excluded:[],nonAppearances:[]});
 const cohortKeys=new Set(cohort.map(x=>x.playerKey));
 const reviewed=identities.reviewed.filter(x=>x.status==='reviewed'&&cohortKeys.has(x.canonicalKey)).map(x=>x.canonicalKey);
 const index=indexHistory(all,reviewed);
 const dated={records:index.records.filter(x=>x.date<asOfDate),excluded:index.excluded.filter(x=>x.date<asOfDate),nonAppearances:index.nonAppearances.filter(x=>x.date<asOfDate)};
 return {schemaVersion:1,asOfDate,index,history:historyView(index.records,asOfDate),coverage:coverage(scopedRoster,reviewed,dated),sources,
  lineage:{manifest:hash(JSON.stringify(manifest)),roster:hash(JSON.stringify(roster)),identities:hash(JSON.stringify(identities))},
  notYetIndexed:manifest.notYetIndexed??[],productionImported:false,trainingReady:false,
  caveats:['Role-level reconciliation is not complete innings context or permission to train a model.',
   'Historical as-of views exclude the same date and later dates; they are retrospective, not proof data was available at forecast time.',
   'Competition labels and allocations remain separate; no calibrated cross-league equivalence is assumed.',
   'This partial source index does not establish complete career coverage or improved predictions.']};
}
if(require.main===module){
 const [legacy,workspace,output,mode='verify',asOfDate='2026-09-22',manifestFile=path.join(__dirname,'cross-league-source-manifest.json')]=process.argv.slice(2);
 assert(legacy&&workspace&&output&&['write','verify'].includes(mode),'usage: node build-cross-league-history.cjs LEGACY_DIR EVIDENCE_DIR OUTPUT write|verify [AS_OF_DATE] [MANIFEST_FILE]');
 const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
 const result=buildHistory({manifest:read(manifestFile),
  roots:{legacy,workspace},roster:read(path.join(__dirname,'milc-bay-roster-20260922.json')),
  identities:read(path.join(__dirname,'../../bay-area-u15/config/t20-learning-identities.json')),asOfDate});
 const bytes=JSON.stringify(result,null,2)+'\n';
 if(mode==='write'){fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,bytes,{flag:'wx'});}
 else assert.equal(fs.readFileSync(output,'utf8'),bytes,'saved_output_mismatch');
 console.log(JSON.stringify({mode,sha256:hash(bytes),sources:result.sources.length,acceptedRoles:result.index.records.length,
  excludedRoles:result.index.excluded.length,DNB:result.index.nonAppearances.length,duplicates:result.index.duplicateCount,
  playersInScope:result.coverage.length,playersWithEvidence:result.coverage.filter(x=>x.acceptedRoles>0).length,
  historyStrata:result.history.length},null,2));
}
module.exports={buildHistory};
