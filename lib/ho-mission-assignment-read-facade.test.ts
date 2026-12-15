import test from "node:test";
import assert from "node:assert/strict";
import {handleHoMissionAssignmentRead as read,type HoMissionAssignmentReadEnv} from "./ho-mission-assignment-read-facade";
import {BoShellGateError} from "./bo-shell-gate";
import {decideHostBoundary} from "./host-boundary";
import type {FounderRequest} from "./founder-core";
import type {TeamCredential} from "./team-auth";

const center="01a2724a-8c36-7c8f-ad95-d9e3521fff6d",id="01a279fc-430f-7b5e-9fae-f247992694c1",student="01a27991-0de8-7076-8273-a3f45f25b675";
const host="ho.staging.pinohouse.art",root="https://"+host+"/api/ho/learning/mission-assignments";
function setup(){
 const calls:{request:FounderRequest;token:string}[]=[];
 const admissionCalls:string[]=[];
 let founder=true,password=true,coreStatus=200,requestId="request-qa";
 const env={APP_ENV:"staging",PINO_CORE:{
  executeWithStaffPassword(request:FounderRequest,token:string){
   calls.push({request,token});
   return Promise.resolve({status:coreStatus,body:{data:{id,centerId:center,status:"ASSIGNED",version:1}},requestId});
  },
 }} as unknown as HoMissionAssignmentReadEnv;
 const admission={
  authorize(){admissionCalls.push("founder");return founder?Promise.resolve():Promise.reject(new BoShellGateError(403,"denied"));},
  credential():Promise<TeamCredential>{admissionCalls.push("credential");return Promise.resolve(password?{kind:"password",token:"synthetic-test-token"}:{kind:"support",token:"synthetic-support-token"});},
 };
 const invoke=(url=root+"?centerId="+center,segments:string[]=[],method="GET",header=host)=>
  read(new Request(url,{method,headers:{host:header}}),env,segments,admission);
 return {env,calls,admissionCalls,invoke,deny:()=>{founder=false;},support:()=>{password=false;},setCoreStatus:(v:number)=>{coreStatus=v;},badResponse:()=>{requestId="";}};
}
test("PAP-2865 forwards only canonical HO GET filters to exact Founder RPC path",async()=>{
 const x=setup();
 const result=await x.invoke(root+"?centerId="+center+"&studentId="+student+"&status=ASSIGNED&limit=1&offset=0");
 assert.equal(result.status,200);
 assert.equal(result.headers.get("cache-control"),"no-store");
 assert.equal(result.headers.get("x-request-id"),"request-qa");
 assert.deepEqual(x.calls[0]?.request,{method:"GET",path:"learning/mission-assignments",body:{centerId:center,studentId:student,status:"ASSIGNED",limit:1,offset:0}});
 assert.deepEqual(x.admissionCalls,["founder","credential"]);
 const detail=await x.invoke(root+"/"+id+"?centerId="+center,[id]);
 assert.equal(detail.status,200);
 assert.deepEqual(x.calls[1]?.request,{method:"GET",path:"learning/mission-assignments/"+id,body:{centerId:center}});
 assert.equal((await detail.json()).data.version,1);
});
test("PAP-2865 rejects wrong host, non-GET, unknown paths and production before authentication",async()=>{
 const x=setup();
 for(const method of ["POST","PATCH","PUT","DELETE","HEAD","OPTIONS"])assert.equal((await x.invoke(root+"?centerId="+center,[],method)).status,404);
 for(const otherHost of ["bo.staging.pinohouse.art","tos.staging.pinohouse.art","ho.pinohouse.art","ho.staging.pinohouse.art.invalid"])
  assert.equal((await x.invoke(root.replace(host,otherHost)+"?centerId="+center,[],"GET",otherHost)).status,404);
 assert.equal((await x.invoke(root+"?centerId="+center,[],"GET","bo.staging.pinohouse.art")).status,404);
 assert.equal((await x.invoke(root+"/"+id+"/extra?centerId="+center,[id,"extra"])).status,404);
 assert.equal((await x.invoke(root+"/not-an-id?centerId="+center,["not-an-id"])).status,404);
 Object.assign(x.env,{APP_ENV:"production"});
 assert.equal((await x.invoke()).status,404);
 assert.deepEqual(x.admissionCalls,[]);assert.equal(x.calls.length,0);
});
test("PAP-2865 validates explicit Center, duplicate/unknown filters and bounded paging",async()=>{
 const x=setup();
 for(const q of ["","?centerId=bad","?centerId="+center+"&centerId="+center,"?centerId="+center+"&limit=0","?centerId="+center+"&limit=101","?centerId="+center+"&offset=10001","?centerId="+center+"&status=COMPLETED","?centerId="+center+"&studentId=bad","?centerId="+center+"&private=true"])
  assert.equal((await x.invoke(root+q)).status,400,q);
 assert.equal((await x.invoke(root+"/"+id+"?centerId="+center+"&limit=1",[id])).status,400);
 assert.deepEqual(x.admissionCalls,[]);assert.equal(x.calls.length,0);
});
test("PAP-2865 enforces Founder admission, password credential and Core denial",async()=>{
 const x=setup();x.deny();assert.equal((await x.invoke()).status,403);assert.deepEqual(x.admissionCalls,["founder"]);assert.equal(x.calls.length,0);
 const y=setup();y.support();assert.equal((await y.invoke()).status,401);assert.equal(y.calls.length,0);
 const z=setup();z.setCoreStatus(403);assert.equal((await z.invoke()).status,403);assert.equal(z.calls.length,1);
 const w=setup();w.badResponse();assert.equal((await w.invoke()).status,502);
});

test("PAP-2865 exact native HO Assignment host fence preserves BO and TOS boundaries",()=>{
 const prefix="/api/ho/learning/mission-assignments";
 for(const path of [prefix,prefix+"/"+id]){
  assert.deepEqual(decideHostBoundary(host,path,"GET"),{action:"next"});
  for(const method of ["HEAD","OPTIONS","POST","PUT","PATCH","DELETE"])
   assert.deepEqual(decideHostBoundary(host,path,method),{action:"not_found"});
  for(const h of ["bo.staging.pinohouse.art","tos.staging.pinohouse.art","bo.pinohouse.art","ho.pinohouse.art","localhost","ho.staging.pinohouse.art.evil.test"])
   assert.deepEqual(decideHostBoundary(h,path,"GET"),{action:"not_found"});
 }
 for(const bad of [prefix+"/",prefix+"/bad",prefix+"/"+id+"/",prefix+"/"+id+"/history",prefix+"/"+id+"/reopen",prefix+"/"+id+"%2Fextra",prefix.replace("assignments","Assignments")])
  assert.deepEqual(decideHostBoundary(host,bad,"GET"),{action:"not_found"});
 const bo="/api/bo/learning/mission-assignments/"+id;
 assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art",bo,"GET"),{action:"next"});
 assert.deepEqual(decideHostBoundary(host,bo,"GET"),{action:"not_found"});
 assert.deepEqual(decideHostBoundary("tos.staging.pinohouse.art",bo,"GET"),{action:"not_found"});
});
