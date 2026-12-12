import test from "node:test";
import assert from "node:assert/strict";
import {handleHoDiaryRead,type DiaryHoEnv} from "@/app/api/ho/learning/path-diaries/[[...path]]/route";
import {surfaceSession} from "@/lib/workspace-adapters/session";

const host="https://ho.staging.pinohouse.art";
const id="01912345-6789-7abc-8def-0123456789ac";
const env={APP_ENV:"production"} as DiaryHoEnv;
test("PAP-1221 BFF never dispatches an unadmitted verb/path/query to Core",async()=>{
 for(const [method,segments,query,status] of [
  ["POST",[],"",404],["DELETE",[id],"",404],
  ["GET",["random"],"",404],["GET",[id,"evidence"],"",404],
  ["GET",[],"?unexpected=x",400],["GET",[],"?centerId=bad",400],
  ["GET",[],"?limit=101",400],["GET",[],"?localDate=2026-02-30",400],
  ["GET",[],"?offset=1&offset=2",400],
 ] as const){
  const response=await handleHoDiaryRead(new Request(host+"/api/ho/learning/path-diaries"+query,{method}),env,segments);
  assert.equal(response.status,status,method+" "+JSON.stringify(segments)+" "+query);
 }
});
test("PAP-1221 BFF denies outside HO staging before asking for Core credential",async()=>{
 const r=await handleHoDiaryRead(new Request(host+"/api/ho/learning/path-diaries",
  {headers:{host:"ho.staging.pinohouse.art"}}),env,[]);
 assert.equal(r.status,404,"APP_ENV production is forbidden");
});
test("PAP-1221 HO list forwards bounded filters in the Core Founder request body",async()=>{
 const centerId="01912345-6789-7abc-8def-0123456789ad";
 const localDate="2026-11-22";
 const page={data:{centerId,localDate,diaries:[],hasMore:false,limit:100,offset:0}};
 const forwarded:Array<{method:string;path:string;body?:unknown;token:string}>=[];
 const authorizedEnv={
  APP_ENV:"staging",
  HO_PILOT_FOUNDER_USER_IDS:"founder",
  PINO_BO_CORE:{async executeWithStaffPassword(request:{path:string},token:string){
   assert.equal(token,"valid");
   if(request.path==="context")return{status:200,requestId:"context",body:{data:{
    userId:"founder",email:"founder@example.invalid",surface:"BO",entitled:true,
   }}};
   if(request.path==="ho/admission")return{status:200,requestId:"admission",body:{data:{admitted:true}}};
   throw new Error("Unexpected BO Core request: "+request.path);
  }},
  PINO_CORE:{async executeWithStaffPassword(request:{method:string;path:string;body?:unknown},token:string){
   forwarded.push({...request,token});
   return{status:200,requestId:"diary-read",body:page};
  }},
 } as DiaryHoEnv;
 const request=new Request(host+"/api/ho/learning/path-diaries?centerId="+centerId+
  "&localDate="+localDate+"&limit=100&offset=0",{method:"GET",headers:{
   host:"ho.staging.pinohouse.art",cookie:"pino_staff_password_session=valid",
  }});
 const response=await handleHoDiaryRead(request,authorizedEnv,[]);
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),page);
 assert.equal(response.headers.get("x-request-id"),"diary-read");
 assert.deepEqual(forwarded,[{
  method:"GET",path:"/learning/path-diaries",
  body:{centerId,localDate,limit:100,offset:0},token:"valid",
 }]);
});
test("PAP-1221 shared HO TDD session admits only bounded GET GLOBAL Diary endpoint",async()=>{
 const calls:string[]=[];
 const transport:typeof fetch=async input=>{calls.push(String(input));return Response.json({data:[]})};
 const s=surfaceSession("HO",host,transport);
 try{
  const good=await s.transport("/api/ho/learning/path-diaries?localDate=2026-10-31",{method:"GET"});
  assert.equal(good.status,200);
  assert.equal(calls.length,1);
  await assert.rejects(s.transport("/api/ho/learning/path-diaries",{method:"POST"}),/Không thể truy cập/);
  await assert.rejects(s.transport("/api/ho/learning/path-diaries/"+id+"/evidence",{method:"GET"}),/Không thể truy cập/);
  await assert.rejects(s.transport("https://bo.staging.pinohouse.art/api/ho/learning/path-diaries",{method:"GET"}),/Không thể truy cập/);
  assert.equal(calls.length,1,"blocked calls never hit fetch");
 }finally{s.dispose()}
});

import {decideHoProductionIngress,safeHoProductionReturnTo} from "./ho-production-admission";
import {M11_HO_DIARY_PAGE,M11_HO_DIARY_API,M11_HO_DIARY_MARKER,M11_HO_DIARY_ACTOR} from "./ho-m11-diary-contract";
import {hoProductionDiarySession} from "./ho-m11-diary-session";
import {hoProductionModuleKeys} from "./ho-production-navigation";
const actor="019d2144-0000-7000-8000-000000000001",other="019d2144-0000-7000-8000-000000000002",prod="https://ho.pinohouse.art";
const cfg={APP_ENV:"production",HO_PRODUCTION_ADMISSION:"enabled",HO_PRODUCTION_FOUNDER_USER_IDS:actor,HO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const grants=["team.bo.access","catalog.learning.manage","catalog.learning.view","learning.mission.manage","learning.diary.global.view"];
const prodReq=(p:string,method="GET",extra:Record<string,string>={})=>new Request(prod+p,{method,headers:{host:"ho.pinohouse.art",cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"same-origin",[M11_HO_DIARY_MARKER]:"v1",[M11_HO_DIARY_ACTOR]:actor,...extra}});
test("M11 HO GLOBAL Diary is exact read-only, linked Mission only, no media or fixture",()=>{
 for(const p of [M11_HO_DIARY_PAGE,M11_HO_DIARY_PAGE+"?record="+id,M11_HO_DIARY_API+"?limit=100&offset=100&centerId="+id,M11_HO_DIARY_API+"/"+id,M11_HO_DIARY_API+"/"+id+"/mission-links"])assert.equal(decideHoProductionIngress(prodReq(p),cfg),"application",p);
 for(const p of [M11_HO_DIARY_PAGE+"?record=fixture",M11_HO_DIARY_API+"?limit=101",M11_HO_DIARY_API+"?localDate=2026-02-30",M11_HO_DIARY_API+"?offset=0&offset=1",M11_HO_DIARY_API+"/",M11_HO_DIARY_API+"/"+id+"/evidence",M11_HO_DIARY_API+"/"+id+"?centerId="+id])assert.equal(decideHoProductionIngress(prodReq(p),cfg),"deny",p);
 for(const method of ["POST","PUT","PATCH","DELETE","HEAD"])assert.equal(decideHoProductionIngress(prodReq(M11_HO_DIARY_API,method),cfg),"deny");
 assert.equal(decideHoProductionIngress(prodReq(M11_HO_DIARY_API,"GET",{[M11_HO_DIARY_MARKER]:""}),cfg),"deny");
 assert.equal(decideHoProductionIngress(prodReq(M11_HO_DIARY_API,"GET",{"sec-fetch-site":"cross-site"}),cfg),"deny");
 assert.equal(decideHoProductionIngress(prodReq(M11_HO_DIARY_API),{...cfg,HO_PRODUCTION_NATIVE_BE:"disabled"}),"deny");
 assert.equal(safeHoProductionReturnTo(M11_HO_DIARY_PAGE+"?record="+id,false,true),M11_HO_DIARY_PAGE+"?record="+id);
 assert.deepEqual(hoProductionModuleKeys(false,false,false,{missions:false,paths:false},false,false,true),["centers","classroomDiaries"]);
});
test("M11 HO Diary BFF retains canonical Founder Core request, denies changed actor and removed grant",async()=>{
 let principal=actor,keys=[...grants],admitted=true,late=false;
 const calls:{method:string;path:string;body?:unknown}[]=[];
 const env={...cfg,PINO_BO_CORE:{async executeWithStaffPassword(r:{path:string},t:string){assert.equal(t,"synthetic");return r.path==="ho/admission"?{status:admitted?200:403,requestId:"admit",body:{data:{admitted}}}:{status:200,requestId:"context",body:{data:{userId:late&&calls.length?other:principal,email:"synthetic@example.invalid",surface:"BO",entitled:true,permissionKeys:keys}}};}},PINO_CORE:{async executeWithStaffPassword(r:{method:string;path:string;body?:unknown},t:string){assert.equal(t,"synthetic");calls.push(r);return {status:200,requestId:"read",body:{data:[]}};}}} as DiaryHoEnv;
 const run=(p:string,segments:string[]=[],extra:Record<string,string>={})=>handleHoDiaryRead(prodReq(p,"GET",extra),env,segments);
 assert.equal((await run(M11_HO_DIARY_API+"?centerId="+id+"&limit=100&offset=0")).status,200);
 assert.deepEqual(calls,[{method:"GET",path:"/learning/path-diaries",body:{centerId:id,limit:100,offset:0}}]);
 calls.length=0;assert.equal((await run(M11_HO_DIARY_API+"/"+id+"/mission-links",[id,"mission-links"])).status,200);
 assert.equal(calls[0]?.path,"/learning/path-diaries/"+id+"/mission-links");
 calls.length=0;keys=grants.filter(k=>k!=="learning.diary.global.view");assert.equal((await run(M11_HO_DIARY_API)).status,403);assert.equal(calls.length,0);keys=[...grants];
 principal=other;assert.equal((await run(M11_HO_DIARY_API)).status,403);assert.equal(calls.length,0);principal=actor;
 admitted=false;assert.equal((await run(M11_HO_DIARY_API)).status,403);assert.equal(calls.length,0);admitted=true;
 assert.equal((await run(M11_HO_DIARY_API+"/"+id,[])).status,404);assert.equal(calls.length,0);
 late=true;assert.equal((await run(M11_HO_DIARY_API)).status,403);assert.equal(calls.length,1);
});
test("M11 HO Diary session only transports GLOBAL reads and existing Mission detail",async()=>{
 let keys=[...grants];const calls:string[]=[];
 const f:typeof fetch=async(raw,init)=>{const u=new URL(String(raw));calls.push(u.pathname);if(u.pathname==="/api/bo/context")return Response.json({data:{surface:"BO",entitled:true,userId:actor,permissionKeys:keys}});
 assert.equal(new Headers(init?.headers).get(M11_HO_DIARY_ACTOR),actor);return Response.json({data:[]});};
 const session=hoProductionDiarySession(actor,prod,f),signal=new AbortController().signal;
 try{
 await assert.rejects(session.transport(M11_HO_DIARY_API));assert.equal(calls.length,0);
 await session.refresh(signal);await session.transport(M11_HO_DIARY_API+"?limit=100&offset=0");await session.transport("/api/ho/learning/missions/"+id);
 assert.deepEqual(calls,["/api/bo/context",M11_HO_DIARY_API,"/api/ho/learning/missions/"+id]);
 const n=calls.length;for(const p of ["/api/bo/centers","/api/ho/learning/missions","/api/ho/learning/missions/"+id+"/history",M11_HO_DIARY_API+"/"+id+"/evidence"])await assert.rejects(session.transport(p));
 await assert.rejects(session.transport(M11_HO_DIARY_API,{method:"POST"}));assert.equal(calls.length,n);
 keys=grants.filter(k=>k!=="learning.diary.global.view");await assert.rejects(session.refresh(signal));await assert.rejects(session.transport(M11_HO_DIARY_API));
 }finally{session.dispose();}
});
