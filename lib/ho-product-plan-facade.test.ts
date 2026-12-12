import test from "node:test";
import assert from "node:assert/strict";
import {handleHoProductPlans} from "./ho-product-plan-facade";
import type {HoWorldEnv} from "./ho-world-handler";
import {planHost,planActorHeader,planRequest,parseCatalogBody,createPlanBrowserPort} from "../app/ho/billing/product-plans/product-plan-http-contract";
import {catalogPath} from "../app/ho/billing/product-plans/product-plan-native-contract";
const actor="01900000-0000-7000-8000-000000000001",id="01900000-0000-7000-8000-000000000002",other="01900000-0000-7000-8000-000000000003";
const at="2026-11-26T00:00:00.000Z",origin="https://"+planHost;
const dto={id,displayName:"Gói học",createdByUserId:null,updatedByUserId:actor,cadence:1,termWeeks:12,purchasedUnits:12,listPriceMinor:100,currency:"VND",enabled:true,badge:"STANDARD",createdAt:at,updatedAt:at,version:2,private:"never"};
const grants=["team.bo.access","billing.view","billing.manage"];
function setup(options:{admitted?:boolean;secondActor?:string;permissionKeys?:string[];domain?:()=>unknown}={}){
 let contexts=0;const calls:{method:string;path:string;body?:unknown}[]=[],boCalls:string[]=[];
 const env:HoWorldEnv={APP_ENV:"staging",HO_PILOT_FOUNDER_USER_IDS:actor,PINO_BO_CORE:{async executeWithStaffPassword(req,token){
  boCalls.push(req.path);
  if(token!=="synthetic")return {status:401,body:{},requestId:"test"};
  if(req.path==="context")return {status:200,body:{data:{userId:++contexts>1?options.secondActor??actor:actor,email:"fixture@example.invalid",surface:"BO",entitled:true,permissionKeys:options.permissionKeys??grants}},requestId:"test"};
  if(req.path==="ho/admission")return {status:options.admitted===false?403:200,body:{data:{admitted:options.admitted!==false}},requestId:"test"};
  return {status:404,body:{},requestId:"test"};
 }},PINO_HO_WORLD_CORE:{async executeWithStaffPassword(req,token){
  if(token!=="synthetic")return {status:401,body:{},requestId:"test"};
  calls.push(req);
  if(!req.path.startsWith("ho/billing/product-plans"))return {status:404,body:{},requestId:"test"};
  return {status:200,body:{data:options.domain?options.domain():req.path==="ho/billing/product-plans"?[dto]:dto},requestId:"test"};
 }}};
 return {env,calls,boCalls};
}
function req(suffix="",method="GET",body:unknown={expectedVersion:1,listPriceMinor:100},headers:Record<string,string>={}){
 return new Request(origin+catalogPath+suffix,{method,headers:{host:planHost,cookie:"pino_staff_password_session=synthetic",[planActorHeader]:actor,origin,"content-type":"application/json",...headers},...(method==="PATCH"?{body:JSON.stringify(body)}:{})});
}
test("exact path and query grammar, only six patch fields",()=>{
 for(const [p,m] of [[catalogPath,"GET"],[catalogPath+"/"+id,"PATCH"],[catalogPath+"/"+id+"/subscriptions?limit=100&after="+other,"GET"]])assert.ok(planRequest(p,m));
 for(const [p,m] of [[catalogPath,"PATCH"],[catalogPath+"/"+id,"DELETE"],[catalogPath+"/"+id+"?limit=1","GET"],[catalogPath+"/"+id+"/history?limit=101","GET"],[catalogPath+"/"+id+"/history?limit=1&limit=2","GET"],[catalogPath+"/"+id+"/history?actor="+actor,"GET"]])assert.equal(planRequest(p,m),null);
 assert.deepEqual(parseCatalogBody({expectedVersion:1,displayName:" A ",enabled:false}),{expectedVersion:1,displayName:"A",enabled:false});
 assert.equal(parseCatalogBody({expectedVersion:1,actorId:actor}),null);
});
test("authenticated exact Core read and PATCH; no raw extra payload",async()=>{
 const {env,calls,boCalls}=setup();
 for(const [suffix,method] of [["","GET"],["/"+id,"GET"],["/"+id,"PATCH"]]){
  const response=await handleHoProductPlans(req(suffix,method),env);assert.equal(response.status,200);assert.doesNotMatch(await response.text(),/private|never/);
 }
 assert.deepEqual(calls.map(r=>[r.method,r.path]),[["GET","ho/billing/product-plans"],["GET","ho/billing/product-plans/"+id],["PATCH","ho/billing/product-plans/"+id]]);
 assert.deepEqual(calls.at(-1)?.body,{expectedVersion:1,listPriceMinor:100});
 assert.deepEqual(boCalls,["context","ho/admission","context","context","ho/admission","context","context","ho/admission","context"]);
});
test("missing HO control plane fails closed without BO catalog fallback",async()=>{
 const {env,calls,boCalls}=setup();delete env.PINO_HO_WORLD_CORE;
 assert.equal((await handleHoProductPlans(req(),env)).status,503);
 assert.equal(calls.length,0);assert.ok(boCalls.every(p=>p==="context"||p==="ho/admission"));
});
test("denies principal mismatch, missing session, grants, non-Founder and wrong ingress before dispatch",async()=>{
 for(const options of [{admitted:false},{secondActor:other},{permissionKeys:["team.bo.access","billing.view"]}]){
  const {env,calls}=setup(options);assert.equal((await handleHoProductPlans(req("/"+id,"PATCH"),env)).status,403);assert.equal(calls.length,0);
 }
 const {env,calls}=setup();
 for(const [headers,status] of [[{cookie:""},401],[{[planActorHeader]:other},403],[{[planActorHeader]:""},403],[{origin:"https://evil.invalid"},403],[{host:"bo.staging.pinohouse.art"},404]] as const)
  assert.equal((await handleHoProductPlans(req("/"+id,"PATCH",undefined,headers),env)).status,status);
 assert.equal((await handleHoProductPlans(req("/"+id,"PATCH",{expectedVersion:1,actorId:actor}),env)).status,400);
 assert.equal((await handleHoProductPlans(req(),{...env,APP_ENV:"production"})).status,404);assert.equal(calls.length,0);
});
test("browser port sends only same-origin exact method and actor fence, no credentials in headers",async()=>{
 let calls=0;const port=createPlanBrowserPort(actor,origin,async(input,init)=>{
  calls++;assert.equal(input,catalogPath+"/"+id);assert.equal(init?.credentials,"same-origin");assert.equal(init?.redirect,"error");
  const headers=new Headers(init?.headers);assert.equal(headers.get(planActorHeader),actor);assert.equal(headers.has("authorization"),false);assert.equal(headers.has("cookie"),false);
  return Response.json({data:dto});
 });
 const signal=new AbortController().signal;
 assert.equal((await port(catalogPath+"/"+id,{method:"PATCH",body:{expectedVersion:1,listPriceMinor:100},signal})).status,200);
 await assert.rejects(port("https://evil.invalid"+catalogPath,{method:"GET",signal}));assert.equal(calls,1);
 assert.throws(()=>createPlanBrowserPort(actor,"https://evil.invalid"));
});

test("postdispatch thrown syntax or wrong receipt actor is uncertain, never definite 400",async()=>{
 for(const [domain,status] of [[()=>{throw new SyntaxError("lost");},503],[()=>({...dto,updatedByUserId:other}),502],[()=>({...dto,purchasedUnits:999}),502]] as const){
  const {env,calls}=setup({domain});assert.equal((await handleHoProductPlans(req("/"+id,"PATCH"),env)).status,status);assert.equal(calls.length,1);
 }
});
test("server validates relation DTOs and cursor ordering before projection escapes",async()=>{
 const sub={id:other,studentProfileId:id,studentDisplayName:"QA",centerId:null,centerDisplayName:null,lifecycle:"ACTIVE",contractualStartsOn:null,contractualEndsOn:null,createdAt:at,updatedAt:at,createdByUserId:null,updatedByUserId:null};
 for(const [domain,status] of [[()=>({items:[sub],nextAfter:null}),200],[()=>({items:[{...sub,studentDisplayName:{private:"bad"}}],nextAfter:null}),502],[()=>({items:[sub,sub],nextAfter:null}),502]] as const){
  const {env}=setup({domain});assert.equal((await handleHoProductPlans(req("/"+id+"/subscriptions?limit=2"),env)).status,status);
 }
});
test("browser rejects intermediary error envelope; accepts explicit BFF rejection",async()=>{
 const signal=new AbortController().signal;
 const run=(body:unknown)=>createPlanBrowserPort(actor,origin,async()=>Response.json(body,{status:409}))(catalogPath+"/"+id,{method:"PATCH",body:{expectedVersion:1,listPriceMinor:100},signal});
 await assert.rejects(run({error:{code:"proxy_error"}}));assert.equal((await run({error:{code:"HO_PRODUCT_PLAN_UNAVAILABLE"}})).status,409);
});

test("PAP-2706 pinned Core is Staging-only: Production catalog dispatch is denied even with valid Founder and grants",async()=>{
 const productionOrigin="https://ho.pinohouse.art";
 const make=(suffix="",method="GET",extra:Record<string,string>={})=>new Request(productionOrigin+catalogPath+suffix,{method,headers:{host:"ho.pinohouse.art",cookie:"pino_staff_password_session=synthetic",[planActorHeader]:actor,origin:productionOrigin,"content-type":"application/json",...extra},...(method==="PATCH"?{body:JSON.stringify({expectedVersion:1,listPriceMinor:100})}:{})});
 const f=setup();const prod={...f.env,APP_ENV:"production",HO_PRODUCTION_ADMISSION:"enabled",HO_PRODUCTION_FOUNDER_USER_IDS:actor,HO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
 assert.equal((await handleHoProductPlans(make(),{...prod,HO_PRODUCTION_NATIVE_BE:"disabled"})).status,404);
 assert.equal((await handleHoProductPlans(make(),prod)).status,404);
 assert.equal((await handleHoProductPlans(make("/"+id,"PATCH"),prod)).status,404);
 assert.equal(f.calls.length,0);
 const count=f.calls.length;
 for(const [request,env] of [[make("/"+id,"PATCH",{origin:"https://evil.invalid"}),prod],[make("", "GET",{host:planHost}),prod],[make("", "GET",{cookie:""}),prod],[make("", "GET",{[planActorHeader]:other}),prod],[make("/"+id+"/history","PATCH"),prod],[make("", "GET"),{...prod,HO_PRODUCTION_FOUNDER_USER_IDS:other}]] as const){
  assert.ok([401,403,404].includes((await handleHoProductPlans(request,env)).status));
 }
 assert.equal(f.calls.length,count);
 for(const options of [{admitted:false},{permissionKeys:["team.bo.access","billing.view"]}]){
  const denied=setup(options);
  assert.equal((await handleHoProductPlans(make("/"+id,"PATCH"),{...denied.env,...{APP_ENV:"production",HO_PRODUCTION_ADMISSION:"enabled",HO_PRODUCTION_FOUNDER_USER_IDS:actor,HO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"}})).status,404);
  assert.equal(denied.calls.length,0);
 }
 const port=createPlanBrowserPort(actor,productionOrigin,async()=>Response.json({data:dto}));
 assert.equal((await port(catalogPath,{method:"GET",signal:new AbortController().signal})).status,200);
});

test("PAP-2715 exact Core tree and Founder cohort enable only native Product Plan operations",async()=>{
 const f=setup();const prod={...f.env,APP_ENV:"production",HO_PRODUCTION_ADMISSION:"enabled",HO_PRODUCTION_FOUNDER_USER_IDS:actor,HO_PRODUCTION_NATIVE_BE:"m11-native-be-v1",PAP2715_HO_PRODUCTION_COMPATIBILITY:"pap2715-v1",PAP2715_HO_PRODUCTION_FOUNDER_ID:actor,PAP2715_CORE_COMPATIBILITY_TREE:"861bb50f1b5385da2658549da1801cfb7aecfbd6"};
 const make=(suffix="",method="GET",extra:Record<string,string>={})=>new Request("https://ho.pinohouse.art"+catalogPath+suffix,{method,headers:{host:"ho.pinohouse.art",cookie:"pino_staff_password_session=synthetic",[planActorHeader]:actor,origin:"https://ho.pinohouse.art","content-type":"application/json",...extra},...(method==="PATCH"?{body:JSON.stringify({expectedVersion:1,listPriceMinor:100})}:{})});
 for(const env of [{...prod,PAP2715_CORE_COMPATIBILITY_TREE:"wrong"},{...prod,PAP2715_CORE_COMPATIBILITY_TREE:"9e7eb0aadbb4222d2fd51a8a32008977a1016b14"},{...prod,PAP2715_HO_PRODUCTION_COMPATIBILITY:""},{...prod,PAP2715_HO_PRODUCTION_FOUNDER_ID:other},{...prod,HO_PRODUCTION_FOUNDER_USER_IDS:actor+","+other}])assert.equal((await handleHoProductPlans(make(),env)).status,404);
 for(const request of [make("","GET",{[planActorHeader]:other}),make("","GET",{origin:"https://evil.invalid"}),make("","GET",{"sec-fetch-site":"cross-site"}),make("","GET",{"x-pino-staging-core-version":"mock"}),make("","GET",{"next-action":"fake"}),make("/"+id+"/history","PATCH"),make("?limit=25"),make("/"+id,"PATCH",{origin:"https://evil.invalid"})])assert.equal((await handleHoProductPlans(request,prod)).status,404);
 assert.equal(f.calls.length,0);
 for(const [suffix,method] of [["","GET"],["/"+id,"GET"],["/"+id,"PATCH"]])assert.equal((await handleHoProductPlans(make(suffix,method),prod)).status,200);
 assert.deepEqual(f.calls.map(x=>[x.method,x.path]),[["GET","ho/billing/product-plans"],["GET","ho/billing/product-plans/"+id],["PATCH","ho/billing/product-plans/"+id]]);
 for(const options of [{admitted:false},{secondActor:other},{permissionKeys:["team.bo.access","billing.view"]}]){const d=setup(options);assert.equal((await handleHoProductPlans(make("/"+id,"PATCH"),{...prod,PINO_BO_CORE:d.env.PINO_BO_CORE,PINO_HO_WORLD_CORE:d.env.PINO_HO_WORLD_CORE})).status,403);assert.equal(d.calls.length,0)}
});
