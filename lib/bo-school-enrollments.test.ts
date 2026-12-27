import test from "node:test";
import assert from "node:assert/strict";
import { handleBoSchoolEnrollments } from "./bo-school-enrollments";
import { BO_SKELETON_HOST } from "./bo-skeleton";
import type { BoAccessRequest } from "./bo-core";
const id=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
function fixture(denyPath?:string,status=403,schedule?:unknown){
 const calls:BoAccessRequest[]=[];
 const env={APP_ENV:"staging",BO_UI_ONLY:"enabled",PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest){calls.push(r);if(r.path===denyPath)return {status,requestId:"denied",body:{error:{code:"DENIED"}}};
  const body=r.path==="subscriptions/center-directory"?{schedule,items:[{id:id(1),centerId,studentProfileId:id(2),studentDisplayName:"Fixture Student",pathDisplayName:"Art"}],limit:100,nextCursor:{createdAt:"2026-10-25T00:00:00Z",id:id(1)}}:
  {student:{id:id(2)},guardians:[{secret:"DO_NOT_EXPOSE"}],subscriptions:[{subscription:{id:id(1)},enrollments:[{id:id(3),subscriptionId:id(1),runningClassId:id(4),runningClassName:"Fixture Class",effectiveFromLocalDate:"2026-10-25",effectiveUntilExclusiveLocalDate:null,plannedEntryLocalTime:null,plannedDurationMinutes:null,weekdayIso:3,scheduleStartsLocal:"09:00",scheduleEndsLocal:"10:00",createdAt:"2026-10-25T00:00:00Z",updatedAt:"2026-10-26T00:00:00Z",internalSecret:"DO_NOT_EXPOSE"}]},{subscription:{id:id(99)},enrollments:[{id:id(98),subscriptionId:id(99)}]}]};
  return {status:200,requestId:"fixture",body:{data:body}};
 }}};return {env,calls};
}
const centerId=id(88);
test("schedule uses one authorized read and rejects incomplete or foreign bindings", async()=>{
 const group={studentId:id(2),subscriptionId:id(1),enrollments:[{id:id(3),subscriptionId:id(1),runningClassId:id(4),runningClassName:"Class"}]};
 for(const schedule of [[group],[],[{...group,studentId:id(90)}],[group,group],null]){
  const {env,calls}=fixture(undefined,403,schedule);
  const response=await handleBoSchoolEnrollments(request(),env);
  assert.equal(calls.length,1);
  assert.equal((calls[0].body as {includeSchedule:boolean}).includeSchedule,true);
  if(schedule?.[0]===group&&schedule.length===1)assert.equal((await response.json()).data.items.length,1);
  else assert.equal(response.ok,false);
 }
});
const request=(query="",cookie=true)=>new Request(`https://${BO_SKELETON_HOST}/api/bo/school/enrollments?centerId=${centerId}${query?"&"+query.replace(/^\?/,""):""}`,{headers:cookie?{cookie:"pino_staff_password_session=fixture"}:{}});
test("enrollment projection binds subscription/class IDs, preserves cursor and redacts lifecycle private data",async()=>{
 const {env,calls}=fixture();const r=await handleBoSchoolEnrollments(request(),env);assert.equal(r.status,200);const body=await r.json();
 assert.equal(body.data.items.length,1);
 assert.equal(body.data.items[0].weekdayIso,3);assert.equal(body.data.items[0].scheduleStartsLocal,'09:00');assert.equal(body.data.items[0].scheduleEndsLocal,'10:00');assert.equal(body.data.items[0].createdAt,'2026-10-25T00:00:00Z');assert.equal(body.data.items[0].updatedAt,'2026-10-26T00:00:00Z');assert.equal(body.data.items[0].subscriptionDisplayName,'Art');assert.equal(body.data.items[0].subscriptionId,id(1));assert.equal(body.data.items[0].runningClassId,id(4));assert.equal(body.data.nextCursor.id,id(1));assert.doesNotMatch(JSON.stringify(body),/DO_NOT_EXPOSE|guardians|internalSecret/);
 assert.deepEqual(calls.map(r=>[r.method,r.path]),[["GET","subscriptions/center-directory"],["GET",`students/${id(2)}/lifecycle`]]);
 assert.equal((calls[0]?.body as {centerId?:string}|undefined)?.centerId,centerId);
 assert.equal(calls[1]?.resource?.centerId,centerId);
 assert.equal(r.headers.get("cache-control"),"private, no-store");
});
test("enrollment directory enforces existing auth and propagates subscription/lifecycle denials without partial rows",async()=>{
 const unauth=fixture();assert.equal((await handleBoSchoolEnrollments(request("",false),unauth.env)).status,401);assert.equal(unauth.calls.length,0);
 for(const [path,status] of [["subscriptions/center-directory",403],[`students/${id(2)}/lifecycle`,409]] as const){const f=fixture(path,status);const r=await handleBoSchoolEnrollments(request(),f.env);assert.equal(r.status,status);assert.equal((await r.json()).data,undefined);}
});
test("enrollment projection rejects unknown/duplicate queries and never activates on production",async()=>{
 for(const query of ["?limit=101","?limit=1&limit=2","?userId=forged","?permission=admin"]){const f=fixture();assert.equal((await handleBoSchoolEnrollments(request(query),f.env)).status,400);assert.equal(f.calls.length,0);}
 const f=fixture();assert.equal((await handleBoSchoolEnrollments(new Request("https://bo.pinohouse.art/api/bo/school/enrollments"),f.env)).status,404);assert.equal(f.calls.length,0);
});

test("enrollment projection bounds fan-out while reducing high-cardinality latency", async () => {
 const count=32, subscriptions=Array.from({length:count},(_,i)=>({id:id(i+1),centerId,studentProfileId:id(i+101),studentDisplayName:"Fixture",pathDisplayName:"Art"}));
 let inFlight=0,peak=0,lifecycleReads=0;
 const env={APP_ENV:"staging",BO_UI_ONLY:"enabled",PINO_BO_CORE:{
  async executeWithStaffPassword(request:BoAccessRequest){
   if(request.path==="subscriptions/center-directory") return {status:200,requestId:"p",body:{data:{items:subscriptions,limit:100,nextCursor:null}}};
   const studentId=request.path.split("/")[1];
   const sub=subscriptions.find(x=>x.studentProfileId===studentId);
   if(!sub) return {status:403,requestId:"denied",body:{error:{code:"DENIED"}}};
   lifecycleReads++;inFlight++;peak=Math.max(peak,inFlight);
   await new Promise(resolve=>setTimeout(resolve,8));inFlight--;
   return {status:200,requestId:"p",body:{data:{student:{id:studentId},subscriptions:[{
    subscription:{id:sub.id},enrollments:[{id:id(500+subscriptions.indexOf(sub)),subscriptionId:sub.id,runningClassId:id(800),runningClassName:"Fixture Class"}]
   }]}}};
  }
 }};
 const response=await handleBoSchoolEnrollments(request(),env);
 assert.equal(response.status,200);
 const payload=await response.json();
 assert.equal(payload.data.items.length,count);
 assert.equal(lifecycleReads,count);
 assert.ok(peak<=8 && peak>=6,"bounded parallelism should not serialize or exceed the cap: "+peak);
});

test("PAP-1335: Enrollments BFF requires one canonical Center before any Core read", async () => {
 for(const query of ["", "?centerId=forged", "?centerId="+centerId+"&centerId="+id(89), "?centerId="+centerId+"&unknown=1"]){
   const f=fixture();
   const r=await handleBoSchoolEnrollments(new Request("https://"+BO_SKELETON_HOST+"/api/bo/school/enrollments"+query,{headers:{cookie:"pino_staff_password_session=fixture"}}),f.env);
   assert.equal(r.status,400);
   assert.equal(f.calls.length,0);
 }
});
test("PAP-1335: BFF never retries unscoped after Core denies selected Center", async () => {
 const f=fixture("subscriptions/center-directory",403);
 const res=await handleBoSchoolEnrollments(request(),f.env);
 assert.equal(res.status,403);
 assert.equal(f.calls.length,1);
 assert.equal((f.calls[0]?.body as {centerId?:string}|undefined)?.centerId,centerId);
});

test("PAP-2181: canonical owner directory is authoritative, legacy-only subscription never becomes an Enrollment link",async()=>{
 const calls:BoAccessRequest[]=[];
 const env={APP_ENV:"staging",BO_UI_ONLY:"enabled",PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest){
  calls.push(r);
  assert.equal(r.path,"subscriptions/center-directory");
  return {status:200,requestId:"fixture",body:{data:{items:[],limit:100,nextCursor:null}}};
 }}};
 const response=await handleBoSchoolEnrollments(request(),env);
 assert.equal(response.status,200);
 assert.deepEqual((await response.json()).data.items,[]);
 assert.equal(calls.length,1);
 assert.equal(calls[0]?.resource?.centerId,centerId);
});

test("PAP-2181: missing or foreign owner attestation fails closed before any lifecycle read",async()=>{
 for(const owner of [undefined,id(89)]){
  const calls:BoAccessRequest[]=[];
  const env={APP_ENV:"staging",BO_UI_ONLY:"enabled",PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest){
   calls.push(r);
   assert.equal(r.path,"subscriptions/center-directory");
   return {status:200,requestId:"fixture",body:{data:{items:[{id:id(1),centerId:owner,studentProfileId:id(2),studentDisplayName:"Fixture",pathDisplayName:"Art"}],limit:100,nextCursor:null}}};
  }}};
  const response=await handleBoSchoolEnrollments(request(),env);
  assert.equal(response.status,503);
  assert.equal((await response.json()).data,undefined);
  assert.equal(calls.length,1);
 }
});