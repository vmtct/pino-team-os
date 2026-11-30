/** PAP-1431: explicit guarded Staging-only activation input resolution. No IO. */
import assert from "node:assert/strict";
export const runtimeFlag="TOS_SHIFT_RUNTIME_ADMISSION";
export const runtimeIds=Object.freeze(["TOS_SHIFT_RUNTIME_ACTOR_ID","TOS_SHIFT_RUNTIME_STAFF_ID","TOS_SHIFT_RUNTIME_CENTER_ID","TOS_SHIFT_RUNTIME_CORE_VERSION_ID"]);
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const version=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function resolveShiftRuntimeBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.ho-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging"&&config.vars.BO_UI_ONLY==="enabled","Camera runtime requires guarded Team Staging");
 assert.ok([runtimeFlag,...runtimeIds].every(k=>!Object.hasOwn(config.vars,k)),"Runtime inputs must not be tracked configuration");
 const flag=inputs[runtimeFlag]??"",ids=runtimeIds.map(k=>inputs[k]??"");
 assert.ok(flag===""||flag==="enabled","Invalid runtime activation");
 if(flag===""){
  assert.ok(ids.every(v=>v===""),"Dormant runtime requires no activation inputs");
  return config;
 }
 assert.ok(ids.slice(0,3).every(v=>typeof v==="string"&&uuid7.test(v))&&typeof ids[3]==="string"&&version.test(ids[3]),"Runtime requires exact actor, Staff, Center and Core version");
 assert.ok(new Set(ids.slice(0,3)).size===3&&!ids.slice(0,3).some(v=>v==="00000000-0000-7000-8000-000000000002"),"Runtime requires distinct non-fixture identities");
 assert.ok(config.vars.TOS_CAMERA_M1_REVIEW==="enabled"&&config.vars.TOS_CAMERA_M1_REVIEW_ACTOR_ID===ids[0]&&config.vars.CAMERA_M1_REVIEW_CENTER_ID===ids[2],"Runtime may replace only the existing scoped TOS review");
 return {...config,vars:{...config.vars,TOS_CAMERA_M1_REVIEW:"disabled",[runtimeFlag]:"enabled",...Object.fromEntries(runtimeIds.map((k,i)=>[k,ids[i]]))}};
}
