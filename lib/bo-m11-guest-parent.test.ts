import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {handleBoMyTimeGuestRequest,type BoMyTimeGuestEnv} from "./bo-mytime-guest-handler";
import {handleBoOperationalReadRequest} from "./bo-read-handler";
import {handleBoWriteRequest} from "./bo-write-handler";
import {boProductionGuestSession} from "./workspace-adapters/session";
import {boProductionGuestNavigation,browserTddNavigation} from "./workspace-adapters/navigation";
import {queryDefault} from "../app/bo/mytime-guests/schema";
import {M11_GUEST_API as guest,M11_PARENT_API as parent} from "./bo-m11-guest-parent-contract";
import type {BoAccessRequest} from "./bo-core";
const id="019d2144-0000-7000-8000-000000000001",actor="019d2144-0000-7000-8000-000000000002",other="019d2144-0000-7000-8000-000000000003",host="bo.pinohouse.art",origin="https://"+host,q="?centerId="+id;
const env={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
function req(path:string,method="GET",body?:object,headers:Record<string,string>={}){
 return new Request(origin+path,{method,headers:{host,origin,cookie:"pino_staff_password_session=synthetic","content-type":"application/json","x-pino-expected-actor":actor,"idempotency-key":"guest-test-2706-0001",...headers},...(body?{body:JSON.stringify(body)}:{})});
}
test("PAP-2706 Guest and Parent exact pages and admitted Core routes, no fixture or unfinished action",()=>{
 for(const p of ["/bo/guests"+q,"/bo/guests"+q+"&record="+other,"/bo/parents"+q+"&record="+other])assert.equal(decideM11ShellRequest(req(p),env).kind,"bo-native");
 for(const [p,m] of [[guest+q,"GET"],[guest+q,"POST"],[guest+"/"+other+q,"PATCH"],[guest+"/"+other+"/history"+q,"GET"],[parent+"/directory"+q+"&limit=100&offset=0","GET"],[parent+"/"+other+"/detail"+q,"GET"],[parent+q,"POST"],[parent+"/"+other+q,"PATCH"]])assert.equal(decideM11ShellRequest(req(p!,m!),env).kind,"bo-native-api");
 for(const [p,m] of [[guest,"GET"],[guest+q+"&limit=101","GET"],[guest+"/"+other+"/history"+q,"PATCH"],[guest+"/publish"+q,"POST"],[parent+"/directory","GET"],[parent+"/directory"+q+"&centerId="+other,"GET"],[parent+"/"+other+"/detail"+q+"&limit=10","GET"],["/bo/parents?record=PARENT-MOCK-001","GET"],["/bo/guests?m1Preview=1","GET"]])assert.equal(decideM11ShellRequest(req(p!,m!),env).kind,"deny");
 assert.equal(decideM11ShellRequest(req(parent+"/"+other+"/custom-attributes"+q,"PATCH"),env).kind,"legacy");
 assert.equal(decideM11ShellRequest(req(parent,"GET"),env).kind,"legacy");
 assert.equal(decideM11ShellRequest(req("/bo/guests"),{...env,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"bo");
 assert.equal(decideM11ShellRequest(req(guest+q,"POST",{}, {origin:"https://evil.invalid"}),env).kind,"deny");
});
test("PAP-2706 Guest BFF forwards only verified actor, selected Center and independent permissions",async()=>{
 const calls:BoAccessRequest[]=[];let grants=["identity.mytime_guest.view","identity.mytime_guest.edit","identity.mytime_guest.create","access.audit.view"],actualActor=actor;
 const e:BoMyTimeGuestEnv={...env,PINO_BO_CORE:{async executeWithStaffPassword(r,t){assert.equal(t,"synthetic");assert.deepEqual(r.resource,{centerId:id});if(r.path==="context")return {status:200,requestId:"context",body:{data:{userId:actualActor,staffMemberId:actor,surface:"BO",entitled:true,permissionKeys:grants}}};calls.push(r);return {status:200,requestId:"core",body:{data:{}}};}}};
 const dispatch=(r:Request,x=e)=>handleBoMyTimeGuestRequest(r,x,new URL(r.url).pathname.slice("/api/bo/".length));
 assert.equal((await dispatch(req(guest+q))).status,200);
 assert.equal((await dispatch(req(guest+"/"+other+"/history"+q))).status,200);
 assert.equal((await dispatch(req(guest+q,"POST",{name:"Synthetic",gender:"MALE",category:"MINOR",guardian:{parentUserId:other,relationship:"PARENT"}}))).status,200);
 assert.equal((await dispatch(req(guest+"/"+other+q,"PATCH",{name:"Synthetic Updated",expectedVersion:1}))).status,200);
 assert.deepEqual(calls.at(-2)?.body,{name:"Synthetic",gender:"MALE",category:"MINOR",guardian:{parentUserId:other,relationship:"PARENT"}});
 const n=calls.length;grants=["identity.mytime_guest.view"];
 assert.equal((await dispatch(req(guest+q,"POST",{name:"Synthetic"}))).status,403);
 assert.equal((await dispatch(req(guest+"/"+other+"/history"+q))).status,403);
 actualActor=other;assert.equal((await dispatch(req(guest+q))).status,403);
 assert.equal((await dispatch(req(guest+q,"GET",undefined,{cookie:"pino_support_session=x"}))).status,401);
 assert.equal((await dispatch(req(guest+q),{...e,BO_PRODUCTION_NATIVE_BE:"disabled"})).status,404);
 assert.equal(calls.length,n);
});
test("PAP-2706 Parent existing BFF keeps selected Center and rejects unscoped or cross-origin commands",async()=>{
 const calls:BoAccessRequest[]=[];const e={...env,PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest,t:string){assert.equal(t,"synthetic");calls.push(r);return {status:200,requestId:"core",body:{data:{}}};}}};
 assert.equal((await handleBoOperationalReadRequest(req(parent+"/directory"+q),e,"identity/parents/directory")).status,200);
 assert.equal((await handleBoWriteRequest(req(parent+"/"+other+q,"PATCH",{displayName:"Synthetic",expectedVersion:1}),e,"identity/parents/"+other)).status,200);
 assert.deepEqual(calls.map(x=>x.resource),[{centerId:id},{centerId:id}]);
 const n=calls.length;assert.equal((await handleBoOperationalReadRequest(req(parent+"/directory"),e,"identity/parents/directory")).status,404);
 assert.equal((await handleBoWriteRequest(req(parent+"/"+other+q,"PATCH",{displayName:"Synthetic",expectedVersion:1},{origin:"https://evil.invalid"}),e,"identity/parents/"+other)).status,404);
 assert.equal(calls.length,n);
});
test("PAP-2706 Guest client transport is bounded to verified same actor and scope and exact Guardian reads/create",async()=>{
 const seen:string[]=[];const signal=new AbortController().signal;
 const session=boProductionGuestSession(origin,async(input,init)=>{const u=new URL(String(input));seen.push(u.pathname);if(u.pathname==="/api/bo/context")return Response.json({data:{surface:"BO",entitled:true,userId:actor,permissionKeys:["team.bo.access","identity.mytime_guest.view"]}});if(u.pathname==="/api/bo/centers")return Response.json({data:[{id}]});if(u.pathname===guest)assert.equal(new Headers(init?.headers).get("x-pino-expected-actor"),actor);return Response.json({data:{}});},{id,source:"centers"},actor);
 await assert.rejects(session.transport(guest+q));
 await session.refresh(signal);await session.transport(guest+q);await session.transport(parent+"/directory"+q);
 const n=seen.length;
 await assert.rejects(session.transport(guest+"?centerId="+other));await assert.rejects(session.transport(parent+"/"+other+q,{method:"PATCH"}));await assert.rejects(session.transport("/api/bo/learning/piner-posts"+q));
 assert.equal(seen.length,n);session.dispose();await assert.rejects(session.transport(guest+q));
});
test("PAP-2706 Guest and Parent use native authenticated renderer rather than fixture or global stage flag",()=>{
 const guest=readFileSync("app/bo/mytime-guests/MyTimeGuestsRuntime.tsx","utf8"),parent=readFileSync("app/bo/parents/page.tsx","utf8"),layout=readFileSync("app/bo/layout.tsx","utf8");
 assert.match(guest,/BoMyTimeGuestsLive production actorId={actor.userId}/);
 assert.match(parent,/ParentStagingEntry actorId={actor.userId} actorEmail={actor.email} production={production}/);
 assert.match(layout,/productionNativeParent={productionNativeParent}/);
});

test("PAP-2706 Guest Production navigation preserves real deep links, ordinary navigation remains Stage-only",()=>{
 const keys=["location","history","window"] as const,prior=keys.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
 let u=new URL(origin+"/bo/guests"+q+"&record="+other),state:Record<string,unknown>={};const w=new EventTarget();
 try{
  Object.defineProperty(globalThis,"location",{configurable:true,get:()=>u});
  Object.defineProperty(globalThis,"window",{configurable:true,value:w});
  Object.defineProperty(globalThis,"history",{configurable:true,value:{get state(){return state},pushState(s:Record<string,unknown>,_:string,p:string){state=s;u=new URL(p,u)},replaceState(s:Record<string,unknown>,_:string,p:string){state=s;u=new URL(p,u)}}});
  assert.throws(()=>browserTddNavigation("BO","guests",queryDefault));
  const nav=boProductionGuestNavigation(queryDefault);assert.equal(nav.read().recordId,other);
  nav.change({kind:"detail",recordId:other,tab:"history",query:queryDefault});assert.equal(nav.read().kind,"detail");assert.equal(nav.read().tab,"history");
  assert.throws(()=>nav.change({kind:"drawer",recordId:"GUEST-MOCK-001",tab:"overview",query:queryDefault}));
  nav.change({kind:"table",tab:"overview",query:queryDefault});assert.equal(u.search,q);
  for(const url of [origin+"/bo/mytime-guests"+q,origin+"/bo/guests?record=GUEST-MOCK-001","https://ho.pinohouse.art/bo/guests"+q]){u=new URL(url);assert.throws(()=>boProductionGuestNavigation(queryDefault));}
 }finally{for(let i=0;i<keys.length;i++){const d=prior[i];if(d)Object.defineProperty(globalThis,keys[i],d);else Reflect.deleteProperty(globalThis,keys[i]);}}
});
