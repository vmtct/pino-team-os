import assert from "node:assert/strict";
import { test } from "node:test";
import { handleWorkforcePhotoUpload, readCameraPhotoBytes, MAX_CAMERA_PHOTO_BYTES } from "./workforce-photo-upload-handler";

const sessionId = "123e4567-e89b-72d3-a456-426614174000";
const clientUploadKey = "1234567890abcdef1234567890abcdef";
const url = `https://tos.example/api/workforce/timekeeping/photo/upload?sessionId=${sessionId}&clientUploadKey=${clientUploadKey}`;
const jpeg=(count:number)=>{const bytes=new Uint8Array(count);bytes.set([255,216,255,224],0);if(count>=4)bytes.set([255,217],count-2);return bytes;};
const req=(body:Uint8Array,mime="image/jpeg",inputUrl=url)=>new Request(inputUrl,{method:"POST",headers:{"content-type":mime},body:new Blob([Uint8Array.from(body)])});

test("PAP-1431 camera JPEG payload is byte bounded",async()=>{
 const bytes=await readCameraPhotoBytes(req(jpeg(128)));
 assert.equal(bytes.byteLength,128);
});
test("PAP-1431 refuses oversized body even with no Content-Length",async()=>{
 await assert.rejects(readCameraPhotoBytes(req(jpeg(MAX_CAMERA_PHOTO_BYTES+1))),/PHOTO_TOO_LARGE/);
});
test("PAP-1431 refuses wrong media type before authentication or Core call",async()=>{
 const response=await handleWorkforcePhotoUpload(req(jpeg(128),"image/png"),{} as never);
 assert.equal(response.status,400);
 assert.equal((await response.json()).error.code,"PHOTO_INVALID_INPUT");
});
test("PAP-1431 refuses missing or wrong session before authentication",async()=>{
 const response=await handleWorkforcePhotoUpload(req(jpeg(128),"image/jpeg","https://tos.example/api/workforce/timekeeping/photo/upload?sessionId=bad&clientUploadKey=1234567890abcdef"),{} as never);
 assert.equal(response.status,400);
});
test("PAP-1431 refuses media signature spoofing before authentication",async()=>{
 const response=await handleWorkforcePhotoUpload(req(new Uint8Array(128)),{} as never);
 assert.equal(response.status,400);
});

test("PAP-1431 rejects ambiguous or foreign caller scope and noncanonical session IDs",async()=>{
 for(const invalid of [url+"&sessionId="+sessionId,url+"&clientUploadKey="+clientUploadKey,url+"&centerId="+sessionId,url.replace(sessionId,sessionId.toUpperCase()),url.replace("-72d3-","-42d3-")]){
  const response=await handleWorkforcePhotoUpload(req(jpeg(128),"image/jpeg",invalid),{} as never);
  assert.equal(response.status,400);
 }
});
test("PAP-1431 rejects truncated JPEG before authentication or Core call",async()=>{
 const bytes=jpeg(128);bytes[127]=0;
 const response=await handleWorkforcePhotoUpload(req(bytes),{} as never);
 assert.equal(response.status,400);
});

test("PAP-2495 binary upload preserves omitted CHECK_IN and forwards exact phase via Staff authentication",async()=>{
 for(const phase of [null,"CHECK_IN","CHECK_OUT"] as const){
  let calls=0;
  const request=req(jpeg(128),"image/jpeg",url+(phase===null?"":"&phase="+phase));
  request.headers.set("cookie","pino_staff_password_session=synthetic-phase-session");
  const response=await handleWorkforcePhotoUpload(request,{PINO_WORKFORCE_CORE:{
   executeWithStaffPassword:async(input,token)=>{
    calls++;
    assert.equal(token,"synthetic-phase-session");
    assert.equal(input.method,"POST");assert.equal(input.path,"/timekeeping/photo/upload");
    assert.deepEqual(input.body,{sessionId,clientUploadKey,mimeType:"image/jpeg",bytes:jpeg(128).buffer,...(phase===null?{}:{phase})});
    return {status:201,body:{data:{sessionId,status:"BOUND"}},requestId:"synthetic-phase-request"};
   }
  }});
  assert.equal(response.status,201);assert.equal(calls,1);
  assert.equal(response.headers.get("cache-control"),"private, no-store");
  assert.equal(response.headers.get("x-request-id"),"synthetic-phase-request");
 }
});
test("PAP-2495 rejects invalid/ambiguous phase without calling Core, requires Staff auth for CHECK_OUT",async()=>{
 for(const suffix of ["&phase=", "&phase=check_out","&phase=CHECK_OUT&phase=CHECK_IN","&phase=CHECK_IN&phase=CHECK_IN","&phase=CHECKOUT","&phase=CHECK_OUT&staffMemberId="+sessionId]){
  assert.equal((await handleWorkforcePhotoUpload(req(jpeg(128),"image/jpeg",url+suffix),{} as never)).status,400);
 }
 assert.equal((await handleWorkforcePhotoUpload(req(jpeg(128),"image/jpeg",url+"&phase=CHECK_OUT"),{} as never)).status,401);
});
