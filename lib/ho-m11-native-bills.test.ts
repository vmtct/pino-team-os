import test from "node:test";
import assert from "node:assert/strict";
import {HO_BILLS_API as api} from "./ho-bills-contract";
import {handleHoBills,type HoBillsEnv} from "./ho-bills-facade";
import {decideHoProductionIngress,safeHoProductionReturnTo} from "./ho-production-admission";
import {M11_HO_BILLS_PAGE,M11_HO_BILLS_ACTOR,M11_HO_BILLS_MARKER,createM11HoBillsFetcher} from "./ho-m11-bills-contract";
import {hoProductionBillsSession,hoProductionCentersSession} from "./workspace-adapters/session";
import {hoProductionModuleKeys} from "./ho-production-navigation";
const id=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const actor=id(1),other=id(2),billId=id(3),payer=id(4),student=id(5),center=id(6),at="2026-12-12T00:00:00Z";
const host="ho.pinohouse.art",origin="https://"+host,key="synthetic-bill-void-key";
const config={APP_ENV:"production",HO_PRODUCTION_ADMISSION:"enabled",HO_PRODUCTION_FOUNDER_USER_IDS:actor,HO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const mark={[M11_HO_BILLS_MARKER]:"v1",[M11_HO_BILLS_ACTOR]:actor};
const command={expectedVersion:1,reason:"Synthetic duplicate",confirmed:true};
function sample(voided=false){const version=voided?2:1;return {
 bill:{id:billId,payerParentUserId:payer,currency:"VND",billDiscountMinor:0,dueOn:null,campaignReference:null,voidedAt:voided?at:null,createdAt:at,updatedAt:at,version},
 items:[{id:id(7),billId,studentProfileId:student,subscriptionId:id(8),productPlanId:id(9),quantity:1,unitPriceMinor:100,discountAmountMinor:0,descriptionSnapshot:"Synthetic",createdAt:at}],
 specialtyItems:[],walkinItems:[],transactions:[],grossAmountMinor:100,itemDiscountMinor:0,netAmountMinor:100,collectedAmountMinor:0,balanceMinor:voided?0:100,paymentState:voided?"VOID":"OPEN",isOverdue:false,
 history:voided?[{occurredAt:at,actorType:"founder",actorId:actor,action:"billing.bill_voided",outcome:"succeeded",payloadJson:JSON.stringify({reason:command.reason,private:"hidden"})}]:[],
 linkedIdentity:{draftId:id(10),billId,centerId:center,payerParentUserId:payer,draftVersion:1,billVersion:version,payerDisplay:{state:"AVAILABLE",label:"Synthetic payer"},students:[{studentProfileId:student,display:{state:"AVAILABLE",label:"Synthetic student"}}],studentsTruncated:false,distinctStudentCount:1}
};}
function req(path:string,method="GET",body?:unknown,extra:Record<string,string>={}){return new Request(origin+path,{method,headers:{host,cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"same-origin",...mark,...(method==="POST"?{origin,"content-type":"application/json","idempotency-key":key}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});}
test("HO Bills native ingress only exact private read and confirmed Void; no unrelated expansion",()=>{
 for(const p of [M11_HO_BILLS_PAGE,M11_HO_BILLS_PAGE+"?record="+billId,api,api+"/"+billId])assert.equal(decideHoProductionIngress(req(p),config),"application",p);
 assert.equal(decideHoProductionIngress(req(api+"/"+billId+"/void","POST",command),config),"application");
 for(const p of [api+"?centerId="+center,api+"/bad",api+"/"+billId+"/issue",api+"/"+billId+"/payments",M11_HO_BILLS_PAGE+"?record=bad",M11_HO_BILLS_PAGE+"?fixture=1",M11_HO_BILLS_PAGE+"?record="+billId+"&record="+other])assert.equal(decideHoProductionIngress(req(p),config),"deny",p);
 assert.equal(decideHoProductionIngress(req(api+"/"+billId+"/void","POST",command,{origin:"https://foreign.invalid"}),config),"deny");
 assert.equal(decideHoProductionIngress(req(api,"GET",undefined,{[M11_HO_BILLS_MARKER]:"invalid"}),config),"deny");
 assert.equal(decideHoProductionIngress(req(api),{...config,HO_PRODUCTION_NATIVE_BE:"disabled"}),"deny");
 assert.equal(safeHoProductionReturnTo(M11_HO_BILLS_PAGE+"?record="+billId,false,true),M11_HO_BILLS_PAGE+"?record="+billId);
 assert.deepEqual(hoProductionModuleKeys(false,true,true),["centers","productPlans","bills"]);
});
test("HO Bills requires live Founder and financial permission; linked names remain masked; exact Void CAS and audit readback",async()=>{
 let principal=actor,admitted=true,grants=["team.bo.access","billing.view"],voided=false,lateDeny=false,readback=true,wrongAudit=false;
 const calls:{method:string;path:string;body?:unknown}[]=[];
 const env:HoBillsEnv={...config,PINO_BO_CORE:{async executeWithStaffPassword(r,t){assert.equal(t,"synthetic");if(r.path==="ho/admission")return {status:admitted?200:403,requestId:"admission",body:{data:{admitted}}};assert.equal(r.path,"context");return {status:200,requestId:"context",body:{data:{userId:principal,email:"synthetic@example.invalid",surface:"BO",entitled:true,permissionKeys:lateDeny&&voided?["team.bo.access"]:grants}}};}},PINO_CORE:{async executeWithStaffPassword(r,t){
  assert.equal(t,"synthetic");calls.push(r);
  if(r.method==="POST"){assert.equal(r.path,"billing/bills/"+billId+"/void");assert.deepEqual(r.body,command);voided=true;return {status:200,requestId:"void",body:{data:sample(true)}};}
  const b=sample(voided&&readback);if(wrongAudit&&b.history.length)b.history[0]!.actorId=other;
  return {status:200,requestId:"read",body:{data:r.path==="billing/bills"?[b]:b}};
 }}};
 const get=(p:string,extra:Record<string,string>={})=>handleHoBills(req(p,"GET",undefined,extra),env);
 let r=await get(api);assert.equal(r.status,200);assert.doesNotMatch(await r.text(),/linkedIdentity|Synthetic payer|Synthetic student/);
 r=await get(api+"/"+billId);assert.equal(r.status,200);assert.doesNotMatch(await r.text(),/linkedIdentity|payloadJson/);
 calls.length=0;principal=other;assert.equal((await get(api)).status,403);assert.equal(calls.length,0);principal=actor;
 admitted=false;assert.equal((await get(api)).status,403);assert.equal(calls.length,0);admitted=true;
 grants=["team.bo.access"];assert.equal((await get(api)).status,403);assert.equal(calls.length,0);grants.push("billing.view");
 const post=(body:unknown=command)=>handleHoBills(req(api+"/"+billId+"/void","POST",body),env);
 calls.length=0;r=await post();assert.equal(r.status,200);assert.deepEqual(calls.map(c=>c.method),["GET","POST","GET"]);assert.doesNotMatch(await r.text(),/linkedIdentity/);
 calls.length=0;assert.equal((await post()).status,409);assert.equal(calls.some(c=>c.method==="POST"),false);
 voided=false;readback=false;calls.length=0;assert.equal((await post()).status,503);assert.equal(calls.filter(c=>c.method==="POST").length,1);
 voided=false;readback=true;wrongAudit=true;calls.length=0;assert.equal((await post()).status,503);assert.equal(calls.filter(c=>c.method==="POST").length,1);wrongAudit=false;
 voided=false;lateDeny=true;calls.length=0;assert.equal((await post()).status,503);assert.equal(calls.filter(c=>c.method==="POST").length,1);
 lateDeny=false;voided=false;calls.length=0;assert.equal((await post({...command,actorId:other})).status,400);assert.equal(calls.length,0);
});
test("HO Bills scoped reader adapter and domain command transport cannot widen Centers or impersonate another actor",async()=>{
 let grants=["team.bo.access","billing.view"],principal=actor;
 const paths:string[]=[];const fetcher:typeof fetch=async(input,init)=>{const u=new URL(String(input));paths.push(u.pathname);
 if(u.pathname==="/api/bo/context")return Response.json({data:{surface:"BO",entitled:true,userId:principal,permissionKeys:grants}});
 assert.equal(new Headers(init?.headers).get(M11_HO_BILLS_ACTOR),actor);return Response.json({data:[]});};
 const session=hoProductionBillsSession(origin,actor,fetcher),signal=new AbortController().signal;
 await assert.rejects(session.transport(api));assert.equal(paths.length,0);
 await session.refresh(signal);await session.transport(api);
 const n=paths.length;
 await assert.rejects(session.transport("/api/bo/centers"));await assert.rejects(session.transport(api+"/"+billId+"/void",{method:"POST"}));assert.equal(paths.length,n);
 principal=other;await assert.rejects(session.refresh(signal));await assert.rejects(session.transport(api));session.dispose();principal=actor;
 const centers=hoProductionCentersSession(origin,fetcher);await assert.rejects(centers.transport(api));centers.dispose();
 const domain=createM11HoBillsFetcher(actor,fetcher);await domain(api+"/"+billId+"/void",{method:"POST"});await assert.rejects(domain("https://foreign.invalid"+api));await assert.rejects(domain(api,{headers:{[M11_HO_BILLS_ACTOR]:other}}));
});
