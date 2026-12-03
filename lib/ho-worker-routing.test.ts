import test from "node:test";
import assert from "node:assert/strict";
import { handleHoStagingRequest } from "./ho-worker-routing";
const ho="ho.staging.pinohouse.art", bo="bo.staging.pinohouse.art", tos="tos.staging.pinohouse.art", fallback="pino-team-os-staging.minhtri-van42.workers.dev";
async function route(host: string, path: string, method="GET") { const calls: string[]=[];const r=await handleHoStagingRequest(new Request("https://"+host+path,{method}),{ASSETS:{async fetch(){calls.push("asset");return new Response("asset");}}},async()=>{calls.push("application");return new Response("application");});return {status:r.status,calls,location:r.headers.get("location"),body:await r.text()}; }
test("HO Worker enforces exact host and method fences before static or application handlers",async()=>{
 for(const p of ["/bo","/dashboard","/api/bo/learners","/bo-authority-source/styles.css","/team-legacy-global.css","/pap659-build-provenance.json"]) {const r=await route(ho,p);assert.equal(r.status,404,p);assert.deepEqual(r.calls,[],p);}
 for(const method of ["POST","PUT","PATCH","DELETE","OPTIONS","HEAD"]) {const r=await route(ho,"/api/bo/centers",method);assert.equal(r.status,404,method);assert.deepEqual(r.calls,[]);}
 for(const host of [bo,tos,fallback,"unknown.example","ho.pinohouse.art"]){const r=await route(host,"/ho/centers");assert.equal(r.status,404);assert.deepEqual(r.calls,[]);}
});
test("HO Worker serves only admitted static assets; authentication and APIs stay in Next",async()=>{
 for(const host of [ho,bo,tos,fallback])for(const method of ["GET","HEAD"]){assert.deepEqual((await route(host,"/_next/static/chunks/chunk.js",method)).calls,["asset"]);}
 assert.deepEqual((await route(fallback,"/pap659-build-provenance.json")).calls,["asset"]);
 assert.deepEqual((await route(tos,"/team-legacy-global.css")).calls,["asset"]);
 for(const p of ["/ho/centers","/api/bo/centers","/api/bo/context","/bo-skeleton/ho-scoped.css","/staff-login"]){assert.deepEqual((await route(ho,p)).calls,["application"],p);}
 for(const p of ["/bo-skeleton/styles.css","/bo-skeleton/playground.css"]){assert.deepEqual((await route(ho,p)).calls,[],p);}
 assert.deepEqual((await route(ho,"/api/staff-auth/login","POST")).calls,["application"]);
 assert.deepEqual((await route(ho,"/_next/static/chunks/%2f..%2fsource.js")).calls,[]);
});
test("HO Worker keeps root redirects on the same hostname and BO/TOS behavior",async()=>{
 const r=await route(ho,"/");assert.equal(r.status,307);assert.equal(r.location,"https://"+ho+"/ho/centers");assert.deepEqual(r.calls,[]);
 assert.equal((await route(bo,"/")).location,"https://"+bo+"/bo");
 assert.deepEqual((await route(tos,"/dashboard")).calls,["application"]);
 assert.deepEqual((await route(fallback,"/api/health")).calls,["application"]);
});

test("PAP-1050 Worker-first Staging alias canonicalizes before host auth without relaxing production or API",async()=>{
 const original=await route(bo,"/bo/subscriptions?studentId=STU-001&module=students");
 assert.equal(original.status,307);
 assert.deepEqual(original.calls,[]);
 const target=new URL(original.location!);
 assert.equal(target.origin,"https://"+bo);
 assert.equal(target.pathname,"/bo");
 assert.equal(target.searchParams.get("module"),"subscriptions");
 assert.equal(target.searchParams.get("studentId"),"STU-001");
 assert.equal((await route(bo,"/bo/subscriptions/")).location,"https://"+bo+"/bo?module=subscriptions");
 const head=await route(bo,"/bo/subscriptions","HEAD");
 assert.equal(head.status,307);
 for(const method of ["POST","PATCH","DELETE"]){
  const r=await route(bo,"/bo/subscriptions",method);
  assert.notEqual(r.location,"https://"+bo+"/bo?module=subscriptions",method);
 }
 for(const h of ["bo.pinohouse.art",tos,ho,fallback,"bo.staging.pinohouse.art.evil.example"]){
  const r=await route(h,"/bo/subscriptions");
  assert.notEqual(r.location,"https://"+bo+"/bo?module=subscriptions",h);
 }
});


test("PAP-1111 Worker-first note POST reaches Next, not the generic 404",async()=>{
 const path="/api/bo/workforce/planning/assignment/note";
 const ok=await route(bo,path,"POST");assert.equal(ok.status,200);assert.deepEqual(ok.calls,["application"]);
 for(const method of ["GET","HEAD","PUT","PATCH","DELETE"]) {const r=await route(bo,path,method);assert.equal(r.status,404);assert.deepEqual(r.calls,[]);}
 for(const host of ["bo.pinohouse.art",ho,tos]) {const r=await route(host,path,"POST");assert.equal(r.status,404);assert.deepEqual(r.calls,[]);}
});

test("PAP-1035 Worker-first BO Enrollment GETs reach authenticated Next facade; writes and other hosts stay fenced",async()=>{
 const uuid="019d9881-1025-7000-8000-000000001244";
 const paths=[`/api/bo/subscriptions/${uuid}`,`/api/bo/subscriptions/${uuid}/enrollments`,
  `/api/bo/subscriptions/${uuid}/placement?targetLocalDate=2026-10-27`,`/api/bo/enrollments/${uuid}`,
  `/api/bo/enrollments/capacity?runningClassId=${uuid}&targetLocalDate=2026-10-27`];
 for(const p of paths){
  for(const method of ["GET","HEAD"]){const result=await route(bo,p,method);assert.equal(result.status,200,p);assert.deepEqual(result.calls,["application"],p);}
  for(const method of ["POST","PATCH","DELETE"]){const result=await route(bo,p,method);assert.equal(result.status,404,p+" "+method);assert.deepEqual(result.calls,[]);}
  for(const host of ["bo.pinohouse.art",tos,ho]){const result=await route(host,p);assert.equal(result.status,404,host+" "+p);}
 }
});

test("PAP-2450 Worker preserves registered canonical TOS paths for the protected Next application",async()=>{
  for(const path of ["/tos","/tos/shift","/tos/shift/today","/tos/shift/schedule","/tos/shift/history","/tos/shift/income","/tos/classroom","/tos/classroom/019d9881-1025-7000-8000-000000000400/2026-11-29/opening"]){
    for(const method of ["GET","HEAD"]) {const r=await route(tos,path,method);assert.equal(r.status,200);assert.deepEqual(r.calls,["application"]);assert.equal(r.location,null);}
    for(const method of ["POST","PATCH","DELETE"]) {const r=await route(tos,path,method);assert.equal(r.status,404);assert.deepEqual(r.calls,[]);}
    for(const host of [ho,bo,"tos.pinohouse.art","unknown.example"]){const r=await route(host,path);assert.equal(r.status,404);assert.deepEqual(r.calls,[]);}
  }
  for(const path of ["/tos/shift/no-such-tab","/tos/shift/%74oday","/tos/classroom/PAYROLL-CAMERA-MOCK-001","/tos/reception/arrivals","/tos/station/tv","/tos/shift-lead","/tos/classroom/record","/tos/training/unknown","/tos/training","/tos/training/progress/"]){const r=await route(tos,path);assert.equal(r.status,404);assert.deepEqual(r.calls,[]);}
  assert.equal((await route(tos,"/")).location,"https://"+tos+"/tos-v4");
});

test("PAP-946 Worker forwards exact Training pages and Staff API only to canonical TOS Staging",async()=>{
 const id="019a0000-0000-7000-8000-000000000001";
 for(const path of ["/tos/training/progress","/tos/training/certificates"]){
  for(const method of ["GET","HEAD"]){const r=await route(tos,path+"?centerId="+id,method);assert.equal(r.status,200);assert.deepEqual(r.calls,["application"]);}
  for(const method of ["POST","PATCH","DELETE"]){const r=await route(tos,path,method);assert.equal(r.status,404);assert.deepEqual(r.calls,[]);}
  for(const host of [ho,bo,"tos.pinohouse.art","unknown.example"]){const r=await route(host,path);assert.equal(r.status,404);assert.deepEqual(r.calls,[]);}
 }
 const root="/api/tos-learning/learning/staff-mission-";
 for(const [suffix,method] of [["catalog","GET"],["assignments","GET"],["assignments","POST"],["assignments/"+id,"GET"],["assignments/"+id+"/cancel","POST"]]){
  const r=await route(tos,root+suffix,method);assert.equal(r.status,200);assert.deepEqual(r.calls,["application"]);
  for(const host of [ho,bo,"tos.pinohouse.art","unknown.example"]){const denied=await route(host,root+suffix,method);assert.equal(denied.status,404);assert.deepEqual(denied.calls,[]);}
 }
 for(const [suffix,method] of [["catalog","POST"],["assignments/"+id+"/complete","POST"],["assignments/"+id+"/reopen","POST"],["assignments/"+id+"/cancel","GET"]]){
  const r=await route(tos,root+suffix,method);assert.equal(r.status,404);assert.deepEqual(r.calls,[]);
 }
});
