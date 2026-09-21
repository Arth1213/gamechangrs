"use strict";
function resolveIdentity(player={},mappings=[]) {
 const parts=[player.sourceSystem,player.league,player.sourceId];
 if(parts.some(v=>v==null||String(v).trim()==="")||/^(synthetic|unknown|unresolved):/i.test(String(player.sourceId)))return {key:null,basis:"unresolved"};
 const key=parts.map(v=>String(v).trim()).join(":");
 const reviewed=mappings.filter(m=>m.status==="reviewed"&&m.sourceKeys?.includes(key));
 if(reviewed.length>1)throw new Error("ambiguous_identity_mapping");
 if(reviewed.length){const m=reviewed[0];if(!m.canonicalKey||!m.reviewedBy||!m.evidenceRefs?.length)throw new Error("identity_provenance_missing");return {key:m.canonicalKey,basis:"reviewed"};}
 return {key,basis:"source"};
}
module.exports={resolveIdentity};
