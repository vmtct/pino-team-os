/** PAP-1431: explicit guarded Staging-only activation input resolution. No IO. */
import assert from "node:assert/strict";
export const runtimeFlag="TOS_SHIFT_RUNTIME_ADMISSION";
export const additionalCenterKey="CAMERA_RUNTIME_ADDITIONAL_CENTER_ID";
export const runtimeIds=Object.freeze(["TOS_SHIFT_RUNTIME_ACTOR_ID","TOS_SHIFT_RUNTIME_STAFF_ID","TOS_SHIFT_RUNTIME_CENTER_ID","TOS_SHIFT_RUNTIME_CORE_VERSION_ID"]);
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const version=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function resolveShiftRuntimeBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.team-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging"&&config.vars.BO_UI_ONLY==="enabled","Camera runtime requires guarded Team Staging");
 assert.ok([runtimeFlag,...runtimeIds,additionalCenterKey].every(k=>!Object.hasOwn(config.vars,k)),"Runtime inputs must not be tracked configuration");
 const flag=inputs[runtimeFlag]??"",ids=runtimeIds.map(k=>inputs[k]??""),additional=inputs[additionalCenterKey]??"";
 assert.ok(flag===""||flag==="enabled","Invalid runtime activation");
 if(flag===""){
  assert.ok(ids.every(v=>v==="")&&additional==="","Dormant runtime requires no activation inputs");
  return config;
 }
 assert.ok(ids.slice(0,3).every(v=>typeof v==="string"&&uuid7.test(v))&&typeof ids[3]==="string"&&version.test(ids[3]),"Runtime requires exact actor, Staff, Center and Core version");
 assert.ok(new Set(ids.slice(0,3)).size===3&&!ids.slice(0,3).some(v=>v==="00000000-0000-7000-8000-000000000002"),"Runtime requires distinct non-fixture identities");
 assert.ok(config.vars.TOS_CAMERA_M1_REVIEW==="enabled"&&config.vars.TOS_CAMERA_M1_REVIEW_ACTOR_ID===ids[0]&&config.vars.CAMERA_M1_REVIEW_CENTER_ID===ids[2],"Runtime may replace only the existing scoped TOS review");
 if(additional!==""){
  const boActor=config.vars.BO_CAMERA_M1_REVIEW_ACTOR_ID;
  assert.ok(inputs.BO_TIMEKEEPING_EVIDENCE_RUNTIME==="enabled"&&config.vars.BO_CAMERA_M1_REVIEW==="enabled"&&typeof boActor==="string"&&uuid7.test(boActor),"Additional Center requires both scoped camera runtimes");
  assert.ok(typeof additional==="string"&&uuid7.test(additional)&&![...ids,boActor,"00000000-0000-7000-8000-000000000002"].includes(additional),"Additional Camera Center must be one distinct non-fixture UUID");
 }
 return {...config,vars:{...config.vars,TOS_CAMERA_M1_REVIEW:"disabled",[runtimeFlag]:"enabled",...Object.fromEntries(runtimeIds.map((k,i)=>[k,ids[i]])),...(additional===""?{}:{[additionalCenterKey]:additional})}};
}

/** Verify exact supplier pin for joint runtime and actual serving metadata. */
export function assertDualCameraSupplierVersion(config,servingVersion){
 if(Object.hasOwn(config.vars,additionalCenterKey))assert.ok(config.vars[runtimeFlag]==="enabled"&&config.vars.BO_TIMEKEEPING_EVIDENCE_RUNTIME==="enabled"&&version.test(servingVersion)&&config.vars.TOS_SHIFT_RUNTIME_CORE_VERSION_ID===servingVersion,"Dual Camera requires exact serving Core version");
}
export function verifyDualCameraDeployment(config,response){
 const bindings=response?.result?.resources?.bindings;
 assert.ok(response?.success===true&&Array.isArray(bindings),"Camera Worker metadata unavailable");
 const rows=name=>bindings.filter(b=>b.name===name);
 if(!Object.hasOwn(config.vars,additionalCenterKey)){
  assert.equal(rows(additionalCenterKey).length,0,"Unexpected additional Camera Center binding");return;
 }
 for(const name of ["APP_ENV","CAMERA_M1_REVIEW_CENTER_ID","BO_CAMERA_M1_REVIEW_ACTOR_ID","TOS_CAMERA_M1_REVIEW_ACTOR_ID","TOS_CAMERA_M1_REVIEW","BO_CAMERA_M1_REVIEW",runtimeFlag,...runtimeIds,additionalCenterKey,"BO_TIMEKEEPING_EVIDENCE_RUNTIME"]){
  const matches=rows(name),expected=config.vars[name];
  assert.ok(typeof expected==="string"&&matches.length===1&&matches[0].type==="plain_text"&&matches[0].text===expected,"Camera runtime binding readback mismatch: "+name);
 }
}
