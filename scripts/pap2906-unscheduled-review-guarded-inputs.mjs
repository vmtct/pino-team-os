/** Exact QA-only, default-off Team Staging synthetic presentation. No new ACL or write contract. */
import assert from "node:assert/strict";
export const activation="PAP2906_M1_REVIEW_STAGING_ACTIVATE";
export const flag="PAP2906_M1_REVIEW";
export const qa="01a2724a-8c36-7c8f-ad95-d9e3521fff6d";
export function resolveUnscheduledReviewBindings(config,inputs={}){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.team-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging"&&config.vars.BO_UI_ONLY==="enabled","PAP2906 requires guarded Team Staging");
 assert.ok(!Object.hasOwn(config.vars,flag)&&!Object.hasOwn(config.vars,activation)&&!inputs[flag],"PAP2906 flag requires protected activation");
 const value=inputs[activation]??"";
 assert.ok(value===""||value==="1","Invalid PAP2906 activation");
 if(value==="")return config;
 const v=config.vars;
 assert.ok(v.TOS_SHIFT_RUNTIME_ADMISSION==="enabled"&&v.BO_TIMEKEEPING_EVIDENCE_RUNTIME==="enabled"&&v.TOS_CAMERA_M1_REVIEW==="disabled"&&v.BO_CAMERA_M1_REVIEW==="disabled","PAP2906 needs existing authenticated runtime admission");
 assert.ok((v.TOS_SHIFT_RUNTIME_CENTER_ID===qa&&v.CAMERA_M1_REVIEW_CENTER_ID===qa)||v.CAMERA_RUNTIME_ADDITIONAL_CENTER_ID===qa,"PAP2906 exact QA scope is not admitted");
 return {...config,vars:{...v,[flag]:"enabled"}};
}
export function verifyUnscheduledReviewDeployment(config,response){
 const rows=response?.result?.resources?.bindings;
 assert.ok(response?.success===true&&Array.isArray(rows),"PAP2906 Worker metadata unavailable");
 const v=config.vars[flag],matches=rows.filter(b=>b.name===flag);
 assert.ok(rows.every(b=>b.name!==activation),"Unexpected PAP2906 activation binding");
 if(v===undefined){assert.equal(matches.length,0,"Unexpected dormant PAP2906 binding");return;}
 const base={...config,vars:Object.fromEntries(Object.entries(config.vars).filter(([k])=>k!==flag))};
 assert.equal(resolveUnscheduledReviewBindings(base,{[activation]:"1"}).vars[flag],v);
 assert.ok(matches.length===1&&matches[0].type==="plain_text"&&matches[0].text===v,"PAP2906 binding mismatch");
}
