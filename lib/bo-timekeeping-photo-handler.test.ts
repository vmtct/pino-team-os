import test from "node:test";
import assert from "node:assert/strict";
import {handleBoTimekeepingPhoto} from "./bo-timekeeping-photo-handler";
import {BO_STAGING_HOSTNAME} from "./host-boundary";
import type {BoAccessRequest,BoAccessCoreBinding} from "./bo-core";
const sessionId="01912345-6789-7abc-8def-0123456789ab",staffId="01912345-6789-7abc-8def-0123456789ac",centerId="01912345-6789-7abc-8def-0123456789ad";
const path="workforce/timekeeping/"+sessionId+"/photo/"+staffId+"/media",origin="https://"+BO_STAGING_HOSTNAME,url=origin+"/api/bo/"+path+"?centerId="+centerId;
const bytes=new Uint8Array(128);bytes.set([255,216,255,224]);bytes.set([255,217],126);
const data={sessionId,mimeType:"image/jpeg",byteSize:128,bytesBase64:btoa(String.fromCharCode(...bytes))};
const req=(target=url,headers:Record<string,string>={cookie:"pino_staff_password_session=synthetic-test","sec-fetch-site":"same-origin"},method="GET")=>new Request(target,{headers,method});
function fixture(body:unknown={data},status=200){const calls:{request:BoAccessRequest;token:string}[]=[];const binding:BoAccessCoreBinding={async executeWithStaffPassword(request,token){calls.push({request,token});return {status,body,requestId:"test-request"};}};return {calls,env:{APP_ENV:"staging",PINO_BO_CORE:binding}};}
test("exact authenticated private image with cache protection",async()=>{const f=fixture();const r=await handleBoTimekeepingPhoto(req(),f.env);assert.equal(r.status,200);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes);assert.equal(r.headers.get("cache-control"),"private, no-store, no-transform");assert.equal(r.headers.get("cross-origin-resource-policy"),"same-origin");assert.equal(r.headers.get("x-content-type-options"),"nosniff");assert.equal(r.headers.get("content-type"),"image/jpeg");assert.deepEqual(f.calls,[{request:{method:"GET",path,resource:{centerId}},token:"synthetic-test"}]);});
test("default-off host/method/query/auth/cross-site deny before Core",async()=>{const f=fixture();const cases:[Request,typeof f.env,number][]=[[req(),{...f.env,APP_ENV:"production"},404],[req(url.replace(BO_STAGING_HOSTNAME,"bo.pinohouse.art")),f.env,404],[req(url+"&centerId="+centerId),f.env,400],[req(url+"&objectKey=x"),f.env,400],[req(url,{}),f.env,401],[req(url,{cookie:"pino_staff_password_session=x; pino_support_session=y"}),f.env,403],[req(url,{cookie:"pino_staff_password_session=x","sec-fetch-site":"cross-site"}),f.env,403],[req(url,{cookie:"pino_staff_password_session=x"},"POST"),f.env,405]];for(const [r,e,s] of cases)assert.equal((await handleBoTimekeepingPhoto(r,e)).status,s);assert.equal(f.calls.length,0);});
test("invalid Core evidence envelope, type and bytes never served",async()=>{for(const v of [{...data,sessionId:staffId},{...data,mimeType:"image/svg+xml"},{...data,byteSize:129},{...data,bytesBase64:"A".repeat(172)},{...data,bytesBase64:btoa("x".repeat(128))}]){const f=fixture({data:v});const r=await handleBoTimekeepingPhoto(req(),f.env);assert.equal(r.status,502);assert.match(r.headers.get("content-type")??"",/json/);}});
test("Core denial propagates status without exposing sensitive upstream payload",async()=>{const f=fixture({error:{message:"private object key"}},403);const r=await handleBoTimekeepingPhoto(req(),f.env);assert.equal(r.status,403);assert.equal((await r.text()).includes("private object key"),false);});

test("PAP-2495 BO exact phase selects Core media receipt and preserves protected binary response",async()=>{
 for(const phase of ["CHECK_IN","CHECK_OUT"] as const){
  const f=fixture();const response=await handleBoTimekeepingPhoto(req(url+"&phase="+phase),f.env);
  assert.equal(response.status,200);assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);
  assert.deepEqual(f.calls,[{request:{method:"GET",path:path+"?phase="+phase,resource:{centerId}},token:"synthetic-test"}]);
  assert.equal(response.headers.get("cache-control"),"private, no-store, no-transform");
 }
});
test("PAP-2495 BO rejects ambiguous, unknown and foreign phase scope before Core",async()=>{
 const f=fixture();
 for(const suffix of ["&phase=","&phase=check_out","&phase=CHECK_OUT&phase=CHECK_IN","&phase=CHECK_IN&phase=CHECK_IN","&phase=CHECK_OUT&objectKey=x","&phase=CHECKOUT"]){
  assert.equal((await handleBoTimekeepingPhoto(req(url+suffix),f.env)).status,400);
 }
 assert.equal(f.calls.length,0);
});
