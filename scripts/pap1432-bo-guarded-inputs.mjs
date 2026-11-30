/** PAP-1432: explicit, default-off guarded BO evidence activation. No IO. */
import assert from "node:assert/strict";
export const boEvidenceFlag="BO_TIMEKEEPING_EVIDENCE_RUNTIME";
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const fixture="00000000-0000-7000-8000-000000000002";
export function resolveBoEvidenceRuntimeBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.ho-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging"&&config.vars.BO_UI_ONLY==="enabled","BO evidence requires guarded Team Staging");
 assert.ok(!Object.hasOwn(config.vars,boEvidenceFlag),"BO runtime flag must come from guarded input");
 const flag=inputs[boEvidenceFlag]??"";
 assert.ok(flag===""||flag==="enabled","Invalid BO evidence activation");
 if(flag==="")return config;
 const actor=config.vars.BO_CAMERA_M1_REVIEW_ACTOR_ID,center=config.vars.CAMERA_M1_REVIEW_CENTER_ID;
 assert.ok(config.vars.BO_CAMERA_M1_REVIEW==="enabled"&&[actor,center].every(v=>typeof v==="string"&&uuid7.test(v)&&v!==fixture)&&actor!==center,"Runtime may replace only exact scoped BO review");
 return {...config,vars:{...config.vars,BO_CAMERA_M1_REVIEW:"disabled",[boEvidenceFlag]:"enabled"}};
}
