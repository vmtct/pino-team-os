import assert from "node:assert/strict";
import {test} from "node:test";
import {CameraCheckinAttempt,type CameraChoice,type CameraCheckinDependencies} from "./workforce-camera-checkin-attempt";
const center="019d9881-1025-7000-8000-000000000001",assignment="019d9881-1025-7000-8000-000000000002",id="019d9881-1025-7000-8000-000000000003";
const keys={clock:"clock-key-00000001",upload:"upload-key-0000001",missing:"missing-key-000001"};
const photo:CameraChoice={kind:"photo",bytes:new ArrayBuffer(128),mimeType:"image/jpeg"};
function setup(overrides:Partial<CameraCheckinDependencies>={},choice:CameraChoice=photo){
 const calls:string[]=[];
 const deps:CameraCheckinDependencies={
  checkIn:async(c,a,k)=>{calls.push("clock:"+k);return {id,centerId:c,assignmentId:a,status:"OPEN"}},
  upload:async(s,_p,k)=>{calls.push("upload:"+s+":"+k);return {sessionId:s,status:"BOUND"}},
  missing:async(s,r,k)=>{calls.push("missing:"+s+":"+r+":"+k);return {sessionId:s,status:"MISSING_EVIDENCE"}},
  ...overrides
 };
 return {attempt:new CameraCheckinAttempt(center,assignment,choice,keys,deps),calls};
}
test("camera-first confirmation commits clock exactly once then binds photo; concurrent submit coalesced",async()=>{
 const {attempt,calls}=setup();assert.equal(calls.length,0);const a=attempt.submit(),b=attempt.submit();assert.equal(a,b);
 assert.deepEqual(await a,{sessionId:id,status:"BOUND",reason:null});await attempt.submit();assert.deepEqual(calls,["clock:"+keys.clock,"upload:"+id+":"+keys.upload]);
});
test("ambiguous clock response retries identical key and never uploads before receipt",async()=>{
 const seen:string[]=[];let n=0;
 const {attempt,calls}=setup({checkIn:async(c,a,k)=>{seen.push(k);if(n++===0)throw Error("lost ACK");return {id,centerId:c,assignmentId:a,status:"OPEN"}}});
 await assert.rejects(attempt.submit(),/lost ACK/);assert.equal(calls.length,0);assert.equal((await attempt.submit()).status,"BOUND");assert.deepEqual(seen,[keys.clock,keys.clock]);
});
test("explicit camera fallback records missing once, no photo upload",async()=>{
 const {attempt,calls}=setup({}, {kind:"fallback",reason:"CAMERA_DENIED"});
 assert.deepEqual(await attempt.submit(),{sessionId:id,status:"MISSING_EVIDENCE",reason:"CAMERA_DENIED"});await attempt.submit();
 assert.deepEqual(calls,["clock:"+keys.clock,"missing:"+id+":CAMERA_DENIED:"+keys.missing]);
});
test("failed upload records reason and retries photo on same committed session and key",async()=>{
 const seen:string[]=[];let n=0;const {attempt,calls}=setup({upload:async(s,_p,k)=>{seen.push(s+":"+k);if(n++===0)throw Error("R2 unavailable");return {sessionId:s,status:"BOUND"}}});
 assert.equal((await attempt.submit()).status,"MISSING_EVIDENCE");assert.equal((await attempt.submit()).status,"BOUND");
 assert.deepEqual(seen,[id+":"+keys.upload,id+":"+keys.upload]);assert.deepEqual(calls,["clock:"+keys.clock,"missing:"+id+":UPLOAD_FAILED:"+keys.missing]);
});
test("audit failure is explicit pending, retry does not clock again",async()=>{
 let n=0;const {attempt,calls}=setup({missing:async(s)=>{if(n++===0)throw Error("audit outage");return {sessionId:s,status:"MISSING_EVIDENCE"}}},{kind:"fallback",reason:"CAPTURE_CANCELLED"});
 assert.equal((await attempt.submit()).status,"AUDIT_PENDING");assert.equal((await attempt.submit()).status,"MISSING_EVIDENCE");assert.deepEqual(calls,["clock:"+keys.clock]);
});
test("wrong session receipt cannot establish evidence or trigger another clock",async()=>{
 const {attempt,calls}=setup({upload:async()=>({sessionId:assignment,status:"BOUND"}),missing:async()=>({sessionId:assignment,status:"BOUND"})});
 assert.equal((await attempt.submit()).status,"AUDIT_PENDING");assert.equal((await attempt.submit()).status,"AUDIT_PENDING");assert.deepEqual(calls,["clock:"+keys.clock]);
});
