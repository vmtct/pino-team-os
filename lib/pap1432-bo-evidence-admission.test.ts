import test from "node:test";
import assert from "node:assert/strict";
import {authorizeBoEvidenceRuntime,type BoEvidenceRuntimeEnv} from "./pap1432-bo-evidence-admission.server";
import type {BoAccessRequest,BoAccessCoreBinding} from "./bo-core";
import {readFileSync} from "node:fs";
const actorId="01912345-6789-7abc-8def-0123456789ab",staff="01912345-6789-7abc-8def-0123456789ac",centerId="01912345-6789-7abc-8def-0123456789ad";
const host="bo.staging.pinohouse.art",url=new URL("https://"+host+"/bo/workforce/timekeeping"),now=new Date("2026-11-30T02:00:00Z");
const headers=new Headers({host,cookie:"pino_staff_password_session=synthetic"});
function fixture(deny=false,drift=false){
 const calls:BoAccessRequest[]=[];let contexts=0;
 const binding:BoAccessCoreBinding={async executeWithStaffPassword(request,token){
 assert.equal(token,"synthetic");calls.push(request);
 if(request.path==="context"){contexts++;return {status:200,requestId:"test",body:{data:{userId:drift&&contexts===2?staff:actorId,email:"synthetic@invalid.test",staffMemberId:staff,surface:"BO",entitled:true,permissionKeys:["staff.timekeeping.view","staff.timekeeping.photo.view"]}}};}
 if(request.path==="workforce/timekeeping/centers")return {status:200,requestId:"test",body:{data:[{id:centerId,timeZone:"Asia/Ho_Chi_Minh"}]}};
 return {status:deny?403:200,requestId:"test",body:{data:{data:[],nextCursor:null,summary:{totalSessions:0,openSessions:0,closedSessions:0}}}};
 }};
 const env:BoEvidenceRuntimeEnv={APP_ENV:"staging",BO_TIMEKEEPING_EVIDENCE_RUNTIME:"enabled",BO_CAMERA_M1_REVIEW:"disabled",BO_CAMERA_M1_REVIEW_ACTOR_ID:actorId,CAMERA_M1_REVIEW_CENTER_ID:centerId,PINO_BO_CORE:binding};
 return {env,calls};
}
test("PAP-1432 scoped BO proof checks exact actor and dedicated Center list without returning rows",async()=>{const f=fixture();assert.deepEqual(await authorizeBoEvidenceRuntime(url,headers,f.env,now),{actorId,centerId,workDate:"2026-11-30"});assert.deepEqual(f.calls.map(c=>c.path),["context","workforce/timekeeping/centers","workforce/timekeeping/photo-evidence?workDate=2026-11-30&limit=1","context"]);assert.deepEqual(f.calls[2].resource,{centerId});});
test("PAP-1432 dormant, mock, foreign, support, revoked and duplicate scope fail closed",async()=>{for(const patch of [{BO_TIMEKEEPING_EVIDENCE_RUNTIME:undefined},{BO_CAMERA_M1_REVIEW:"enabled"},{APP_ENV:"production"}]){const f=fixture();await assert.rejects(authorizeBoEvidenceRuntime(url,headers,{...f.env,...patch},now));assert.equal(f.calls.length,0);}for(const query of ["?centerId="+staff,"?centerId="+centerId+"&centerId="+centerId,"?cameraReview=1"]){const f=fixture();await assert.rejects(authorizeBoEvidenceRuntime(new URL(query,url),headers,f.env,now));assert.equal(f.calls.length,0);}const f=fixture();await assert.rejects(authorizeBoEvidenceRuntime(url,new Headers({host,cookie:"pino_staff_password_session=synthetic; pino_support_session=x"}),f.env,now));assert.equal(f.calls.length,0);await assert.rejects(authorizeBoEvidenceRuntime(url,headers,fixture(true).env,now));await assert.rejects(authorizeBoEvidenceRuntime(url,headers,fixture(false,true).env,now));});
test("PAP-1432 canonical runtime mount retains existing M1 path and scope fence",()=>{const p=readFileSync("app/bo/workforce/timekeeping/page.tsx","utf8"),v=readFileSync("app/bo/workforce/timekeeping/TimekeepingView.tsx","utf8");assert.match(p,/if\(env\.BO_TIMEKEEPING_EVIDENCE_RUNTIME==="enabled"\)/);assert.match(p,/return <TimekeepingView runtimeEvidence=\{runtime\?\?undefined\}/);assert.match(p,/configuredCameraReview\("BO"/);assert.match(v,/center\.selected===proof\.centerId/);assert.match(v,/runtimeEvidence\.centerId===centerId/);assert.match(v,/runtimeEvidence\.workDate===today/);assert.match(v,/runtimeAllowed&&evidenceOpen/);assert.match(v,/review && evidenceOpen/);});
