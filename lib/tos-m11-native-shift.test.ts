import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {M11_TOS_SHIFT_HEADER as marker,M11_TOS_SHIFT_FLAG,encodeM11TosShiftScope,m11TosShiftScope,createM11TosShiftFetch,decideM11TosShiftIngress,validM11TosShiftCall} from "./tos-m11-native-shift";
import {guardM11TosShiftFacade,type M11TosShiftFacadeEnv} from "./tos-m11-native-shift.server";
import {m11NativeShiftPorts} from "./tos-m11-native-shift-ports";
import {shiftReadModel} from "../app/components/tos-vnext/core-adapters";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {handleHoProductionWorkerRequest} from "./ho-production-worker-routing";
const uuid=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={actorId:uuid(1),staffId:uuid(2),centerId:uuid(3)},other=uuid(4),termWeekId=uuid(5),submissionId=uuid(6),shiftTemplateId=uuid(7);
const origin="https://tos.pinohouse.art",host="tos.pinohouse.art",wf="/api/workforce",income="/api/tos-learning/workforce/payroll/income",q="?centerId="+scope.centerId,dates="&startDate=2026-12-01&endDate=2026-12-25";
const env={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",TOS_PRODUCTION_ADMISSION:"m11-shell-only-v1",TOS_PRODUCTION_NATIVE_BE:M11_TOS_SHIFT_FLAG};
const context={userId:scope.actorId,staffMemberId:scope.staffId,founderMode:false,centers:[{id:scope.centerId,displayName:"Synthetic",key:"QA",timeZone:"Asia/Ho_Chi_Minh"}],termWeeks:[]};
const draft={centerId:scope.centerId,termWeekId},submit={...draft,submissionId,expectedVersion:1},items={...submit,items:[{workDate:"2026-12-12",shiftTemplateId}]};
function req(path:string,method="GET",body?:unknown,headers:Record<string,string>={}){
 return new Request(origin+path,{method,headers:{host,origin,"sec-fetch-site":"same-origin",[marker]:encodeM11TosShiftScope(scope),cookie:"pino_staff_password_session=synthetic","content-type":"application/json",...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
}
test("PAP-2706 native Shift admission is exact default-off, independent of ordinary TOS routes",async()=>{
 const reads=[wf+"/context",wf+"/profile",wf+"/schedule"+q+dates,wf+"/timekeeping/current"+q,wf+"/timekeeping/history"+q+dates,wf+"/availability/weeks"+q,wf+"/availability"+q+"&termWeekId="+termWeekId,wf+"/availability/window"+q+"&termWeekId="+termWeekId,income+q+"&limit=20&offset=0",income+"/daily"+q+dates];
 for(const p of reads)assert.equal(decideM11ShellRequest(req(p),env).kind,"tos-native-api",p);
 const writes=[[wf+"/availability/draft","POST",draft],[wf+"/availability/items","PUT",items],[wf+"/availability/submit","POST",submit]] as const;
 for(const [p,m,b] of writes){assert.equal(decideM11TosShiftIngress(req(p,m,b),env)?.kind,"tos-native-api");assert.equal(validM11TosShiftCall(new URL(origin+p),m,scope,b),true);}
 for(const r of [req(wf+"/context","GET",undefined,{host:"bo.pinohouse.art"}),req(wf+"/context","GET",undefined,{[marker]:"spoof"}),req(wf+"/context","GET",undefined,{origin:"https://evil.invalid"}),req(wf+"/schedule"+q+dates+"&staffId="+other),req(wf+"/schedule?centerId="+other+dates),req(wf+"/schedule"+q+dates+"&centerId="+scope.centerId),req(wf+"/schedule"+q+"&startDate=2026-02-30&endDate=2026-03-10"),req(wf+"/timekeeping/current"),req(wf+"/timekeeping/check-in","POST",draft),req(wf+"/timekeeping/check-out","POST",{}),req(wf+"/availability/submit","POST",submit,{origin:"https://evil.invalid"}),req(income+q+"&limit=101&offset=0"),req(wf+"/founder/center-schedule"+q+dates),req(wf+"/context","GET",undefined,{"x-pino-staging-core-version":other})])assert.equal(decideM11ShellRequest(r,env).kind,"deny",r.url);
 assert.equal(decideM11ShellRequest(req(wf+"/context"),{...env,TOS_PRODUCTION_NATIVE_BE:"disabled"}).kind,"deny");
 assert.equal(decideM11TosShiftIngress(new Request(origin+wf+"/context",{headers:{host}}),env),null);
 let app=0,legacy=0,assets=0;const e={...env,ASSETS:{fetch:async()=>{assets++;return new Response("asset")}}};
 assert.equal(await (await handleHoProductionWorkerRequest(req(wf+"/context"),e,async()=>{app++;return new Response("app")},async()=>{legacy++;return new Response("legacy")})).text(),"app");
 assert.deepEqual({app,legacy,assets},{app:1,legacy:0,assets:0});
});
test("PAP-2706 native Shift BFF same credential and actual Core actor/Staff/Center proof precede all admitted commands",async()=>{
 let actual:unknown=context,status=200;const calls:unknown[]=[];
 const e:M11TosShiftFacadeEnv={...env,PINO_WORKFORCE_CORE:{async executeWithStaffPassword(r,t){assert.equal(t,"synthetic");calls.push(r);return {status,requestId:"context",body:{data:actual}};}}};
 const auth={kind:"password" as const,token:"synthetic"};
 const proof=await guardM11TosShiftFacade(req(wf+"/context"),e,auth,{},wf+"/context");assert.equal(proof?.status,200);assert.deepEqual((await proof?.json()).data,context);
 assert.equal(await guardM11TosShiftFacade(req(wf+"/availability/draft","POST",draft),e,auth,draft,wf+"/availability/draft"),null);
 assert.equal(await guardM11TosShiftFacade(req(wf+"/availability/items","PUT",items),e,auth,items,wf+"/availability/items"),null);
 assert.equal(await guardM11TosShiftFacade(req(income+q+"&limit=20&offset=0"),e,auth,{centerId:scope.centerId,limit:20,offset:"0"},income),null);
 const n=calls.length;
 for(const b of [{...submit,centerId:other},{...submit,expectedVersion:0},{...submit,staffId:other}])assert.equal((await guardM11TosShiftFacade(req(wf+"/availability/submit","POST",b),e,auth,b,wf+"/availability/submit"))?.status,400);
 assert.equal((await guardM11TosShiftFacade(req(wf+"/availability/items","PUT",{...items,items:[...items.items,...items.items]}),e,auth,{...items,items:[...items.items,...items.items]},wf+"/availability/items"))?.status,400);
 assert.equal((await guardM11TosShiftFacade(req(wf+"/context"),e,{kind:"support",token:"synthetic"},{},wf+"/context"))?.status,401);
 assert.equal((await guardM11TosShiftFacade(req(wf+"/context","GET",undefined,{cookie:"pino_staff_password_session=synthetic; pino_support_session=x"}),e,auth,{},wf+"/context"))?.status,401);
 assert.equal(calls.length,n);
 for(const v of [{...context,userId:other},{...context,staffMemberId:other},{...context,founderMode:true},{...context,centers:[]}]){actual=v;assert.equal((await guardM11TosShiftFacade(req(wf+"/availability/draft","POST",draft),e,auth,draft,wf+"/availability/draft"))?.status,401);}
 actual=context;status=403;assert.equal((await guardM11TosShiftFacade(req(wf+"/availability/draft","POST",draft),e,auth,draft,wf+"/availability/draft"))?.status,403);
 assert.ok(calls.every(r=>JSON.stringify(r)===JSON.stringify({method:"GET",path:"/context"})));
 assert.equal(await guardM11TosShiftFacade(new Request(origin+wf+"/context"),e,auth,{},wf+"/context"),null);
});
test("PAP-2706 native Shift adapter emits only exact scoped requests; no direct camera or foreign Center",async()=>{
 const seen:{url:string;method:string;body?:unknown}[]=[];
 const f=createM11TosShiftFetch(scope,async(input,init)=>{
  assert.equal(new Headers(init?.headers).get(marker),encodeM11TosShiftScope(scope));assert.equal(init?.credentials,"same-origin");assert.equal(init?.redirect,"error");seen.push({url:String(input),method:init?.method??"GET",...(init?.body?{body:JSON.parse(String(init.body))}:{})});return Response.json({data:{}});
 });
 await f(wf+"/schedule"+q+dates);
 await f(wf+"/availability/items",{method:"PUT",body:JSON.stringify(items)});
 assert.equal(seen.length,2);assert.deepEqual(seen[1]?.body,items);
 for(const p of [origin+wf+"/context","//evil.invalid/api/workforce/context",wf+"/timekeeping/check-in",wf+"/schedule?centerId="+other+dates,wf+"/context?staffId="+other])await assert.rejects(f(p));
 await assert.rejects(f(wf+"/availability/submit",{method:"POST",body:JSON.stringify({...submit,expectedVersion:"1"})}));
 assert.equal(seen.length,2);
});
test("PAP-2706 existing Shift model uses actual Core self reads and publishes after fresh scope proof only",async()=>{
 const calls:string[]=[];let active=context;
 const ports=m11NativeShiftPorts(scope,async(input,init)=>{
  assert.equal(new Headers(init?.headers).get(marker),encodeM11TosShiftScope(scope));
  const u=new URL(String(input),origin);calls.push(u.pathname);
  if(u.pathname===wf+"/context")return Response.json({data:active});
  if(u.pathname===wf+"/schedule")return Response.json({data:[{id:uuid(8),centerId:scope.centerId,workDate:"2026-12-12",status:"ACTIVE"}]});
  if(u.pathname===wf+"/timekeeping/current")return Response.json({data:null});
  if(u.pathname===wf+"/timekeeping/history")return Response.json({data:[]});
  if(u.pathname===income)return Response.json({data:{data:[],total:0,nextOffset:null}});
  if(u.pathname===income+"/daily")return Response.json({data:{data:[]}});
  throw Error("Unexpected path");
 });
 let published=0;const r=await shiftReadModel(scope.centerId,"2026-12-01","2026-12-25","2026-12-11",{expectedStaff:context,onSchedule:rows=>{assert.equal(calls.at(-1),wf+"/context");published=rows.length;}},ports);
 assert.equal(r.assignments.length,1);assert.equal(published,1);assert.equal(calls.filter(p=>p===wf+"/context").length,2);
 assert.ok(r.income);assert.ok(r.dailyIncome);
 active={...context,userId:other};await assert.rejects(shiftReadModel(scope.centerId,"2026-12-01","2026-12-25",undefined,undefined,ports));assert.equal(m11TosShiftScope(active,scope.centerId)?.actorId,other);
});
test("PAP-2706 canonical production Home and four-tab Shift mount only verified native adapter; existing camera remains unavailable",()=>{
 const page=readFileSync("app/tos/[[...segments]]/page.tsx","utf8"),ui=readFileSync("app/components/tos-vnext/TosVNextShift.tsx","utf8"),client=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8");
 assert.match(page,/nativeTosShiftEnabled\(env,"tos\.pinohouse\.art"\).*route\.app==="home".*route\.app==="shift"/);
 assert.match(page,/nativeShiftScope={scope}/);assert.match(page,/return <TosM11Shell/);
 assert.match(ui,/!!nativeShiftPorts&&!runtimeCameraAdmission/);assert.match(ui,/nativeShiftPorts={nativeShiftPorts}/);
 assert.match(client,/nativeShiftScope\?m11NativeShiftPorts/);
 for(const [f,path] of [["app/api/workforce/[...path]/route.ts","/api/workforce"],["app/api/tos-learning/[...path]/route.ts","/api/tos-learning/"]]){
  const s=readFileSync(f,"utf8");assert.ok(s.includes("guardM11TosShiftFacade(request,env,credential,body,"+'"'+path+'"'));
 }
});
