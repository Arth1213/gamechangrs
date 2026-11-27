"use strict";
const {createLearningRepository}=require('./repository');
async function recordFeedback({client,decisionId,actor,category,sourceRef=null,note,idempotencyKey}){
 if(!client)return require('../lib/db').withClient(c=>recordFeedback({client:c,decisionId,actor,category,sourceRef,note,idempotencyKey}));
 if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(actor||'')||!(await client.query('select 1 from public.platform_admin_user where user_id=$1',[actor])).rows.length)throw new Error('unauthorized_feedback_actor');
 if(!['availability','use','correction','commentary'].includes(category)||typeof note!=='string'||!note.trim()||note.length>2000||typeof idempotencyKey!=='string'||!idempotencyKey.trim())throw new Error('invalid_feedback');
 if(category==='correction'&&(typeof sourceRef!=='string'||!sourceRef.trim()))throw new Error('correction_source_reference_required');
 return createLearningRepository(client).appendFeedback({decisionId,author:actor,category,correctionRef:sourceRef,idempotencyKey,payload:{note,reviewCandidate:true}});
}
module.exports={recordFeedback};
