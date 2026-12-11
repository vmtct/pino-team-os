import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {handleHoProductionWorkerRequest} from "./ho-production-worker-routing";
import {handleBoPayrollPeriodRequest,type BoPayrollPeriodEnv} from "./bo-payroll-period-handler";
const id=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),period=id(2),staff=id(3),exception=id(4),other=id(5);
const origin="https://bo.pinohouse.art",page="/bo/payroll-periods",api="/api/bo/workforce/payroll/periods";
const cfg={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const q="?centerId="+center,record=q+"&record="+period,person=record+"&incomeStaff="+staff;
function req(p:string,method="GET",extra:Record<string,string>={}){return new Request(origin+p,{method,headers:{host:"bo.pinohouse.art",cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"same-origin",...extra}});}
test("PAP-2706 native payroll period Phase R retains exact original table/drawer/detail and income drilldown URLs",async()=>{
 for(const p of [page,page+q,page+record,page+record+"&tab=history",page+record+"&tab=settlements&incomeDrawer="+staff,page+person,page+person+"&incomeDay=2026-12-11&fromSettlement=1&tab=specialized",page+person+"&incomeException="+exception+"&tab=history"]){
  const v=decideM11ShellRequest(req(p),cfg);
  assert.equal(v.kind,"bo-native",p);
  if(v.kind==="bo-native")assert.equal(v.path,page);
 }
 for(const p of [page+"/extra",page+q+"&centerId="+other,page+q+"&tab=history",page+record+"&incomeDrawer="+staff,page+record+"&tab=settlements&incomeDrawer="+staff+"&incomeStaff="+staff,page+person+"&incomeDay=2026-02-30",page+person+"&incomeException="+exception+"&incomeDay=2026-12-11",page+person+"&fromSettlement=1",page+person+"&tab=settlements",page+record+"&fixture=1",page+record+"&role=Founder"])assert.equal(decideM11ShellRequest(req(p),cfg).kind,"deny",p);
 assert.equal(decideM11ShellRequest(req(page+record,"POST"),cfg).kind,"deny");
 assert.equal(decideM11ShellRequest(req(page+record,"GET",{"next-action":"synthetic"}),cfg).kind,"deny");
 assert.equal(decideM11ShellRequest(req(page+q),{...cfg,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"bo");
 // A typed address/bar/bookmark must reach the authenticated page, not accidentally 404.
 for(const site of ["none","same-site","cross-site"])assert.equal(decideM11ShellRequest(req(page+record,"GET",{"sec-fetch-site":site,"sec-fetch-mode":"navigate"}),cfg).kind,"bo-native");
 assert.equal(decideM11ShellRequest(req("/bo/payroll-daily"+q,"GET",{"sec-fetch-site":"none","sec-fetch-mode":"navigate"}),cfg).kind,"bo-native");
 assert.equal(decideM11ShellRequest(req(page+record,"GET",{"sec-fetch-site":"cross-site","sec-fetch-mode":"cors"}),cfg).kind,"deny");
 assert.equal(decideM11ShellRequest(req(page+record,"GET",{origin:"https://evil.invalid","sec-fetch-site":"cross-site","sec-fetch-mode":"navigate"}),cfg).kind,"deny");
});
test("PAP-2706 exact Phase R history GETs enter application; Stage-only writer ingress never expands",async()=>{
 const history=api+"/"+period+"/history"+q+"&limit=50&offset=0",income=api+"/"+period+"/staff/"+staff+"/income-history"+q+"&limit=5&offset=0";
 for(const p of [history,income]){
  assert.equal(decideM11ShellRequest(req(p),cfg).kind,"bo-native-api");
  assert.equal(decideM11ShellRequest(req(p),{...cfg,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"legacy");
  for(const method of ["HEAD","POST","PATCH","DELETE"])assert.equal(decideM11ShellRequest(req(p,method),cfg).kind,"deny");
  assert.equal(decideM11ShellRequest(req(p,"GET",{"sec-fetch-site":"none","sec-fetch-mode":"navigate"}),cfg).kind,"deny");
 }
 for(const p of [api+"/"+period+"/history"+q+"&limit=51",api+"/"+period+"/staff/"+staff+"/income-history"+q+"&limit=11",history+"&offset=0",income+"&staffId="+other,api+"/"+period+"/history/extra"+q,api+"/"+period+"/staff/"+staff+"/income-history"+q+"&centerId="+center])assert.equal(decideM11ShellRequest(req(p),cfg).kind,"deny",p);
 for(const p of [api+q,api+"/"+period+q,api+"/"+period+"/staff-rollup"+q,api+"/"+period+"/cancel"+q,api+"/"+period+"/staff/"+staff+"/finalize"+q,api+"/"+period+"/staff/"+staff+"/financial-adjustments"+q])assert.equal(decideM11ShellRequest(req(p),cfg).kind,"legacy",p);
 let apps=0,assets=0,legacy=0;
 const e={...cfg,ASSETS:{fetch:async()=>{assets++;return new Response("asset")}}};
 const res=await handleHoProductionWorkerRequest(req(income),e,async()=>{apps++;return new Response("application")},async()=>{legacy++;return new Response("legacy")});
 assert.equal(await res.text(),"application");assert.deepEqual({apps,assets,legacy},{apps:1,assets:0,legacy:0});
});
test("PAP-2706 actual period history BFF rechecks Staff and Center with exact Core resource, no financial grant",async()=>{
 const calls:{path:string;method:string;resource?:unknown}[]=[];
 let principal={surface:"BO",entitled:true,userId:id(6),email:"synthetic@example.invalid",staffMemberId:staff,displayName:"Synthetic",permissionKeys:["payroll.period.view"]};
 const env:BoPayrollPeriodEnv={...cfg,PINO_BO_CORE:{async executeWithStaffPassword(r,token){
  assert.equal(token,"synthetic");calls.push(r);
  if(r.path==="context")return {status:200,requestId:"context",body:{data:principal}};
  if(r.path==="centers")return {status:200,requestId:"centers",body:{data:[{id:center,displayName:"Synthetic Center"}]}};
  assert.deepEqual(r.resource,{centerId:center});assert.equal(r.method,"GET");
  return {status:200,requestId:"phase-r",body:{data:{centerId:center,periodId:period,events:[],offset:0,nextOffset:null}}};
 }}};
 const p=api+"/"+period+"/history"+q+"&limit=50&offset=0",path=p.split("?")[0].slice("/api/bo/".length);
 const r=await handleBoPayrollPeriodRequest(req(p),env,path);assert.equal(r.status,200);assert.equal(r.headers.get("x-request-id"),"phase-r");assert.equal(calls.length,4);assert.equal(calls.at(-1)?.path,path+q+"&limit=50&offset=0");
 calls.length=0;assert.equal((await handleBoPayrollPeriodRequest(req(p.replace(center,other)),env,path)).status,403);assert.deepEqual(calls.map(x=>x.path),["context","context","centers"]);
 calls.length=0;principal={...principal,permissionKeys:[]};assert.equal((await handleBoPayrollPeriodRequest(req(p),env,path)).status,403);assert.deepEqual(calls.map(x=>x.path),["context"]);
 calls.length=0;assert.equal((await handleBoPayrollPeriodRequest(req(p),{...env,BO_PRODUCTION_NATIVE_BE:"disabled"},path)).status,404);assert.equal(calls.length,0);
 assert.equal((await handleBoPayrollPeriodRequest(req(p,"GET",{cookie:"pino_support_session=synthetic; pino_staff_password_session=synthetic"}),env,path)).status,403);assert.equal(calls.length,0);
});
test("PAP-2706 Phase R retains actual read renderer and disables all unaccepted writer controls at runtime",()=>{
 const read=(f:string)=>readFileSync("app/bo/payroll-periods/"+f,"utf8");
 const layout=read("layout.tsx"),entry=read("page.tsx"),view=read("BoNativePayrollPeriods.tsx"),prop=read("PeriodProperties.tsx"),drawer=read("SettlementIncomeDrawer.tsx"),ex=read("SettlementExceptionDetail.tsx");
 assert.match(layout,/await authorizeM11BoOperations/);assert.match(layout,/<M11PayrollPhaseRProvider>/);
 assert.match(entry,/if\(phaseR&&!stagingUser\)return <BoNativePayrollPeriods readOnly\/>/);
 assert.match(entry,/return stagingUser \? <BoNativePayrollPeriods\/>/);
 assert.match(view,/!readOnly&&current\?\.canCreate/);
 assert.match(view,/<PeriodProperties readOnly=\{readOnly\}/);
 assert.match(view,/<SettlementIncomeDrawer readOnly=\{readOnly\}/);
 assert.match(view,/<SettlementExceptionDetail readOnly=\{readOnly\}/);
 assert.match(view,/periodSummaries\(page\.periodTotals\)/);
 assert.match(prop,/const allowed=!readOnly&&row\.canEdit/);assert.match(prop,/const canCancel=!readOnly&&mayCancelNativePeriod/);
 assert.match(drawer,/const readiness=!readOnly&&source&&result/);assert.match(drawer,/const adjustmentEligible=!readOnly&&!localReview/);
 assert.equal((drawer.match(/if\(readOnly\|\|localReview\|\|!source/g)??[]).length,3);
 assert.match(ex,/setEligible\(!readOnly&&canReviewSettlementException/);assert.match(ex,/if\(readOnly\|\|!row\|\|!eligible/);
});
