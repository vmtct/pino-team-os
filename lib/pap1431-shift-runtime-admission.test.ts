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
test("authenticated Staff and explicit authorized Center only",()=>{
 const proof=configuredShiftRuntimeProof(input);assert.deepEqual(proof,{actorId,staffId,centerId});assert(Object.isFrozen(proof));
 assert.deepEqual(shiftRuntimeProps(proof,actor,centerId,entry),{runtimeCameraAdmission:true,runtimeCheckoutAdmission:true});
});
test("default-off and synthetic review never overlap runtime",()=>{
 for(const e of [{},{...env,APP_ENV:"production"},{...env,TOS_SHIFT_RUNTIME_ADMISSION:undefined},{...env,TOS_CAMERA_M1_REVIEW:"enabled"}])assert.equal(configuredShiftRuntimeProof({...input,env:e}),null);
 assert.equal(configuredShiftRuntimeProof({...input,providerAdmitted:undefined}),null);
});
test("exact canonical URL, no implicit Center or client overrides",()=>{
 for(const u of [url.origin+"/tos/shift/today",url.origin+"/tos/shift?centerId="+centerId,url.origin+"/tos/shift/history?centerId="+centerId,url.href+"&centerId="+centerId,url.href+"&runtime=1",url.href+"#x",url.href.replace("https:","http:"),url.href.replace("tos.staging","tos")])assert.equal(configuredShiftRuntimeProof({...input,url:new URL(u)}),null,u);
 assert.equal(configuredShiftRuntimeProof({...input,entry:{...entry,centerId:null}}),null);
});
test("actor Staff Center and founder mismatch deny on server and client",()=>{
 const proof=configuredShiftRuntimeProof(input);
 for(const a of [{...actor,founderMode:true},{...actor,founderMode:undefined},{...actor,userId:"bad"},{...actor,staffMemberId:null},{...actor,staffMemberId:actorId},{...actor,centers:[]},{...actor,centers:[{id:centerId},{id:centerId}]}]){
  assert.equal(configuredShiftRuntimeProof({...input,actor:a}),null);
  assert.deepEqual(shiftRuntimeProps(proof,a,centerId,entry),{});
 }
 assert.deepEqual(shiftRuntimeProps(proof,actor,staffId,entry),{});
 assert.deepEqual(shiftRuntimeProps(proof,actor,centerId,undefined),{});
 assert.deepEqual(shiftRuntimeProps(null,actor,centerId,entry),{});
});

test("PAP-2914 all canonically authorized Centers; selected proof remains Center-bound",()=>{
 const qa="01912345-6789-7abc-8def-0123456789ae",other="01912345-6789-7abc-8def-0123456789af";
 const two={...env,CAMERA_RUNTIME_ADDITIONAL_CENTER_ID:qa},both={...actor,centers:[{id:centerId},{id:qa},{id:other}]};
 for(const selected of [centerId,qa,other]){
  const u=new URL(url.origin+url.pathname+"?centerId="+selected),e=resolveTosVNextHomeShiftEntry(u.pathname,{centerId:selected})!;
  const proof=configuredShiftRuntimeProof({...input,url:u,entry:e,actor:both,env:two});
  assert.deepEqual(proof,{actorId,staffId,centerId:selected});
  assert.deepEqual(shiftRuntimeProps(proof,both,selected,e),{runtimeCameraAdmission:true,runtimeCheckoutAdmission:true});
  assert.deepEqual(shiftRuntimeProps(proof,both,selected===qa?centerId:qa,e),{});
  if(selected===qa)assert.equal(configuredShiftRuntimeProof({...input,url:u,entry:e,env:two}),null);
 }
 const foreign=new URL(url.origin+url.pathname+"?centerId="+other);
 assert.equal(configuredShiftRuntimeProof({...input,url:foreign,entry:resolveTosVNextHomeShiftEntry(foreign.pathname,{centerId:other})!,actor,env:two}),null);
 assert.deepEqual(configuredShiftRuntimeProof({...input,actor:both,env:{APP_ENV:"staging",TOS_SHIFT_RUNTIME_ADMISSION:"enabled"}}),{actorId,staffId,centerId});
});

test("PAP-2807 canonical Giờ công proof is evidence-only and never substitutes for today proof",()=>{
 const historyUrl=new URL(url.origin+"/tos/shift/history?centerId="+centerId);
 const historyEntry=resolveTosVNextHomeShiftEntry(historyUrl.pathname,{centerId})!;
 assert.equal(historyEntry.route.app,"shift");
 const historyProof=configuredShiftRuntimeProof({...input,url:historyUrl,entry:historyEntry});
 const todayProof=configuredShiftRuntimeProof(input);
 assert.deepEqual(historyProof,{actorId,staffId,centerId,historyRecoveryOnly:true});
 assert(Object.isFrozen(historyProof));
 assert.deepEqual(shiftRuntimeProps(historyProof,actor,centerId,historyEntry),{runtimeCheckoutRecoveryAdmission:true});
 assert.deepEqual(shiftRuntimeProps(historyProof,actor,centerId,entry),{});
 assert.deepEqual(shiftRuntimeProps(todayProof,actor,centerId,historyEntry),{});
 assert.deepEqual(shiftRuntimeProps(historyProof,actor,staffId,historyEntry),{});
 for(const a of [{...actor,founderMode:true},{...actor,userId:"bad"},{...actor,staffMemberId:null},{...actor,centers:[]},{...actor,centers:[{id:centerId},{id:centerId}]}]){
  assert.equal(configuredShiftRuntimeProof({...input,url:historyUrl,entry:historyEntry,actor:a}),null);
  assert.deepEqual(shiftRuntimeProps(historyProof,a,centerId,historyEntry),{});
 }
 for(const e of [{...env,APP_ENV:"production"},{...env,TOS_SHIFT_RUNTIME_ADMISSION:undefined},{...env,TOS_CAMERA_M1_REVIEW:"enabled"}])assert.equal(configuredShiftRuntimeProof({...input,url:historyUrl,entry:historyEntry,env:e}),null);
 for(const u of [historyUrl.href+"&centerId="+centerId,historyUrl.href+"&runtime=1",historyUrl.href+"#x",historyUrl.href.replace("tos.staging","bo.staging"),historyUrl.origin+historyUrl.pathname,historyUrl.href.replace("https:","http:")])assert.equal(configuredShiftRuntimeProof({...input,url:new URL(u),entry:historyEntry}),null);
 for(const path of ["/tos/shift/schedule","/tos/shift/income"]){
  const e=resolveTosVNextHomeShiftEntry(path,{centerId})!;
  assert.equal(configuredShiftRuntimeProof({...input,url:new URL(url.origin+path+"?centerId="+centerId),entry:e}),null);
  assert.deepEqual(shiftRuntimeProps(historyProof,actor,centerId,e),{});
 }
});
test("PAP-2807 history proof stays bound to the selected authorized Center",()=>{
 const qa="01912345-6789-7abc-8def-0123456789ae",two={...env,CAMERA_RUNTIME_ADDITIONAL_CENTER_ID:qa},both={...actor,centers:[{id:centerId},{id:qa}]};
 const u=new URL(url.origin+"/tos/shift/history?centerId="+qa),e=resolveTosVNextHomeShiftEntry(u.pathname,{centerId:qa})!;
 const proof=configuredShiftRuntimeProof({...input,url:u,entry:e,actor:both,env:two});
 assert.deepEqual(proof,{actorId,staffId,centerId:qa,historyRecoveryOnly:true});
 assert.deepEqual(shiftRuntimeProps(proof,both,qa,e),{runtimeCheckoutRecoveryAdmission:true});
 assert.deepEqual(shiftRuntimeProps(proof,both,centerId,e),{});
 assert.deepEqual(configuredShiftRuntimeProof({...input,url:u,entry:e,actor:both}),{actorId,staffId,centerId:qa,historyRecoveryOnly:true});
});

test("PAP-2914 a distinct authenticated identity cannot reuse first Staff proof",()=>{
 const second={...actor,userId:"01912345-6789-7abc-8def-0123456789b1",staffMemberId:"01912345-6789-7abc-8def-0123456789b2"};
 const proof=configuredShiftRuntimeProof({...input,actor:second});
 assert.deepEqual(proof,{actorId:second.userId,staffId:second.staffMemberId,centerId});
 assert.deepEqual(shiftRuntimeProps(proof,actor,centerId,entry),{});
 assert.deepEqual(shiftRuntimeProps(proof,second,centerId,entry),{runtimeCameraAdmission:true,runtimeCheckoutAdmission:true});
});
