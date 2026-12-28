import test from "node:test";
import assert from "node:assert/strict";
import {authorizeShiftRuntime,type ShiftServerEnv} from "./pap1431-shift-runtime-admission.server";
import {resolveTosVNextHomeShiftEntry} from "./tos-vnext-canonical-entry";
import type {WorkforceRequest,WorkforceTransportContext} from "./workforce-core";
const actorId="01912345-6789-7abc-8def-0123456789ab",staffId="01912345-6789-7abc-8def-0123456789ac",centerId="01912345-6789-7abc-8def-0123456789ad",coreVersion="66cc9f78-e5f6-40e1-9bf0-f6c34356925e";
const url=new URL("https://tos.staging.pinohouse.art/tos/shift/today?centerId="+centerId),entry=resolveTosVNextHomeShiftEntry(url.pathname,{centerId})!;
const headers=new Headers({host:url.host,cookie:"pino_staff_password_session=synthetic"});
const context={userId:actorId,staffMemberId:staffId,founderMode:false,centers:[{id:centerId}]};
function fixture(values:unknown[]=[context,null,context],fail=false,permissionStatus=200,permissionData:unknown={kind:"NO_ELIGIBLE_ASSIGNMENT",request:null}){
 const calls:{req:WorkforceRequest;transport:WorkforceTransportContext|undefined}[]=[];
 const env:ShiftServerEnv={APP_ENV:"staging",TOS_SHIFT_RUNTIME_ADMISSION:"enabled",TOS_SHIFT_RUNTIME_CORE_VERSION_ID:coreVersion,TOS_SHIFT_RUNTIME_ACTOR_ID:actorId,TOS_SHIFT_RUNTIME_STAFF_ID:staffId,TOS_SHIFT_RUNTIME_CENTER_ID:centerId,PINO_WORKFORCE_CORE:{async shiftAdmissionVersion(){return {contract:"shift-admission.v1",versionId:coreVersion};},async executeWithStaffPassword(req,token,transport){assert.equal(token,"synthetic");calls.push({req,transport});if(fail)throw Error("CORE_STAGING_VERSION_MISMATCH");if(req.path==="/check-in-exceptions/status")return {status:permissionStatus,body:{data:permissionData},requestId:"test"};return {status:200,body:{data:values[calls.length-(calls.length>3?2:1)]},requestId:"test"};}}};
 return {env,calls};
}
test("exact provider version pinned on every authenticated read",async()=>{const f=fixture();assert.deepEqual(await authorizeShiftRuntime(url,headers,f.env,entry),{actorId,staffId,centerId});assert.deepEqual(f.calls.map(c=>c.req),[{method:"GET",path:"/context"},{method:"GET",path:"/timekeeping/current",body:{centerId}},{method:"GET",path:"/check-in-exceptions/status",body:{centerId}},{method:"GET",path:"/context"}]);assert(f.calls.every(c=>c.transport?.expectedCoreVersionId===coreVersion));});
test("fixture mode, support, wrong host and malformed scope fail closed",async()=>{const f=fixture();for(const e of [{...f.env,TOS_CAMERA_M1_REVIEW:"enabled"},{...f.env,APP_ENV:"production"}])assert.equal(await authorizeShiftRuntime(url,headers,e,entry),null);assert.equal(await authorizeShiftRuntime(url,new Headers({host:url.host,cookie:"pino_staff_password_session=synthetic; pino_support_session=bad"}),f.env,entry),null);assert.equal(await authorizeShiftRuntime(new URL(url.href+"&centerId="+centerId),headers,f.env,entry),null);assert.equal(f.calls.length,0);});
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

test("PAP-2807 evidence-only history admission uses the same pinned password Staff scope and double context read",async()=>{
 const historyUrl=new URL(url.origin+"/tos/shift/history?centerId="+centerId),historyEntry=resolveTosVNextHomeShiftEntry(historyUrl.pathname,{centerId})!;
 const f=fixture();
 assert.deepEqual(await authorizeShiftRuntime(historyUrl,headers,f.env,historyEntry),{actorId,staffId,centerId,historyRecoveryOnly:true});
 assert.deepEqual(f.calls.map(c=>c.req),[{method:"GET",path:"/context"},{method:"GET",path:"/timekeeping/current",body:{centerId}},{method:"GET",path:"/check-in-exceptions/status",body:{centerId}},{method:"GET",path:"/context"}]);
 assert(f.calls.every(c=>c.transport?.expectedCoreVersionId===coreVersion));
 const qa="01912345-6789-7abc-8def-0123456789ae",both={...context,centers:[{id:centerId},{id:qa}]};
 const u=new URL(url.origin+"/tos/shift/history?centerId="+qa),e=resolveTosVNextHomeShiftEntry(u.pathname,{centerId:qa})!;
 const g=fixture([both,null,both]);
 assert.deepEqual(await authorizeShiftRuntime(u,headers,{...g.env,CAMERA_RUNTIME_ADDITIONAL_CENTER_ID:qa},e),{actorId,staffId,centerId:qa,historyRecoveryOnly:true});
 assert.deepEqual(g.calls[1].req.body,{centerId:qa});
});
test("PAP-2807 history denies malformed route, unauthorized actors, support, stale context and version mismatch",async()=>{
 const u=new URL(url.origin+"/tos/shift/history?centerId="+centerId),e=resolveTosVNextHomeShiftEntry(u.pathname,{centerId})!;
 const f=fixture();
 for(const x of [new URL(u.href+"&centerId="+centerId),new URL(u.href+"&runtime=1"),new URL(u.href+"#x"),new URL(u.href.replace("https:","http:")),new URL(u.href.replace("tos.staging","bo.staging"))])assert.equal(await authorizeShiftRuntime(x,headers,f.env,e),null);
 assert.equal(await authorizeShiftRuntime(u,headers,f.env,entry),null);
 for(const env of [{...f.env,APP_ENV:"production"},{...f.env,TOS_CAMERA_M1_REVIEW:"enabled"},{...f.env,PINO_WORKFORCE_CORE:{...f.env.PINO_WORKFORCE_CORE,async shiftAdmissionVersion(){return {contract:"shift-admission.v1",versionId:"invalid"};}}}])assert.equal(await authorizeShiftRuntime(u,headers,env,e),null);
 assert.equal(await authorizeShiftRuntime(u,new Headers({host:u.host,cookie:"pino_staff_password_session=synthetic; pino_support_session=bad"}),f.env,e),null);
 assert.equal(await authorizeShiftRuntime(u,new Headers({host:"bo.staging.pinohouse.art",cookie:"pino_staff_password_session=synthetic"}),f.env,e),null);
 assert.equal(f.calls.length,0);
 const bad=fixture([],true);assert.equal(await authorizeShiftRuntime(u,headers,bad.env,e),null);
 for(const values of [[{...context,founderMode:true},null,context],[context,{id:actorId,staffMemberId:actorId,centerId,status:"OPEN"},context],[context,null,{...context,userId:staffId}],[context,null,{...context,centers:[]}]]){
  const g=fixture(values);assert.equal(await authorizeShiftRuntime(u,headers,g.env,e),null);
 }
});

test("PAP-2914 second legitimate Staff admitted independently of legacy configured actor",async()=>{
 const second={...context,userId:"01912345-6789-7abc-8def-0123456789b1",staffMemberId:"01912345-6789-7abc-8def-0123456789b2"};
 const f=fixture([second,null,second]);
 assert.deepEqual(await authorizeShiftRuntime(url,headers,f.env,entry),{actorId:second.userId,staffId:second.staffMemberId,centerId});
 const opened={id:"01912345-6789-7abc-8def-0123456789b3",staffMemberId:second.staffMemberId,centerId,status:"OPEN"};
 const g=fixture([second,opened,second]);
 assert.deepEqual(await authorizeShiftRuntime(url,headers,g.env,entry),{actorId:second.userId,staffId:second.staffMemberId,centerId});
});
test("PAP-2914 record-self denial or malformed proof prevents admission even when current/context reads pass",async()=>{
 for(const status of [401,403,404,409,500]){const f=fixture([context,null,context],false,status);assert.equal(await authorizeShiftRuntime(url,headers,f.env,entry),null);assert.equal(f.calls.length,3);}
 for(const data of [null,{}, {kind:"unexpected"}]){const f=fixture([context,null,context],false,200,data);assert.equal(await authorizeShiftRuntime(url,headers,f.env,entry),null);}
});

test("new Core deployments work without a Team refresh and stay pinned per attempt",async()=>{
 const f=fixture();
 const next="82b312ad-3e05-4858-b654-dabb31993f12";
 let running=coreVersion, probes=0;
 f.env.PINO_WORKFORCE_CORE.shiftAdmissionVersion=async()=>{probes++;return {contract:"shift-admission.v1",versionId:running};};
 const injected=new Headers(headers);
 injected.set("x-pino-staging-core-version",coreVersion);
 for(const id of [coreVersion,next]){
  running=id;
  f.calls.length=0;
  assert.deepEqual(await authorizeShiftRuntime(url,injected,f.env,entry),{actorId,staffId,centerId});
  assert.equal(f.calls.length,4);
  assert(f.calls.every(c=>c.transport?.expectedCoreVersionId===id));
 }
 assert.equal(probes,2);
});
test("missing or incompatible Core metadata cannot fall back to a static version",async()=>{
 for(const result of [null,{}, {contract:"shift-admission.v2",versionId:coreVersion},{contract:"shift-admission.v1",versionId:"bad"}]){
  const f=fixture();
  f.env.PINO_WORKFORCE_CORE.shiftAdmissionVersion=async()=>result;
  assert.equal(await authorizeShiftRuntime(url,headers,f.env,entry),null);
  assert.equal(f.calls.length,0);
 }
 const f=fixture();
 delete f.env.PINO_WORKFORCE_CORE.shiftAdmissionVersion;
 assert.equal(await authorizeShiftRuntime(url,headers,f.env,entry),null);
 assert.equal(f.calls.length,0);
});
test("mid-attempt rollout fails closed without mixing deployments",async()=>{
 const f=fixture();
 const binding=f.env.PINO_WORKFORCE_CORE, execute=binding.executeWithStaffPassword;
 let attempts=0;
 binding.executeWithStaffPassword=async(...args)=>{
  if(++attempts===3)throw Error("CORE_STAGING_VERSION_MISMATCH");
  return execute(...args);
 };
 assert.equal(await authorizeShiftRuntime(url,headers,f.env,entry),null);
 assert.equal(attempts,3);
});
