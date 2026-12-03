import assert from "node:assert/strict";
import {test} from "node:test";
import {cameraCheckinDependencies,cameraEvidenceDependencies} from "./workforce-camera-checkin-client";
import {readCameraPhotoState} from "./workforce-camera-recapture";
import {CameraCheckinAttempt} from "./workforce-camera-checkin-attempt";
import type {TimekeepingSession} from "./workforce-api";
const center="019d9881-1025-7000-8000-000000000001",assignment="019d9881-1025-7000-8000-000000000002",session="019d9881-1025-7000-8000-000000000003";
const keys={clock:"clock-key-00000001",upload:"upload-key-0000001",missing:"missing-key-000001"};
test("PAP-1431 client uses canonical clock, binary upload and audited missing retry with exact keys",async()=>{
 const events:string[]=[];let attempts=0;
 const deps=cameraCheckinDependencies(async(c,a,k)=>{
  assert.deepEqual([c,a,k],[center,assignment,keys.clock]);events.push("clock");
  return {data:{id:session,centerId:center,assignmentId:assignment,status:"OPEN"} as TimekeepingSession};
 },async(input,init)=>{
  const url=new URL(String(input),"https://tos.example");
  assert.equal(init?.credentials,"same-origin");assert.equal(init.cache,"no-store");
  if(url.pathname.endsWith("/upload")){
   events.push("upload");assert.equal(url.searchParams.get("sessionId"),session);assert.equal(url.searchParams.get("clientUploadKey"),keys.upload);
   assert.equal(new Headers(init.headers).get("content-type"),"image/jpeg");assert.ok(init.body instanceof ArrayBuffer);
   if(attempts++===0)return Response.json({error:{}},{status:503});
   return Response.json({data:{sessionId:session,status:"BOUND"}},{status:201});
  }
  events.push("missing");assert.deepEqual(JSON.parse(String(init.body)),{sessionId:session,reason:"UPLOAD_FAILED",clientEventKey:keys.missing});
  return Response.json({data:{sessionId:session,status:"MISSING_EVIDENCE"}},{status:201});
 });
 const attempt=new CameraCheckinAttempt(center,assignment,{kind:"photo",bytes:new ArrayBuffer(128),mimeType:"image/jpeg"},keys,deps);
 assert.equal((await attempt.submit()).status,"MISSING_EVIDENCE");assert.equal((await attempt.submit()).status,"BOUND");
 assert.deepEqual(events,["clock","upload","missing","upload"]);
});
test("PAP-1431 wrong or malformed Core receipt is never accepted",async()=>{
 for(const data of [{sessionId:assignment,status:"BOUND"},{sessionId:session,status:"UNKNOWN"},null]){
  const deps=cameraCheckinDependencies(undefined,async()=>Response.json({data}));
  await assert.rejects(deps.missing(session,"CAMERA_DENIED",keys.missing),/receipt/i);
 }
});

test("PAP-2495 evidence-only checkout adapter sends explicit phase without invoking clock",async()=>{
 const calls:string[]=[];
 const send:typeof fetch=async(input,init)=>{
  const u=new URL(String(input),"https://tos.example");
  calls.push(u.pathname);assert.equal(init?.credentials,"same-origin");assert.equal(init.cache,"no-store");
  if(u.pathname.endsWith("/upload")){
   assert.deepEqual(Object.fromEntries(u.searchParams),{sessionId:session,clientUploadKey:keys.upload,phase:"CHECK_OUT"});
   return Response.json({data:{sessionId:session,status:"BOUND"}});
  }
  if(u.pathname.endsWith("/missing")){
   assert.deepEqual(JSON.parse(String(init.body)),{sessionId:session,reason:"CAMERA_DENIED",clientEventKey:keys.missing,phase:"CHECK_OUT"});
   return Response.json({data:{sessionId:session,status:"MISSING_EVIDENCE"}});
  }
  assert.equal(u.pathname,"/api/workforce/timekeeping/photo/status");
  assert.deepEqual(Object.fromEntries(u.searchParams),{sessionId:session,phase:"CHECK_OUT"});
  return Response.json({data:{sessionId:session,photoEvidenceStatus:"MISSING_EVIDENCE",missingReason:"CAMERA_DENIED"}});
 };
 const deps=cameraEvidenceDependencies("CHECK_OUT",send);
 assert.equal((await deps.upload(session,{kind:"photo",bytes:new ArrayBuffer(128),mimeType:"image/jpeg"},keys.upload)).status,"BOUND");
 assert.equal((await deps.missing(session,"CAMERA_DENIED",keys.missing)).status,"MISSING_EVIDENCE");
 assert.equal((await readCameraPhotoState(session,send,"CHECK_OUT")).photoEvidenceStatus,"MISSING_EVIDENCE");
 assert.deepEqual(calls,["/api/workforce/timekeeping/photo/upload","/api/workforce/timekeeping/photo/missing","/api/workforce/timekeeping/photo/status"]);
});
test("PAP-2495 explicit CHECK_IN remains supported; legacy status omits phase; invalid phase fails before fetch",async()=>{
 const seen:string[]=[];
 const send:typeof fetch=async(input)=>{seen.push(String(input));return Response.json({data:{sessionId:session,photoEvidenceStatus:"BOUND",missingReason:null}})};
 await readCameraPhotoState(session,send);
 await readCameraPhotoState(session,send,"CHECK_IN");
 assert.equal(seen[0],"/api/workforce/timekeeping/photo/status?sessionId="+session);
 assert.equal(seen[1],"/api/workforce/timekeeping/photo/status?sessionId="+session+"&phase=CHECK_IN");
 assert.throws(()=>cameraEvidenceDependencies("unknown" as never,send),/phase/);
 await assert.rejects(readCameraPhotoState(session,send,"unknown" as never),/phase/);
 assert.equal(seen.length,2);
});
