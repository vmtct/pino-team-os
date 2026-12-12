import test from "node:test";
import assert from "node:assert/strict";
import { decideHostBoundary } from "./host-boundary";
import { handleHoGlobalTermWeeksRead, parseGlobalTermWeeksResponse, type HoGlobalTermWeeksEnv } from "./ho-global-termweeks-read-facade";
const t="c67e3b01-a7a6-4aa6-afcb-f9d0b676de01";
const w="cb4534cf-cc3d-44a9-9d23-b2fc07e5984e";
const url="https://ho.staging.pinohouse.art/api/ho/workforce/global-termweeks";
const fixture={data:{terms:[{id:t,scopeType:"GLOBAL",displayName:"Term 1"}],
  termWeeks:[{id:w,termId:t,code:"W01",ordinal:1,startDate:"2026-11-01",endDate:"2026-11-07",rhythmKey:"BUILD",updatedAt:"2026-10-29T00:00:00.000Z"}]}};
test("Global TermWeeks parser preserves canonical row and sorted week",()=>{
  assert.deepEqual(parseGlobalTermWeeksResponse(fixture),[{
    id:w,termId:t,name:"Term 1 · W01",code:"W01",ordinal:1,
    startDate:"2026-11-01",endDate:"2026-11-07",rhythmKey:"BUILD",
    updatedAt:"2026-10-29T00:00:00.000Z",
  }]);
  for(const body of [null,{data:{}},{data:{terms:[],termWeeks:fixture.data.termWeeks}},
    {data:{terms:[{...fixture.data.terms[0],scopeType:"CENTER"}],termWeeks:[]}},
    {data:{terms:fixture.data.terms,termWeeks:[{...fixture.data.termWeeks[0],startDate:"tomorrow"}]}}])
    assert.equal(parseGlobalTermWeeksResponse(body),null);
});
test("HO global TermWeeks exact route GET/POST only; never BO/Production",()=>{
  assert.deepEqual(decideHostBoundary("ho.staging.pinohouse.art","/api/ho/workforce/global-termweeks","GET"),{action:"next"});
  assert.deepEqual(decideHostBoundary("ho.staging.pinohouse.art","/api/ho/workforce/global-termweeks","POST"),{action:"next"});
  assert.deepEqual(decideHostBoundary("ho.staging.pinohouse.art","/api/ho/workforce/global-termweeks","PATCH"),{action:"not_found"});
  for(const host of ["bo.staging.pinohouse.art","ho.pinohouse.art","tos.staging.pinohouse.art"])
    assert.deepEqual(decideHostBoundary(host,"/api/ho/workforce/global-termweeks","POST"),{action:"not_found"});
});
test("invalid host/method/environment fail before any Core call",async()=>{
  let called=0;
  const env={APP_ENV:"staging",PINO_WORKFORCE_CORE:{executePlanningWithStaffPassword:async()=>{called++;throw Error("should not call");}}} as unknown as HoGlobalTermWeeksEnv;
  const request=(host:string,method="GET")=>new Request(url,{method,headers:{host}});
  assert.equal((await handleHoGlobalTermWeeksRead(request("bo.staging.pinohouse.art"),env)).status,404);
  assert.equal((await handleHoGlobalTermWeeksRead(request("ho.staging.pinohouse.art","POST"),env)).status,405);
  assert.equal((await handleHoGlobalTermWeeksRead(request("ho.staging.pinohouse.art"),{...env,APP_ENV:"production"})).status,404);
  assert.equal(called,0);
});
test("unauthenticated HO request cannot query Global weeks Core service",async()=>{
  let called=0;
  const env={APP_ENV:"staging",PINO_WORKFORCE_CORE:{executePlanningWithStaffPassword:async()=>{called++;throw Error("should not call");}}} as unknown as HoGlobalTermWeeksEnv;
  const response=await handleHoGlobalTermWeeksRead(new Request(url,{headers:{host:"ho.staging.pinohouse.art"}}),env);
  assert.ok([401,403,503].includes(response.status));
  assert.equal(called,0);
});

import {decideHoProductionIngress,safeHoProductionReturnTo} from "./ho-production-admission";
import {M11_HO_TERM_WEEKS_PAGE,M11_HO_TERM_WEEKS_API,M11_HO_TERM_WEEKS_MARKER,M11_HO_TERMS_ACTOR,createM11HoTermWeeksFetcher} from "./ho-m11-terms-contract";
import {hoProductionTermWeeksSession} from "./ho-m11-terms-session";
import {hoProductionModuleKeys} from "./ho-production-navigation";
import {bindSurface} from "./workspace-adapters/adapter";
import {TddRegistry} from "./workspace-schema";
import {termWeekDefinition,termWeekProvider,termWeekQuery,verifyGlobalWeekExtensionApproval} from "../app/ho/workforce/term-weeks/schema";
import {readFileSync} from "node:fs";
const pid=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const founder=pid(1),other=pid(2),term=pid(3),week=pid(4),host="ho.pinohouse.art",origin="https://"+host;
const permissions=["team.bo.access","operating_cycle.global_week.lock"];
const cfg={APP_ENV:"production",HO_PRODUCTION_ADMISSION:"enabled",HO_PRODUCTION_FOUNDER_USER_IDS:founder,HO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const mark={[M11_HO_TERM_WEEKS_MARKER]:"v1",[M11_HO_TERMS_ACTOR]:founder};
function prodReq(path:string,method="GET",extra:Record<string,string>={}){return new Request(origin+path,{method,headers:{host,cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"same-origin",...mark,...extra}});}
test("PAP-2706 TermWeek production route exact read-only; legacy write and lock ingress denied",()=>{
 for(const p of [M11_HO_TERM_WEEKS_PAGE,M11_HO_TERM_WEEKS_PAGE+"?record="+week,M11_HO_TERM_WEEKS_API])assert.equal(decideHoProductionIngress(prodReq(p),cfg),"application",p);
 assert.equal(safeHoProductionReturnTo(M11_HO_TERM_WEEKS_PAGE+"?record="+week,false,true),M11_HO_TERM_WEEKS_PAGE+"?record="+week);
 for(const p of [M11_HO_TERM_WEEKS_PAGE+"?record=fixture",M11_HO_TERM_WEEKS_PAGE+"?record="+week+"&record="+week,M11_HO_TERM_WEEKS_API+"?catalog=1",M11_HO_TERM_WEEKS_API+"/",M11_HO_TERM_WEEKS_API+"/"+week,"/api/ho/workforce/global-week-registration?termWeekId="+week])assert.equal(decideHoProductionIngress(prodReq(p),cfg),"deny",p);
 for(const m of ["HEAD","POST","PUT","PATCH","DELETE"])assert.equal(decideHoProductionIngress(prodReq(M11_HO_TERM_WEEKS_API,m),cfg),"deny",m);
 const negativeHeaders:Record<string,string>[]=[{[M11_HO_TERM_WEEKS_MARKER]:""},{[M11_HO_TERMS_ACTOR]:"fixture"},{origin:"https://foreign.invalid"},{"sec-fetch-site":"cross-site"},{"next-action":"fake"},{"x-pino-staging-core-version":"fake"}];
 for(const headers of negativeHeaders)assert.equal(decideHoProductionIngress(prodReq(M11_HO_TERM_WEEKS_API,"GET",headers),cfg),"deny");
 assert.equal(decideHoProductionIngress(prodReq(M11_HO_TERM_WEEKS_API),{...cfg,HO_PRODUCTION_NATIVE_BE:"disabled"}),"deny");
 assert.deepEqual(hoProductionModuleKeys(false,false,false,{missions:false,paths:false},false,true),["centers","termWeeks"]);
});
test("PAP-2706 TermWeek production BFF requires exact private Founder, scoped grants and post-read actor proof",async()=>{
 let grants=[...permissions],actor=founder,admitted=true,late=false,malformed=false,reads=0;
 const body={data:{terms:[{id:term,scopeType:"GLOBAL",displayName:"Synthetic term"}],termWeeks:[{id:week,termId:term,code:"W01",ordinal:1,startDate:"2026-11-01",endDate:"2026-11-07",rhythmKey:"BUILD",updatedAt:"2026-10-29T00:00:00.000Z"}]}};
 const env={...cfg,PINO_BO_CORE:{async executeWithStaffPassword(r:{path:string},token:string){assert.equal(token,"synthetic");if(r.path==="ho/admission")return {status:admitted?200:403,requestId:"proof",body:{data:{admitted}}};assert.equal(r.path,"context");return {status:200,requestId:"ctx",body:{data:{userId:late&&reads?other:actor,email:"synthetic@example.invalid",surface:"BO",entitled:true,permissionKeys:grants}}};}},PINO_WORKFORCE_CORE:{async executePlanningWithStaffPassword(r:unknown,token:string){assert.equal(token,"synthetic");assert.deepEqual(r,{method:"GET",path:"global-weeks/ho",body:{}});reads++;return {status:200,body:malformed?{data:{terms:[],termWeeks:body.data.termWeeks}}:body,requestId:"weeks"};}}} as unknown as HoGlobalTermWeeksEnv;
 const run=(req=prodReq(M11_HO_TERM_WEEKS_API))=>handleHoGlobalTermWeeksRead(req,env);
 const ok=await run();assert.equal(ok.status,200);assert.deepEqual(await ok.json(),{data:parseGlobalTermWeeksResponse(body)});assert.equal(reads,1);
 reads=0;grants=["team.bo.access"];assert.equal((await run()).status,403);assert.equal(reads,0);grants=[...permissions];
 actor=other;assert.equal((await run()).status,403);assert.equal(reads,0);actor=founder;
 admitted=false;assert.equal((await run()).status,403);assert.equal(reads,0);admitted=true;
 assert.equal((await run(prodReq(M11_HO_TERM_WEEKS_API,"GET",{[M11_HO_TERMS_ACTOR]:other}))).status,403);assert.equal(reads,0);
 assert.equal((await run(prodReq(M11_HO_TERM_WEEKS_API+"?catalog=1"))).status,404);assert.equal(reads,0);
 late=true;assert.equal((await run()).status,403);assert.equal(reads,1);late=false;
 malformed=true;assert.equal((await run()).status,502);
});
test("PAP-2706 TermWeek production TDD reuses actual provider and locks every mutation",async()=>{
 let actor=founder,grants=[...permissions],calls:string[]=[];
 const rows=[{id:week,termId:term,name:"Synthetic week",code:"W01",ordinal:1,startDate:"2026-11-01",endDate:"2026-11-07",rhythmKey:"BUILD"}];
 const fetcher:typeof fetch=async(input,init)=>{const u=new URL(String(input));calls.push(u.pathname);assert.equal(init?.method,"GET");
  if(u.pathname==="/api/bo/context")return Response.json({data:{surface:"BO",entitled:true,userId:actor,permissionKeys:grants}});
  assert.equal(u.pathname,M11_HO_TERM_WEEKS_API);assert.equal(new Headers(init?.headers).get(M11_HO_TERM_WEEKS_MARKER),"v1");assert.equal(new Headers(init?.headers).get(M11_HO_TERMS_ACTOR),founder);return Response.json({data:rows});};
 const session=hoProductionTermWeeksSession(founder,origin,fetcher),signal=new AbortController().signal;
 await assert.rejects(session.transport(M11_HO_TERM_WEEKS_API));assert.equal(calls.length,0);
 const adapter=await bindSurface(session,{registry:new TddRegistry(verifyGlobalWeekExtensionApproval),definition:termWeekDefinition,provider:termWeekProvider},signal);
 try{assert.deepEqual((await adapter.list(termWeekQuery,signal)).rows.map(r=>r.id),[week]);assert.equal((await adapter.detail(week,signal))?.row.code,"W01");
 const n=calls.length;for(const p of [M11_HO_TERM_WEEKS_API+"?catalog=1","/api/ho/workforce/global-week-registration","/api/bo/centers"])await assert.rejects(session.transport(p));
 await assert.rejects(session.transport(M11_HO_TERM_WEEKS_API,{method:"POST"}));assert.equal(calls.length,n);
 actor=other;await assert.rejects(session.refresh(signal));await assert.rejects(session.transport(M11_HO_TERM_WEEKS_API));
 }finally{adapter.dispose();session.dispose();}
 const f=createM11HoTermWeeksFetcher(founder,fetcher);await assert.rejects(f(M11_HO_TERM_WEEKS_API,{headers:{[M11_HO_TERMS_ACTOR]:other}}));
 const ui=readFileSync("app/ho/workforce/term-weeks/HoTermWeeksTdd.tsx","utf8");
 assert.match(ui,/productionActor\?<button type="button" className="primary-btn" disabled title=/);
 // Production must mount a disabled action in both approved edit tabs, not
 // a preamble or a writer. The ordinary Staging editors remain unchanged.
 const extension=ui.slice(ui.indexOf("detailApprovedExtension="),ui.indexOf("        />",ui.indexOf("detailApprovedExtension=")));
 const branch=extension.match(/productionActor\?\(activeTab==="registration-lock"\|\|activeTab==="metadata-edit"\?<button type="button" disabled title=\{[^}]+\}>([^<]+)<\/button>:null\):activeTab==="registration-lock"/);
 assert.ok(branch,"both Production edit tabs must expose a disabled action");
 assert.doesNotMatch(branch[0],/onClick|onSubmit|HoGlobalWeek(?:LockEditor|UpdateEditor)/);
 assert.match(extension,/:activeTab==="registration-lock"\s*\?\s*<HoGlobalWeekLockEditor/);
 assert.match(extension,/: activeTab==="metadata-edit"\s*\?\s*<HoGlobalWeekUpdateEditor/);
 assert.match(ui,/productionReadOnly=\{Boolean\(productionActor\)\}/);
});
