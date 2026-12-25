/** PAP-2768 protected Staging inputs only; no tracked or Production review config. */
import assert from "node:assert/strict";
export const studentHouseReviewFlag="STUDENT_HOUSE_M1_REVIEW";
export const studentHouseReviewIds=Object.freeze(["STUDENT_HOUSE_M1_REVIEW_ACTOR_ID","STUDENT_HOUSE_M1_REVIEW_CENTER_ID"]);
export const studentHouseNativeIds=Object.freeze([...studentHouseReviewIds,"STUDENT_HOUSE_M1_REVIEW_STUDENT_PROFILE_ID","STUDENT_HOUSE_M1_REVIEW_SELF_ID"]);
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const valid=ids=>ids.every(v=>typeof v==="string"&&uuid7.test(v)&&!v.startsWith("00000000-0000-7000-8000-000000000"))&&new Set(ids).size===ids.length;
export function resolveStudentHouseReviewBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.team-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging","Student House review requires guarded Team Staging");
 const keys=[studentHouseReviewFlag,...studentHouseNativeIds];
 assert.ok(keys.every(k=>!Object.hasOwn(config.vars,k)),"Review scope must come from protected inputs");
 const flag=inputs[studentHouseReviewFlag]??"";
 assert.ok(["","enabled","native-async"].includes(flag),"Invalid review activation");
 const legacy=studentHouseReviewIds.map(k=>inputs[k]??"");
 const native=studentHouseNativeIds.map(k=>inputs[k]??"");
 if(flag==="native-async")assert.ok(valid(native),"Invalid native review fixture scope");
 else if(native.slice(2).some(Boolean))assert.ok(flag===""&&valid(native),"Native fixture pins require disabled or native-async mode");
 else if(legacy.some(Boolean)||flag==="enabled")assert.ok(valid(legacy),"Invalid review actor/center");
 if(flag==="")return config;
 const names=flag==="native-async"?studentHouseNativeIds:studentHouseReviewIds;
 return {...config,vars:{...config.vars,[studentHouseReviewFlag]:flag,...Object.fromEntries(names.map(k=>[k,inputs[k]]))}};
}
