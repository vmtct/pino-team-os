import test from "node:test";
import assert from "node:assert/strict";
import {authorizeShiftRuntime,type ShiftServerEnv} from "./pap1431-shift-runtime-admission.server";
import {resolveTosVNextHomeShiftEntry} from "./tos-vnext-canonical-entry";
import type {WorkforceRequest,WorkforceTransportContext} from "./workforce-core";
const actorId="01912345-6789-7abc-8def-0123456789ab",staffId="01912345-6789-7abc-8def-0123456789ac",centerId="01912345-6789-7abc-8def-0123456789ad",coreVersion="66cc9f78-e5f6-40e1-9bf0-f6c34356925e";
const url=new URL("https://tos.staging.pinohouse.art/tos/shift/today?centerId="+centerId),entry=resolveTosVNextHomeShiftEntry(url.pathname,{centerId})!;
const headers=new Headers({host:url.host,cookie:"pino_staff_password_session=synthetic"});
const context={userId:actorId,staffMemberId:staffId,founderMode:false,centers:[{id:centerId}]};
function fixture(values:unknown[]=[context,null,context],fail=false){
 const calls:{req:WorkforceRequest;transport:WorkforceTransportContext|undefined}[]=[];
 const env:ShiftServerEnv={APP_ENV:"staging",TOS_SHIFT_RUNTIME_ADMISSION:"enabled",TOS_SHIFT_RUNTIME_CORE_VERSION_ID:coreVersion,TOS_SHIFT_RUNTIME_ACTOR_ID:actorId,TOS_SHIFT_RUNTIME_STAFF_ID:staffId,TOS_SHIFT_RUNTIME_CENTER_ID:centerId,PINO_WORKFORCE_CORE:{async executeWithStaffPassword(req,token,transport){assert.equal(token,"synthetic");calls.push({req,transport});if(fail)throw Error("CORE_STAGING_VERSION_MISMATCH");return {status:200,body:{data:values[calls.length-1]},requestId:"test"};}}};
 return {env,calls};
}
test("exact provider version pinned on every authenticated read",async()=>{const f=fixture();assert.deepEqual(await authorizeShiftRuntime(url,headers,f.env,entry),{actorId,staffId,centerId});assert.deepEqual(f.calls.map(c=>c.req),[{method:"GET",path:"/context"},{method:"GET",path:"/timekeeping/current",body:{centerId}},{method:"GET",path:"/context"}]);assert(f.calls.every(c=>c.transport?.expectedCoreVersionId===coreVersion));});
test("missing version, fixture mode, support, wrong host and malformed scope fail closed",async()=>{const f=fixture();for(const e of [{...f.env,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:"invalid"},{...f.env,TOS_CAMERA_M1_REVIEW:"enabled"},{...f.env,APP_ENV:"production"}])assert.equal(await authorizeShiftRuntime(url,headers,e,entry),null);assert.equal(await authorizeShiftRuntime(url,new Headers({host:url.host,cookie:"pino_staff_password_session=synthetic; pino_support_session=bad"}),f.env,entry),null);assert.equal(await authorizeShiftRuntime(new URL(url.href+"&centerId="+centerId),headers,f.env,entry),null);assert.equal(f.calls.length,0);});
test("version mismatch, wrong current Staff and actor drift never admit",async()=>{const mismatch=fixture([],true);assert.equal(await authorizeShiftRuntime(url,headers,mismatch.env,entry),null);for(const values of [[context,{id:actorId,staffMemberId:actorId,centerId,status:"OPEN"},context],[context,null,{...context,userId:staffId}],[context,undefined,context]]){const f=fixture(values);assert.equal(await authorizeShiftRuntime(url,headers,f.env,entry),null);}});

test("PAP-1431 additional Center pins every Core read to the selected scope and rejects drift",async()=>{
 const qa="01912345-6789-7abc-8def-0123456789ae",both={...context,centers:[{id:centerId},{id:qa}]};
 const u=new URL(url.origin+url.pathname+"?centerId="+qa),e=resolveTosVNextHomeShiftEntry(u.pathname,{centerId:qa})!;
 const f=fixture([both,null,both]);
 assert.deepEqual(await authorizeShiftRuntime(u,headers,{...f.env,CAMERA_RUNTIME_ADDITIONAL_CENTER_ID:qa},e),{actorId,staffId,centerId:qa});
 assert.deepEqual(f.calls[1].req.body,{centerId:qa});assert(f.calls.every(c=>c.transport?.expectedCoreVersionId===coreVersion));
 for(const values of [[both,{id:actorId,staffMemberId:staffId,centerId,status:"OPEN"},both],[both,null,context],[context,null,both]]){
  const g=fixture(values);assert.equal(await authorizeShiftRuntime(u,headers,{...g.env,CAMERA_RUNTIME_ADDITIONAL_CENTER_ID:qa},e),null);
 }
});
