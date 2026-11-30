import test from "node:test";
import assert from "node:assert/strict";
import {configuredShiftRuntimeProof,shiftRuntimeProps,type ShiftRuntimeEnv} from "./pap1431-shift-runtime-admission";
import {resolveTosVNextHomeShiftEntry} from "./tos-vnext-canonical-entry";
const actorId="01912345-6789-7abc-8def-0123456789ab",staffId="01912345-6789-7abc-8def-0123456789ac",centerId="01912345-6789-7abc-8def-0123456789ad";
const env:ShiftRuntimeEnv={APP_ENV:"staging",TOS_SHIFT_RUNTIME_ADMISSION:"enabled",TOS_SHIFT_RUNTIME_ACTOR_ID:actorId,TOS_SHIFT_RUNTIME_STAFF_ID:staffId,TOS_SHIFT_RUNTIME_CENTER_ID:centerId};
const actor={userId:actorId,staffMemberId:staffId,founderMode:false,centers:[{id:centerId}]};
const url=new URL("https://tos.staging.pinohouse.art/tos/shift/today?centerId="+centerId);
const entry=resolveTosVNextHomeShiftEntry(url.pathname,{centerId})!;
const input={url,env,actor,entry,providerAdmitted:true as const};
test("exact separately admitted synthetic Staff and explicit Center only",()=>{
 const proof=configuredShiftRuntimeProof(input);assert.deepEqual(proof,{actorId,staffId,centerId});assert(Object.isFrozen(proof));
 assert.deepEqual(shiftRuntimeProps(proof,actor,centerId,entry),{runtimeCameraAdmission:true,runtimeCheckoutAdmission:true});
});
test("default-off and synthetic review never overlap runtime",()=>{
 for(const e of [{},{...env,APP_ENV:"production"},{...env,TOS_SHIFT_RUNTIME_ADMISSION:undefined},{...env,TOS_CAMERA_M1_REVIEW:"enabled"},{...env,TOS_SHIFT_RUNTIME_STAFF_ID:"bad"}])assert.equal(configuredShiftRuntimeProof({...input,env:e}),null);
 assert.equal(configuredShiftRuntimeProof({...input,providerAdmitted:undefined}),null);
});
test("exact canonical URL, no implicit Center or client overrides",()=>{
 for(const u of [url.origin+"/tos/shift/today",url.origin+"/tos/shift?centerId="+centerId,url.origin+"/tos/shift/history?centerId="+centerId,url.href+"&centerId="+centerId,url.href+"&runtime=1",url.href+"#x",url.href.replace("https:","http:"),url.href.replace("tos.staging","tos")])assert.equal(configuredShiftRuntimeProof({...input,url:new URL(u)}),null,u);
 assert.equal(configuredShiftRuntimeProof({...input,entry:{...entry,centerId:null}}),null);
});
test("actor Staff Center and founder mismatch deny on server and client",()=>{
 const proof=configuredShiftRuntimeProof(input);
 for(const a of [{...actor,founderMode:true},{...actor,founderMode:undefined},{...actor,userId:staffId},{...actor,staffMemberId:null},{...actor,staffMemberId:actorId},{...actor,centers:[]},{...actor,centers:[{id:centerId},{id:centerId}]}]){
  assert.equal(configuredShiftRuntimeProof({...input,actor:a}),null);
  assert.deepEqual(shiftRuntimeProps(proof,a,centerId,entry),{});
 }
 assert.deepEqual(shiftRuntimeProps(proof,actor,staffId,entry),{});
 assert.deepEqual(shiftRuntimeProps(proof,actor,centerId,undefined),{});
 assert.deepEqual(shiftRuntimeProps(null,actor,centerId,entry),{});
});
