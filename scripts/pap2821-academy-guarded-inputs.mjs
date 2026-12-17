/** PAP-2821: protected Staging input only; no production/pilot admission or business writes. */
import assert from "node:assert/strict";
export const academyFlag="PAP2821_ACADEMY_M1B";
export const academyIds=Object.freeze(["PAP2821_ACADEMY_QA_ACTOR_ID","PAP2821_ACADEMY_QA_STAFF_ID","PAP2821_ACADEMY_QA_CENTER_ID"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const valid=ids=>ids.every(v=>typeof v==="string"&&uuid.test(v)&&!v.startsWith("00000000-"))&&new Set(ids).size===ids.length;
export function resolveAcademyReviewBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.ho-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging","Academy requires guarded Team Staging");
 assert.ok([academyFlag,...academyIds].every(k=>!Object.hasOwn(config.vars,k)),"Academy review scope must come from protected inputs");
 const flag=inputs[academyFlag]??"";
 assert.ok(flag===""||flag==="native-qa-review","Invalid Academy review activation");
 const ids=academyIds.map(k=>inputs[k]??"");
 if(flag||ids.some(Boolean))assert.ok(valid(ids),"Invalid Academy QA scope");
 if(!flag)return config;
 return {...config,vars:{...config.vars,[academyFlag]:flag,...Object.fromEntries(academyIds.map((k,i)=>[k,ids[i]]))}};
}
