import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {handleHoProductionWorkerRequest} from "./ho-production-worker-routing";
import {authorizeM11BoOperations,guardM11PayrollRead} from "./bo-m11-workforce-auth";
import {M11_WORKFORCE_NOTE_API as note,validM11WorkforceNoteBody} from "./bo-m11-workforce-contract";
import {handleBoPayrollDailyRead,type BoPayrollDailyEnv} from "./bo-payroll-daily-handler";
import {handleNativeExceptionRead} from "./bo-payroll-exceptions-native-handler";
import {handleBoWorkforcePlanningRequest,type BoWorkforcePlanningEnv} from "./bo-workforce-planning-handler";
const uuid=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const center=uuid(1),other=uuid(2),staff=uuid(3),assignment=uuid(4),week=uuid(5),actor=uuid(6),day="2026-12-11";
const host="bo.pinohouse.art",origin="https://"+host;
const config={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const daily="/api/bo/workforce/payroll/daily",exception="/api/bo/workforce/payroll/read-only/extra-time/reviews",q="?centerId="+center,range=q+"&startDate=2026-12-01&endDate="+day+"&limit=15&offset=0";
function req(p:string,method="GET",body?:unknown,headers:Record<string,string>={}){return new Request(origin+p,{method,headers:{host,origin,"sec-fetch-site":"same-origin",cookie:"pino_staff_password_session=synthetic",...(method==="POST"?{"idempotency-key":"synthetic-note","content-type":"application/json"}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});}
test("PAP-2706 exact native Workforce and payroll TDD pages including record/detail URLs, default OFF",async()=>{
 const pages=["/bo/workforce-shift-plans"+q+"&record="+encodeURIComponent(center+":"+week),"/bo/workforce-availability"+q+"&record="+assignment,"/bo/workforce-assignments"+q,"/bo/payroll-daily"+q,"/bo/payroll-daily/"+staff+"/"+day+q+"&tab=specialized","/bo/payroll-exceptions"+q,"/bo/payroll-exceptions/"+assignment+q+"&tab=history"];
 for(const p of pages){const v=decideM11ShellRequest(req(p),config);assert.equal(v.kind,"bo-native",p);if(v.kind==="bo-native"){assert.equal(v.centerId,center);assert.equal(v.path,p.split("?")[0].split("/").slice(0,3).join("/"));}}
 assert.equal(decideM11ShellRequest(req("/bo/workforce-assignments"+q),{...config,BO_PRODUCTION_NATIVE_BE:"disabled",BO_PRODUCTION_NATIVE_READS:"workforce-read-v1"}).kind,"legacy");
 assert.equal(decideM11ShellRequest(req("/bo/payroll-daily"+q),{...config,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"bo");
 for(const r of [req("/bo/workforce-shift-plans"+q+"&record="+encodeURIComponent(other+":"+week)),req("/bo/workforce-assignments/extra"+q),req("/bo/payroll-daily/"+staff+"/2026-02-31"+q),req("/bo/payroll-exceptions/"+assignment+q+"&tab=admin"),req("/bo/payroll-daily"+q+"&fixture=1"),req("/bo/payroll-daily"+q,"POST"),req("/bo/payroll-exceptions"+q,"GET",undefined,{host:"bo.staging.pinohouse.art"}),req("/bo/workforce-availability"+q,"GET",undefined,{"next-action":"synthetic"})])assert.equal(decideM11ShellRequest(r,config).kind,"deny",r.url);
 let app=0,legacy=0,assets=0;
 const e={...config,ASSETS:{fetch:async()=>{assets++;return new Response("asset")}}};assert.equal(await(await handleHoProductionWorkerRequest(req(pages[4]),e,async()=>{app++;return new Response("app")},async()=>{legacy++;return new Response("legacy")})).text(),"app");assert.deepEqual({app,legacy,assets},{app:1,legacy:0,assets:0});
});
test("PAP-2706 exact payroll GET and same-origin Note POST, no new financial writer",()=>{
 for(const p of [daily+range,daily+"/"+staff+"/"+day+q,exception+range+"&status=PENDING",exception+"/"+assignment+q])assert.equal(decideM11ShellRequest(req(p),config).kind,"bo-native-api",p);
 for(const r of [req(daily+q),req(daily+range+"&centerId="+other),req(daily+range+"&limit=101"),req(daily+range+"&status=PENDING"),req(daily+"/"+staff+"/"+day+"/overrides"+q),req(exception+range+"&status=ALL"),req(exception+"/"+assignment+q+"&offset=0"),req(exception+range,"POST",{}),req(note,"GET"),req(note+"/","POST",{}),req(note,"POST",{},{"idempotency-key":""}),req(note,"POST",{},{origin:"https://evil.invalid"})])assert.equal(decideM11ShellRequest(r,config).kind,"deny",r.url);
 assert.equal(decideM11ShellRequest(req(note,"POST",{assignmentId:assignment,expectedUpdatedAt:day+"T12:00:00Z",note:"Synthetic"}),config).kind,"bo-native-api");
 for(const p of ["/api/bo/workforce/payroll/periods/"+assignment+"/staff/"+staff+"/finalize"+q,"/api/bo/workforce/payroll/extra-time/reviews/"+assignment+"/decision"+q,"/api/bo/workforce/planning/shift-plan"])assert.equal(decideM11ShellRequest(req(p,"POST",{}),config).kind,"legacy");
});
test("PAP-2706 payroll reauthorizes Staff permission and Center before existing Core scoped read",async()=>{
 const calls:string[]=[];let principal={surface:"BO",entitled:true,userId:actor,email:"synthetic@example.invalid",staffMemberId:staff,displayName:"Synthetic",permissionKeys:["workforce.plan.view","payroll.daily.view","payroll.extra_time.review.view"]};
 const e:BoPayrollDailyEnv={...config,PINO_BO_CORE:{async executeWithStaffPassword(r,t){assert.equal(t,"synthetic");calls.push(r.path);if(r.path==="context")return {status:200,requestId:"context",body:{data:principal}};if(r.path==="centers")return {status:200,requestId:"centers",body:{data:[{id:center,displayName:"Synthetic Center"}]}};assert.deepEqual(r.resource,{centerId:center});assert.equal(r.method,"GET");return {status:200,requestId:"read",body:{data:{data:[],total:0,nextOffset:null}}};}}};
 assert.equal((await authorizeM11BoOperations(req("/bo/workforce-assignments"+q).headers,e,"/bo/workforce-assignments",center)).selected.id,center);
 calls.length=0;
 const response=await handleBoPayrollDailyRead(req(daily+range),e,"workforce/payroll/daily");
 assert.equal(response.status,200);assert.equal(response.headers.get("x-request-id"),"read");assert.deepEqual(calls.slice(0,3),["context","context","centers"]);assert.equal(calls.length,4);assert.match(calls[3],/^workforce\/payroll\/daily\?/);
 calls.length=0;const ex=await handleNativeExceptionRead(req(exception+range),e);
 assert.equal(ex.status,200);assert.match(calls.at(-1)??"",/^workforce\/payroll\/extra-time\/reviews\?/);
 calls.length=0;assert.equal((await guardM11PayrollRead(req(daily+range.replace(center,other)),e))?.status,403);assert.deepEqual(calls,["context","context","centers"]);
 principal={...principal,permissionKeys:[]};calls.length=0;assert.equal((await guardM11PayrollRead(req(daily+range),e))?.status,403);assert.deepEqual(calls,["context"]);
 calls.length=0;assert.equal((await guardM11PayrollRead(req(daily+range),{...e,BO_PRODUCTION_NATIVE_BE:"disabled"}))?.status,404);assert.equal(calls.length,0);
 assert.equal((await guardM11PayrollRead(req(daily+range,"GET",undefined,{cookie:"pino_support_session=synthetic; pino_staff_password_session=synthetic"}),e))?.status,403);assert.equal(calls.length,0);
});
test("PAP-2706 existing note-only Core CAS and replay, no alternate actor/role fields",async()=>{
 const calls:unknown[]=[];
 const e:BoWorkforcePlanningEnv={...config,PINO_WORKFORCE_CORE:{async executePlanningWithStaffPassword(r,t){assert.equal(t,"synthetic");calls.push(r);return {status:200,requestId:"note",body:{data:{id:assignment}}};}}};
 const body={assignmentId:assignment,expectedUpdatedAt:day+"T12:00:00.000Z",note:"Synthetic"};
 assert.equal(validM11WorkforceNoteBody(body),true);
 assert.equal((await handleBoWorkforcePlanningRequest(req(note,"POST",body),e,"workforce/planning/assignment/note")).status,200);
 assert.deepEqual(calls,[{method:"POST",path:"assignment/note",body,idempotencyKey:"synthetic-note"}]);
 for(const v of [{...body,centerId:other},{...body,role:"MANAGER"},{...body,expectedUpdatedAt:"bad"},{...body,note:"a".repeat(501)}])assert.equal((await handleBoWorkforcePlanningRequest(req(note,"POST",v),e,"workforce/planning/assignment/note")).status,400);
 assert.equal((await handleBoWorkforcePlanningRequest(req(note,"POST",body),{...e,BO_PRODUCTION_NATIVE_BE:"disabled"},"workforce/planning/assignment/note")).status,404);assert.equal(calls.length,1);
});
test("PAP-2706 native renderer reuses canonical runtime, never enables Staging or new financial review",()=>{
 const read=(f:string)=>readFileSync(f,"utf8"),layout=read("app/bo/layout.tsx"),runtime=read("app/bo/components/registration/BoRuntimeBoundary.tsx"),route=read("app/bo/architecture/BoWorkforceRoute.tsx"),detail=read("app/bo/payroll-exceptions/[requestId]/BoPayrollExceptionDetail.tsx"),page=read("app/bo/payroll-exceptions/[requestId]/page.tsx"),shell=read("app/bo/shell/BoApplicationShell.tsx"),workspace=read("app/bo/components/registration/BoRegistrationWorkspace.tsx");
 assert.match(layout,/await authorizeM11BoOperations\(requestHeaders,env,shellPath/);
 assert.match(runtime,/RuntimeContext.Provider value=\{staging \? currentUser : null\}/);
 assert.match(runtime,/m11WorkforceModule\(path\)===moduleKey/);
 assert.match(route,/currentUser = stagingUser \?\? m11User \?\? nativeReadUser/);
 assert.match(route,/M11_WORKFORCE_SCOPE_DENIED/);
 assert.match(detail,/!readOnly&&canReviewStandalone/);
 assert.match(page,/readOnly=\{readOnly\}/);
 assert.match(shell,/fullDocumentNavigation:true/);
 assert.match(workspace,/source.fullDocumentNavigation&&!event.defaultPrevented/);
});
