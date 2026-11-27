"use strict";
const {canonicalJson}=require("./contracts");
const text=(v,label)=>{if(typeof v!=="string"||!v.trim()||v.length>2000)throw new Error(`invalid_${label}`);return v;};
const object=(v,label)=>{if(!v||typeof v!=="object"||Array.isArray(v))throw new Error(`invalid_${label}`);canonicalJson(v);return v;};
const hash=v=>{if(!/^[a-f0-9]{64}$/.test(v||""))throw new Error("invalid_snapshot_hash");return v;};
const uuid=v=>{if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v||""))throw new Error("invalid_decision_id");return v;};
const choice=(v,values)=>{if(!values.includes(v))throw new Error("invalid_ledger_enum");return v;};
function createLearningRepository(client){
 async function insert(table,keyCols,values){
  const cols=Object.keys(values),args=Object.values(values).map(v=>v&&typeof v==="object"?JSON.stringify(v):v);
  const result=await client.query(`insert into public.${table} (${cols.join(",")}) values (${cols.map((_,i)=>`$${i+1}`).join(",")}) on conflict (${keyCols.join(",")}) do nothing returning *`,args);
  const row=result.rows[0]||(await client.query(`select * from public.${table} where ${keyCols.map((k,i)=>`${k}=$${i+1}`).join(" and ")}`,keyCols.map(k=>values[k]))).rows[0];
  if(!row)throw new Error("immutable_record_not_visible");
  for(const key of cols){let actual=row[key],expected=values[key];if(actual instanceof Date)actual=actual.toISOString();if(key==="source_available_at"&&expected)expected=new Date(expected).toISOString();if(key==="report_id")actual=Number(actual);
   if(canonicalJson(actual)!==canonicalJson(expected))throw new Error("immutable_record_conflict");
  }return row;
 }
 return {
  putSnapshot:({hash:h,manifest})=>insert("t20_learning_snapshot",["hash"],{hash:hash(h),manifest:object(manifest,"manifest")}),
  putRun:({runKey,snapshotHash,payload})=>insert("t20_model_run",["run_key"],{run_key:text(runKey,"run_key"),snapshot_hash:hash(snapshotHash),payload:object(payload,"run")}),
  appendDecision:({decisionKey,reportId,snapshotHash,runKey=null,payload})=>{if(!Number.isSafeInteger(Number(reportId))||Number(reportId)<=0)throw new Error("invalid_report_id");return insert("t20_decision",["decision_key"],{decision_key:text(decisionKey,"decision_key"),report_id:Number(reportId),snapshot_hash:hash(snapshotHash),run_key:runKey==null?null:text(runKey,"run_key"),payload:object(payload,"decision")});},
  appendOutcome:({decisionId,sourceRevision,status,payload,sourceAvailableAt=null})=>{if(sourceAvailableAt!=null&&!Number.isFinite(Date.parse(sourceAvailableAt)))throw new Error("invalid_source_available_at");return insert("t20_outcome",["decision_id","source_revision"],{decision_id:uuid(decisionId),source_revision:text(sourceRevision,"source_revision"),status:choice(status,["unobserved","not_used","unavailable","observed"]),payload:object(payload,"outcome"),source_available_at:sourceAvailableAt});},
  appendFeedback:({idempotencyKey,decisionId,author,category,correctionRef=null,payload})=>insert("t20_feedback",["idempotency_key"],{idempotency_key:text(idempotencyKey,"feedback_key"),decision_id:uuid(decisionId),author:text(author,"author"),category:choice(category,["availability","use","correction","commentary"]),correction_ref:correctionRef==null?null:text(correctionRef,"correction_ref"),payload:object(payload,"feedback")}),
  appendRunEvent:({eventKey,runKey,kind,payload})=>insert("t20_model_run_event",["event_key"],{event_key:text(eventKey,"event_key"),run_key:text(runKey,"run_key"),kind:choice(kind,["evaluated","promoted","invalidated","rolled_back","retired"]),payload:object(payload,"event")}),
  getCurrentOutcome:async decisionId=>(await client.query("select * from public.t20_outcome where decision_id=$1 order by coalesce(source_available_at,created_at) desc,id desc limit 1",[uuid(decisionId)])).rows[0]||null,
 };
}
module.exports={createLearningRepository};
