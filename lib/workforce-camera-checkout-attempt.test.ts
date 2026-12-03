import assert from "node:assert/strict";
import test from "node:test";
import {CameraCheckoutAttempt} from "./workforce-camera-checkout-attempt";
import type {TimekeepingSession} from "./workforce-api";
import type {CameraChoice,CameraMissingReason} from "./workforce-camera-checkin-attempt";
import type {PhotoState} from "./workforce-camera-recapture";
const open:TimekeepingSession={id:"019d9881-1025-7000-8000-000000000003",centerId:"019d9881-1025-7000-8000-000000000001",assignmentId:"019d9881-1025-7000-8000-000000000002",workDate:"2026-11-29",status:"OPEN",checkInAt:"2026-11-29T01:00:00Z",checkOutAt:null};
const closed:TimekeepingSession={...open,status:"CLOSED",checkOutAt:"2026-11-29T05:00:00Z"};
const keys={clock:"checkout-key-000001",upload:"checkout-photo-0001",missing:"checkout-audit-0001"};
const photo:CameraChoice={kind:"photo",bytes:new ArrayBuffer(128),mimeType:"image/jpeg"};
function fixture(){
 const calls:string[]=[];
 let state:PhotoState={sessionId:open.id,photoEvidenceStatus:"MISSING_EVIDENCE",missingReason:"CAPTURE_PENDING"};
 const clock={mayHaveSent:false,submit:async()=>{calls.push("close");clock.mayHaveSent=true;return closed;}};
 const deps={status:async(id:string)=>{assert.equal(id,open.id);calls.push("status");return state;},
  upload:async(id:string,choice:Extract<CameraChoice,{kind:"photo"}>,key:string)=>{assert.equal(id,open.id);assert.equal(key,keys.upload);assert.equal(choice.bytes.byteLength,128);calls.push("upload");state={sessionId:open.id,photoEvidenceStatus:"BOUND",missingReason:null};return {sessionId:open.id,status:"BOUND" as const};},
  missing:async(id:string,reason:CameraMissingReason,key:string)=>{assert.equal(id,open.id);assert.equal(key,keys.missing);calls.push("missing:"+reason);state={sessionId:open.id,photoEvidenceStatus:"MISSING_EVIDENCE",missingReason:reason};return {sessionId:open.id,status:"MISSING_EVIDENCE" as const};}};
 return {calls,clock,deps,setState:(next:PhotoState)=>{state=next;}};
}
test("PAP-2495 checkout Camera delegates one clock close and verifies BOUND before completion",async()=>{
 const f=fixture();const a=new CameraCheckoutAttempt(open,photo,keys,f.clock,f.deps);
 const p=a.submit(),q=a.submit();assert.equal(p,q);
 assert.deepEqual(await p,{closed,status:"BOUND",reason:null});assert.equal((await a.submit()).status,"BOUND");
 assert.deepEqual(f.calls,["close","status","upload","status"]);
});
test("PAP-2495 unresolved duty or wrong closed session never writes evidence",async()=>{
 for(const close of [async()=>{throw Error("Checkout duties unresolved");},async()=>({...closed,id:"foreign"})]){
  const f=fixture();f.clock.submit=close;
  await assert.rejects(new CameraCheckoutAttempt(open,photo,keys,f.clock,f.deps).submit());
  assert.deepEqual(f.calls,[]);
 }
});
test("PAP-2495 fallback persists close then confirmed missing evidence once",async()=>{
 const f=fixture();const a=new CameraCheckoutAttempt(open,{kind:"fallback",reason:"CAMERA_DENIED"},keys,f.clock,f.deps);
 assert.deepEqual(await a.submit(),{closed,status:"MISSING_EVIDENCE",reason:"CAMERA_DENIED"});assert.equal((await a.submit()).status,"MISSING_EVIDENCE");
 assert.deepEqual(f.calls,["close","status","missing:CAMERA_DENIED","status"]);
});
test("PAP-2495 failed upload audits missing and retries same keys without second clock close",async()=>{
 const f=fixture();const upload=f.deps.upload;let first=true;
 f.deps.upload=async(...args)=>{if(first){first=false;f.calls.push("upload-fail");throw Error("upload failed");}return upload(...args);};
 const a=new CameraCheckoutAttempt(open,photo,keys,f.clock,f.deps);
 assert.equal((await a.submit()).status,"MISSING_EVIDENCE");
 assert.equal((await a.submit()).status,"BOUND");
 assert.equal(f.calls.filter(x=>x==="close").length,1);assert.equal(f.calls.filter(x=>x==="missing:UPLOAD_FAILED").length,1);
});
test("PAP-2495 lost upload acknowledgement resolves exact BOUND without false missing event",async()=>{
 const f=fixture();const upload=f.deps.upload;f.deps.upload=async(...args)=>{await upload(...args);throw Error("lost acknowledgement");};
 assert.equal((await new CameraCheckoutAttempt(open,photo,keys,f.clock,f.deps).submit()).status,"BOUND");
 assert(!f.calls.some(x=>x.startsWith("missing")));
});
test("PAP-2495 unavailable evidence readback stays AUDIT_PENDING and resumes without clock replay",async()=>{
 const f=fixture();const read=f.deps.status;let first=true;
 f.deps.status=async id=>{if(first){first=false;throw Error("unavailable");}return read(id);};
 const a=new CameraCheckoutAttempt(open,photo,keys,f.clock,f.deps);
 assert.equal((await a.submit()).status,"AUDIT_PENDING");assert.deepEqual(f.calls,["close"]);
 assert.equal((await a.submit()).status,"BOUND");assert.equal(f.calls.filter(x=>x==="close").length,1);
});
test("PAP-2495 malformed status and expired evidence never upload or record missing",async()=>{
 const f=fixture();f.setState({sessionId:"foreign",photoEvidenceStatus:"BOUND",missingReason:null});
 const a=new CameraCheckoutAttempt(open,photo,keys,f.clock,f.deps);
 assert.equal((await a.submit()).status,"AUDIT_PENDING");
 f.setState({sessionId:open.id,photoEvidenceStatus:"DELETED",missingReason:null});
 assert.equal((await a.submit()).status,"DELETED");
 assert.deepEqual(f.calls,["close","status","status"]);
});
