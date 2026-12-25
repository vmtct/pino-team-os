/** PAP-2451 — private guarded Staging input contract. No IO or activation.
 * Call only after the existing guarded workflow has admitted the base config.
 * Input values must come from protected Staging configuration, never request data.
 */
import assert from "node:assert/strict";
export const checklistFlag="CHECKLIST_M1_REVIEW";
export const checklistIds=Object.freeze(["CHECKLIST_M1_REVIEW_CENTER_ID","BO_CHECKLIST_M1_REVIEW_ACTOR_ID","TOS_CHECKLIST_M1_REVIEW_ACTOR_ID"]);
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function resolveChecklistReviewBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.team-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging"&&config.vars.BO_UI_ONLY==="enabled","Checklist review requires guarded Team Staging");
 assert.ok([checklistFlag,...checklistIds].every(k=>!Object.hasOwn(config.vars,k)),"Checklist review inputs must not be tracked configuration");
 const flag=inputs[checklistFlag]??"";
 assert.ok(flag===""||flag==="enabled","Invalid Checklist review activation");
 const ids=checklistIds.map(k=>inputs[k]??"");
 if(ids.some(v=>v!=="")||flag==="enabled"){
  assert.ok(ids.every(v=>typeof v==="string"&&v.length===36&&uuid7.test(v)),"Checklist review requires three valid UUIDv7 inputs");
  assert.ok(new Set(ids).size===3&&ids[0]!=="00000000-0000-7000-8000-000000000002","Checklist review requires distinct non-fixture scope");
 }
 if(flag==="")return config;
 return {...config,vars:{...config.vars,[checklistFlag]:"enabled",...Object.fromEntries(checklistIds.map((k,i)=>[k,ids[i]]))}};
}
