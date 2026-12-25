/** PAP-1432: explicit, default-off guarded BO evidence activation. No IO. */
import assert from "node:assert/strict";
import {additionalCenterKey} from "./pap1431-shift-guarded-inputs.mjs";
export const boEvidenceFlag="BO_TIMEKEEPING_EVIDENCE_RUNTIME";
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const fixture="00000000-0000-7000-8000-000000000002";
export function resolveBoEvidenceRuntimeBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.team-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging"&&config.vars.BO_UI_ONLY==="enabled","BO evidence requires guarded Team Staging");
 assert.ok(!Object.hasOwn(config.vars,boEvidenceFlag),"BO runtime flag must come from guarded input");
 const flag=inputs[boEvidenceFlag]??"",additional=inputs[additionalCenterKey]??"";
 assert.equal(config.vars[additionalCenterKey]??"",additional,"Additional Camera Center must come from guarded TOS resolution");
 if(additional!=="")assert.ok(flag==="enabled"&&config.vars.TOS_SHIFT_RUNTIME_ADMISSION==="enabled"&&typeof additional==="string"&&uuid7.test(additional)&&![fixture,config.vars.CAMERA_M1_REVIEW_CENTER_ID,config.vars.BO_CAMERA_M1_REVIEW_ACTOR_ID,config.vars.TOS_SHIFT_RUNTIME_ACTOR_ID,config.vars.TOS_SHIFT_RUNTIME_STAFF_ID].includes(additional),"Additional Center requires exact joint runtime scope");
 assert.ok(flag===""||flag==="enabled","Invalid BO evidence activation");
 if(flag==="")return config;
 const actor=config.vars.BO_CAMERA_M1_REVIEW_ACTOR_ID,center=config.vars.CAMERA_M1_REVIEW_CENTER_ID;
 assert.ok(config.vars.BO_CAMERA_M1_REVIEW==="enabled"&&[actor,center].every(v=>typeof v==="string"&&uuid7.test(v)&&v!==fixture)&&actor!==center,"Runtime may replace only exact scoped BO review");
 return {...config,vars:{...config.vars,BO_CAMERA_M1_REVIEW:"disabled",[boEvidenceFlag]:"enabled"}};
}
