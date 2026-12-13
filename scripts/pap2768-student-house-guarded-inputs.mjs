/** Optional protected M1B input preparation. NOT wired or enabled until shared host/CI reconciliation. */
import assert from "node:assert/strict";
export const studentHouseReviewFlag="STUDENT_HOUSE_M1_REVIEW";
export const studentHouseReviewIds=Object.freeze(["STUDENT_HOUSE_M1_REVIEW_ACTOR_ID","STUDENT_HOUSE_M1_REVIEW_CENTER_ID"]);
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function resolveStudentHouseReviewBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.ho-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging","Student House review requires guarded Team Staging");
 const keys=[studentHouseReviewFlag,...studentHouseReviewIds];
 assert.ok(keys.every(k=>!Object.hasOwn(config.vars,k)),"Review scope must come from protected inputs");
 const flag=inputs[studentHouseReviewFlag]??"";
 assert.ok(flag===""||flag==="enabled","Invalid review activation");
 const ids=studentHouseReviewIds.map(k=>inputs[k]??"");
 if(ids.some(Boolean)||flag==="enabled")assert.ok(ids.every(v=>typeof v==="string"&&uuid7.test(v)&&!v.startsWith("00000000-0000-7000-8000-000000000"))&&new Set(ids).size===2,"Invalid review actor/center");
 if(flag==="")return config;
 return {...config,vars:{...config.vars,[studentHouseReviewFlag]:"enabled",...Object.fromEntries(studentHouseReviewIds.map((k,i)=>[k,ids[i]]))}};
}
