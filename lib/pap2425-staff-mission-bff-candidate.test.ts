import test from "node:test";
import assert from "node:assert/strict";
import {handleStaffMissionCandidate} from "./staff-mission-bff-candidate";
import type {BoAccessRequest} from "./bo-core";
const id=(n:number)=>"01990000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),assignment=id(2),mission=id(3),staff=id(4),at="2026-11-29T00:00:00.000Z",key="staff-mission-key",base="learning/staff-mission-assignments",catalog="learning/staff-mission-catalog";
const tosOrigin="https://tos.staging.pinohouse.art",boOrigin="https://bo.staging.pinohouse.art";
const receipt={id:assignment,centerId:center,missionId:mission,staffMemberId:staff,missionVersion:3,plsValueSnapshot:60,assignedAt:at,missionCode:"TRAIN",missionName:"Training"};
function fixture(data:unknown,status=200){
 const calls:{surface:string;request:BoAccessRequest;token:string}[]=[];
 const binding=(surface:string)=>({async executeWithStaffPassword(request:BoAccessRequest,token:string){calls.push({surface,request,token});return {status,body:{data},requestId:"fixture-request"};}});
 return {calls,env:{APP_ENV:"staging",PINO_BO_CORE:binding("BO"),PINO_TOS_LEARNING_CORE:binding("TOS")}};
}
function post(origin:string,path:string,body:unknown,extra:Record<string,string>={}){
 const prefix=origin===boOrigin?"/api/bo/":"/api/tos-learning/";
 return new Request(origin+prefix+path,{method:"POST",headers:{origin,"content-type":"application/json","idempotency-key":key,cookie:"pino_staff_password_session=synthetic",...extra},body:JSON.stringify(body)});
}
test("registration exact receipt and one canonical password call, reject foreign or extra fields",async()=>{
 const x=fixture(receipt);const r=await handleStaffMissionCandidate(post(tosOrigin,base,{centerId:center,missionId:mission}),x.env,"TOS",base);
 assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"no-store");assert.deepEqual(await r.json(),{data:receipt});
 assert.deepEqual(x.calls,[{surface:"TOS",request:{method:"POST",path:base,body:{centerId:center,missionId:mission},idempotencyKey:key},token:"synthetic"}]);
 for(const bad of [{...receipt,centerId:id(99)},{...receipt,missionId:id(99)},{...receipt,personId:id(99)}]){
  const y=fixture(bad);assert.equal((await handleStaffMissionCandidate(post(tosOrigin,base,{centerId:center,missionId:mission}),y.env,"TOS",base)).status,502);assert.equal(y.calls.length,1);
 }
});
test("reject wrong host, origin, support, foreign fields, duplicate queries, no session",async()=>{
 const x=fixture(receipt);
 for(const [r,s,p,status] of [
  [post(boOrigin,base,{centerId:center,missionId:mission}),"TOS",base,404],
  [post(tosOrigin,base,{centerId:center,missionId:mission},{origin:boOrigin}),"TOS",base,403],
  [post(tosOrigin,base,{centerId:center,missionId:mission,actorId:id(99)}),"TOS",base,400],
  [post(tosOrigin,base,{centerId:center,missionId:mission},{cookie:"pino_support_session=synthetic; pino_staff_password_session=synthetic"}),"TOS",base,403],
  [post(tosOrigin,base,{centerId:center,missionId:mission},{cookie:""}),"TOS",base,401],
  [new Request(tosOrigin+"/api/tos-learning/"+catalog+"?centerId="+center+"&centerId="+center),"TOS",catalog,400],
  [post(tosOrigin,base,{centerId:center,missionId:mission,reason:"a".repeat(5000)}),"TOS",base,400]
 ] as const)assert.equal((await handleStaffMissionCandidate(r,x.env,s,p)).status,status);
 assert.equal(x.calls.length,0);
});
test("BO reopen exact selected Center and receipt; no automatic retry on conflict",async()=>{
 const event={id:id(8),assignmentId:assignment,version:3,action:"REOPEN",source:"BO",statusBefore:"COMPLETED",statusAfter:"ASSIGNED",reason:"Correct evidence",occurredAt:at};
 const path=base+"/"+assignment+"/reopen",body={centerId:center,expectedVersion:2,reason:"Correct evidence"};
 const x=fixture(event);assert.equal((await handleStaffMissionCandidate(post(boOrigin,path,body),x.env,"BO",path)).status,200);
 assert.deepEqual(x.calls[0]?.request,{method:"POST",path,resource:{centerId:center},body:{expectedVersion:2,reason:"Correct evidence"},idempotencyKey:key});
 const y=fixture({secret:"do not forward"},409),r=await handleStaffMissionCandidate(post(boOrigin,path,body),y.env,"BO",path);
 assert.equal(r.status,409);assert.deepEqual(await r.json(),{error:{code:"STAFF_MISSION_CONFLICT"}});assert.equal(y.calls.length,1);
});
test("TOS catalog typed page forwarded only to selected surface",async()=>{
 const item={id:mission,code:"TRAIN",name:"Training",version:3,plsValue:60,reconciliation:"READY",prerequisiteMissionId:null};
 const x=fixture({items:[item],nextCursor:null});
 const request=new Request(tosOrigin+"/api/tos-learning/"+catalog+"?centerId="+center+"&limit=10",{headers:{cookie:"pino_staff_password_session=synthetic"}});
 const r=await handleStaffMissionCandidate(request,x.env,"TOS",catalog);assert.equal(r.status,200);
 assert.deepEqual(x.calls[0]?.request,{method:"GET",path:catalog,body:{centerId:center,limit:10}});
 assert.deepEqual(await r.json(),{data:{items:[item],nextCursor:null}});
});
