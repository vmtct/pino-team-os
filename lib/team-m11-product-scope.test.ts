import test from "node:test";
import assert from "node:assert/strict";
import { isBoM11RetiredUiPath,isTosM11ProductionContext,M11_TOS_REQUIRED_APPS } from "./team-m11-product-scope";
import { decideHoProductionIngress,safeHoProductionReturnTo } from "./ho-production-admission";
import { handleHoProductionWorkerRequest } from "./ho-production-worker-routing";
import { handleBoOperationalReadRequest } from "./bo-read-handler";
import { authorizeTosV4Production,authorizeTosV4Staging,TosV4GateError,type TosV4GateEnv } from "./tos-v4-staging-gate";
import { decideHostBoundary } from "./host-boundary";
import type { HoEnv } from "./ho-auth";
const enabled={APP_ENV:"production",HO_PRODUCTION_ADMISSION:"enabled",HO_PRODUCTION_FOUNDER_USER_IDS:"synthetic-founder",HO_PRODUCTION_ACCESS_READS:"users-roles-audit-read-v1"};
const req=(path:string,method="GET",host="ho.pinohouse.art")=>new Request("https://"+host+path,{method,headers:{host,cookie:"pino_staff_password_session=synthetic-session",origin:"https://"+host}});
test("M11 HO new read wave default off; only three exact read-only module families",()=>{
 const legacy={...enabled,HO_PRODUCTION_ACCESS_READS:undefined};
 assert.equal(decideHoProductionIngress(req("/ho/system/roles"),{...enabled,HO_PRODUCTION_ACCESS_READS:"users-audit-read-v1"}),"deny");
 for(const p of ["/ho/system/users","/ho/system/roles","/ho/system/audit","/api/bo/access/users","/api/bo/access/roles","/api/bo/access/permissions","/api/bo/access/audit","/api/bo/access/roles/00000000-0000-4000-8000-000000000001"]){
  assert.equal(decideHoProductionIngress(req(p),legacy),"deny");
  assert.equal(decideHoProductionIngress(req(p),enabled),"application");
  for(const method of ["POST","PATCH","PUT","DELETE","OPTIONS"])assert.equal(decideHoProductionIngress(req(p,method),enabled),"deny");
 }
 for(const p of ["/api/ho/system/roles/create","/api/bo/access/roles/not-a-uuid","/api/bo/access/roles/00000000-0000-4000-8000-000000000001/update","/api/bo/access/permissions?limit=10","/ho/staff","/ho/system/users/child","/api/bo/access/users?centerId=wrong","/api/bo/access/audit?limit=101","/api/bo/access/audit?limit=10&limit=20","/api/bo/access/audit?payload=1","/ho/system/audit?record=abc"])assert.equal(decideHoProductionIngress(req(p),enabled),"deny",p);
 assert.equal(decideHoProductionIngress(req("/api/bo/access/audit?limit=25&offset=0&outcome=denied"),enabled),"application");
 assert.equal(decideHoProductionIngress(req("/ho/centers"),legacy),"application");
 assert.equal(safeHoProductionReturnTo("/ho/system/users?record=abc"),null);
 assert.equal(safeHoProductionReturnTo("/ho/system/users?record=abc",true),"/ho/system/users?record=abc");
 assert.equal(safeHoProductionReturnTo("/ho/system/users?record=%2F",true),null);
 assert.equal(safeHoProductionReturnTo("/ho/system/roles?record=00000000-0000-4000-8000-000000000001",true),"/ho/system/roles?record=00000000-0000-4000-8000-000000000001");
 assert.equal(safeHoProductionReturnTo("/ho/system/roles?record=not-a-uuid",true),null);
 assert.equal(decideHoProductionIngress(req("/staff-login?returnTo=%2Fho%2Fsystem%2Fusers"),legacy),"deny");
});
function hoEnv(actor="synthetic-founder",proof=true){
 const calls:string[]=[];
 const env:HoEnv={...enabled,PINO_BO_CORE:{async executeWithStaffPassword(request,token){
  assert.equal(token,"synthetic-session");assert.equal(request.method,"GET");calls.push(request.path);
  if(request.path==="context")return{status:200,requestId:"context",body:{data:{userId:actor,email:"test@example.invalid",surface:"BO",entitled:true,permissionKeys:["access.user.view","access.role.view","access.audit.view"]}}};
  if(request.path==="ho/admission")return{status:proof?200:403,requestId:"admission",body:{data:{admitted:proof}}};
  if(request.path==="access/users")return{status:200,requestId:"users",body:{data:[{id:"synthetic-user"}]}};
  if(request.path==="access/roles"||request.path==="access/permissions")return{status:200,requestId:"roles",body:{data:[]}};
  if(request.path==="access/roles/00000000-0000-4000-8000-000000000001")return{status:200,requestId:"role",body:{data:{id:"00000000-0000-4000-8000-000000000001",permissionKeys:["team.bo.access"]}}};
  if(request.path==="access/audit")return{status:200,requestId:"audit",body:{data:[{id:"e",occurredAt:"time",requestId:"r",actorType:"staff",actorId:"synthetic-user",action:"access.test",subjectType:"role",subjectId:"x",outcome:"denied",payload:{sensitive:"must-not-return"}}],page:{limit:25,offset:0,total:1,page:1,pageCount:1,hasPrevious:false,hasNext:false}}};
  throw Error("unexpected read "+request.path);
 }}};
 return {env,calls};
}
test("M11 HO BFF reuses real canonical Founder proof and preserves audit redaction",async()=>{
 const f=hoEnv();
 const users=await handleBoOperationalReadRequest(req("/api/bo/access/users"),f.env,"access/users");
 assert.equal(users.status,200);assert.deepEqual(f.calls,["context","ho/admission","access/users"]);
 const audit=await handleBoOperationalReadRequest(req("/api/bo/access/audit?limit=25&offset=0"),f.env,"access/audit");
 assert.equal(audit.status,200);assert.equal((await audit.json()).data[0].payload,undefined);
 assert.deepEqual(f.calls,["context","ho/admission","access/users","context","ho/admission","access/audit"]);
 for(const path of ["access/roles","access/roles/00000000-0000-4000-8000-000000000001","access/permissions"]){
  const r=await handleBoOperationalReadRequest(req("/api/bo/"+path),f.env,path);assert.equal(r.status,200);assert.deepEqual(f.calls.slice(-3),["context","ho/admission",path]);
 }
});
test("M11 HO BFF denies non-Founder, revoked proof, wrong origin/Host, missing flag and malformed query",async()=>{
 const manager=hoEnv("synthetic-manager");
 assert.equal((await handleBoOperationalReadRequest(req("/api/bo/access/users"),manager.env,"access/users")).status,403);
 assert.deepEqual(manager.calls,["context"]);
 const revoked=hoEnv("synthetic-founder",false);
 assert.equal((await handleBoOperationalReadRequest(req("/api/bo/access/users"),revoked.env,"access/users")).status,403);
 assert.deepEqual(revoked.calls,["context","ho/admission"]);
 const f=hoEnv();
 const off={...f.env,HO_PRODUCTION_ACCESS_READS:undefined};
 assert.equal((await handleBoOperationalReadRequest(req("/api/bo/access/users"),off,"access/users")).status,404);
 assert.equal((await handleBoOperationalReadRequest(req("/api/bo/access/audit?payload=1"),f.env,"access/audit")).status,404);
 const wrong=new Request("https://ho.pinohouse.art/api/bo/access/users",{headers:{host:"bo.pinohouse.art",cookie:"pino_staff_password_session=synthetic-session"}});
 assert.equal((await handleBoOperationalReadRequest(wrong,f.env,"access/users")).status,404);
 assert.deepEqual(f.calls,[]);
});
test("M11 BO production-only three retired UI families are denied before assets/app; preserve assignment and shared Posts",async()=>{
 for(const p of ["/bo/content","/bo/content/child","/BO/CONTENT","/bo%2fcontent","/bo/system/policies","/bo/training/builder","/bo/training/builder/child"]){
  assert.equal(isBoM11RetiredUiPath(p),true,p);
  assert.equal(decideHostBoundary("bo.pinohouse.art",p,"GET").action,"not_found");
  let calls=0;const r=await handleHoProductionWorkerRequest(req(p,"GET","bo.pinohouse.art"),{ASSETS:{fetch:async()=>{calls++;return new Response("asset")}}},async()=>{calls++;return new Response("app")},async()=>{calls++;return new Response("legacy")});
  assert.equal(r.status,404);assert.equal(calls,0);
 }
 for(const p of ["/bo/training","/bo/piner-posts","/bo/workforce-shift-plans","/api/bo/workforce/training","/api/bo/content/posts"]){assert.equal(isBoM11RetiredUiPath(p),false,p)}
 assert.notEqual(decideHostBoundary("bo.staging.pinohouse.art","/bo/content","GET").action,"not_found");
});
const center="00000000-0000-4000-8000-000000000001";
const good={userId:"synthetic-staff-user",staffMemberId:"synthetic-staff",founderMode:false,centers:[{id:center}]};
function tosEnv(data:unknown=good,status=200){
 const calls:string[]=[];
 const env:TosV4GateEnv={APP_ENV:"production",TOS_PRODUCTION_ADMISSION:"m11-six-app-v1",PINO_WORKFORCE_CORE:{async executeWithStaffPassword(request,token){assert.equal(token,"synthetic-session");assert.deepEqual(request,{method:"GET",path:"/context"});calls.push(request.path);return{status,requestId:"context",body:{data,error:{code:"DENIED"}}}}}};
 return{env,calls};
}
const tosHeaders=(host="tos.pinohouse.art",cookie="pino_staff_password_session=synthetic-session")=>new Headers({host,cookie});
test("M11 TOS helper uses native real password-context contract only; no production mount inferred",async()=>{
 const f=tosEnv();assert.equal(isTosM11ProductionContext("tos.pinohouse.art",f.env),true);
 assert.deepEqual(await authorizeTosV4Production(tosHeaders(),f.env),good);assert.deepEqual(f.calls,["/context"]);
 assert.equal(M11_TOS_REQUIRED_APPS.length,6);
 assert.equal(decideHostBoundary("tos.pinohouse.art","/tos-v4").action,"not_found");
 assert.equal(decideHostBoundary("tos.pinohouse.art","/tos/shift/today").action,"not_found");
 assert.deepEqual(await authorizeTosV4Staging(tosHeaders("tos.staging.pinohouse.art"),{...f.env,APP_ENV:"staging"}),good);
});
test("M11 TOS helper denies wrong hosts, absent admission, support sessions, no real staff and invalid Center scope",async()=>{
 const f=tosEnv();for(const host of ["bo.pinohouse.art","ho.pinohouse.art","tos.staging.pinohouse.art","tos.pinohouse.art:443","tos.pinohouse.art.","tos.pinohouse.art.evil"]){await assert.rejects(authorizeTosV4Production(tosHeaders(host),f.env),(e:unknown)=>e instanceof TosV4GateError&&e.status===404)}
 await assert.rejects(authorizeTosV4Production(tosHeaders(),{...f.env,TOS_PRODUCTION_ADMISSION:undefined}),(e:unknown)=>e instanceof TosV4GateError&&e.status===404);
 await assert.rejects(authorizeTosV4Production(tosHeaders("tos.pinohouse.art","pino_support_session=synthetic-support"),f.env),(e:unknown)=>e instanceof TosV4GateError&&e.status===403);assert.deepEqual(f.calls,[]);
 for(const data of [{...good,founderMode:true},{...good,staffMemberId:null},{...good,centers:[]},{...good,centers:[{id:"wrong"}]},{...good,centers:[{id:center},{id:center}]}]){
  const x=tosEnv(data);await assert.rejects(authorizeTosV4Production(tosHeaders(),x.env),(e:unknown)=>e instanceof TosV4GateError&&e.status===403);
 }
});
