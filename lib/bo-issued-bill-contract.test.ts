import test from "node:test";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {issuedBillTarget,issuedBillQuery,parseIssuedBillRow,parseIssuedBillPage,parseSubscriptionBillRelation} from "./bo-issued-bill-contract";
const id=(n:number)=>`019a0000-0000-7000-8000-${String(n).padStart(12,"0")}`;
const center=id(1),billId=id(2),payer=id(3),student=id(4),at="2026-11-01T00:00:00.000Z";
const redacted={state:"REDACTED",label:null};
const row={billId,draftId:null,centerId:center,billCode:null,billCodeState:"UNAVAILABLE",creationSource:"INDEPENDENT_SALE",
 payerParentUserId:payer,payerDisplay:redacted,students:[{studentProfileId:student,display:redacted}],
 distinctStudentCount:1,studentsTruncated:false,subscriptionLineCount:1,currency:"VND",financialSource:"ISSUED_LEDGER",financialState:"AVAILABLE",
 netAmountMinor:100,collectedAmountMinor:0,balanceMinor:100,status:"OPEN",latestConfirmedPaymentAt:null,createdAt:at,
 freshness:{draftVersion:null,billVersion:1,transactionCount:0,transactionVersionSum:0,updatedAt:at}};
test("issued origin union validates without invented Draft identity or extras",()=>{
 const parsed=parseIssuedBillRow({...row,secret:"ignored"},center,billId);assert.equal(parsed.draftId,null);assert.ok(!("secret" in parsed));
 const draft=parseIssuedBillRow({...row,creationSource:"BILL_DRAFT",draftId:id(9),freshness:{...row.freshness,draftVersion:1}},center);
 assert.equal(draft.draftId,id(9));
 for(const bad of [{...row,draftId:id(9)},{...row,centerId:id(9)},{...row,status:"DRAFT"},{...row,balanceMinor:99},{...row,payerDisplay:{state:"AVAILABLE",label:""}},{...row,billId:id(9)}])assert.throws(()=>parseIssuedBillRow(bad,center,billId));
});
test("page cursor bound to stable order, no duplicates or foreign rows",()=>{
 const page={scopeCenterId:center,coverage:"CENTER_BOUND_ISSUED_SUBSCRIPTION_BILLS",snapshot:"SINGLE_SQL_STATEMENT",items:[row],hasMore:true,nextCursor:"ISSUED~"+at+"~"+billId};
 assert.equal(parseIssuedBillPage(page,center,1).items[0]!.billId,billId);
 assert.throws(()=>parseIssuedBillPage({...page,nextCursor:"ISSUED~"+at+"~"+id(6)},center,1));
 assert.throws(()=>parseIssuedBillPage({...page,items:[row,row],hasMore:false,nextCursor:null},center,2));
});
test("exact paths reject malformed Center, queries and cross-Center targets",()=>{
 const target=issuedBillTarget("/api/bo/billing/issued-bill-table/center/"+center+"/bill/"+billId)!;
 assert.equal(target.kind,"exact");
 assert.ok(issuedBillQuery(new URLSearchParams({centerId:center}),target));
 assert.equal(issuedBillQuery(new URLSearchParams({centerId:id(9)}),target),null);
 assert.equal(issuedBillQuery(new URLSearchParams({centerId:center,limit:"1"}),target),null);
 assert.equal(issuedBillTarget("/api/bo/billing/issued-bill-table/center/"+center+"/other/"+billId),null);
});
test("reverse relation exact subscription, line amount, empty and failure",()=>{
 const subscription=id(5),item={itemId:id(6),billId,subscriptionId:subscription,quantity:2,unitPriceMinor:100,discountAmountMinor:10,netItemAmountMinor:190,descriptionSnapshot:"Plan"};
 const r={scopeCenterId:center,subscriptionId:subscription,items:[item]};
 assert.deepEqual(parseSubscriptionBillRelation(r,center,subscription).items,[item]);
 assert.deepEqual(parseSubscriptionBillRelation({...r,items:[]},center,subscription).items,[]);
 assert.throws(()=>parseSubscriptionBillRelation({...r,items:[{...item,netItemAmountMinor:200}]},center,subscription));
 assert.throws(()=>parseSubscriptionBillRelation({...r,items:[item,item]},center,subscription));
 assert.throws(()=>parseSubscriptionBillRelation(r,id(9),subscription));
});

import {handleBoIssuedBillRequest} from "./bo-issued-bill-handler";
import {decideHostBoundary} from "./host-boundary";
const host="bo.staging.pinohouse.art",base="/api/bo/billing/issued-bill-table/center/"+center;
function request(path=base,query="centerId="+center,method="GET",hostname=host,headers:Record<string,string>={}){
 return new Request("https://"+hostname+path+"?"+query,{method,headers:{cookie:"pino_staff_password_session=synthetic",...headers}});
}
function setup(data:unknown,status=200){
 const calls:unknown[]=[];
 return {calls,env:{APP_ENV:"staging",PINO_BO_CORE:{async executeWithStaffPassword(request:unknown,token:string){
  calls.push(request);assert.equal(token,"synthetic");return {status,body:status===200?{data}:{secret:"do-not-echo"},requestId:"synthetic"};
 }}}};
}
test("host fence admits only exact BO Staging GET for all three API routes",()=>{
 const targets=[base,base+"/bill/"+billId,"/api/bo/billing/subscription-bills/center/"+center+"/subscription/"+id(5)];
 for(const p of targets){
  assert.equal(decideHostBoundary(host,p).action,"next");
  for(const method of ["POST","PUT","PATCH","DELETE","OPTIONS","HEAD"])assert.equal(decideHostBoundary(host,p,method).action,"not_found");
  for(const h of ["bo.pinohouse.art","ho.staging.pinohouse.art","tos.staging.pinohouse.art","evil.invalid"])assert.equal(decideHostBoundary(h,p).action,"not_found");
  assert.equal(decideHostBoundary(host,p+"/other").action,"not_found");
 }
});
test("BFF privately forwards only exact authenticated Center GET; upstream errors sanitized",async()=>{
 const page={scopeCenterId:center,coverage:"CENTER_BOUND_ISSUED_SUBSCRIPTION_BILLS",snapshot:"SINGLE_SQL_STATEMENT",items:[row],hasMore:false,nextCursor:null};
 const {env,calls}=setup(page);
 const result=await handleBoIssuedBillRequest(request(),env);assert.equal(result.status,200);assert.equal(result.headers.get("cache-control"),"no-store");
 assert.deepEqual(calls,[{method:"GET",path:"billing/issued-bill-table/center/"+center+"?limit=50",resource:{centerId:center}}]);
 const exact=setup(row);assert.equal((await handleBoIssuedBillRequest(request(base+"/bill/"+billId),exact.env)).status,200);
 assert.deepEqual(exact.calls,[{method:"GET",path:"billing/issued-bill-table/center/"+center+"/bill/"+billId,resource:{centerId:center}}]);
 const denied=await handleBoIssuedBillRequest(request(),setup(undefined,403).env);assert.equal(denied.status,403);assert.doesNotMatch(await denied.text(),/do-not-echo/);
 assert.equal((await handleBoIssuedBillRequest(request(),setup({...page,scopeCenterId:id(9)}).env)).status,502);
});
test("BFF denies missing auth, foreign host or origin, non-GET and mismatched scope before Core",async()=>{
 const {env,calls}=setup({});
 assert.equal((await handleBoIssuedBillRequest(request(undefined,undefined,"GET",host,{cookie:""}),env)).status,401);
 assert.equal((await handleBoIssuedBillRequest(request(undefined,undefined,"GET","evil.invalid"),env)).status,404);
 assert.equal((await handleBoIssuedBillRequest(request(undefined,undefined,"GET",host,{origin:"https://evil.invalid"}),env)).status,403);
 assert.equal((await handleBoIssuedBillRequest(request(undefined,undefined,"POST"),env)).status,405);
 assert.equal((await handleBoIssuedBillRequest(request(undefined,"centerId="+id(9)),env)).status,400);
 assert.equal(calls.length,0);
});

test("issued ledger follows complete pages and rejects overlap",async()=>{
 const {loadIssuedLedger}=await import("../app/bo/bills/issued-bill-provider");
 const run=(last:number)=>loadIssuedLedger(center,async url=>{
  const after=new URL(String(url),"https://local.invalid").searchParams.get("after");
  if(after)assert.equal(after,"ISSUED~"+at+"~"+id(101));
  return Response.json({data:{scopeCenterId:center,coverage:"CENTER_BOUND_ISSUED_SUBSCRIPTION_BILLS",snapshot:"SINGLE_SQL_STATEMENT",items:after?[{...row,billId:id(last)}]:Array.from({length:100},(_,i)=>({...row,billId:id(200-i)})),hasMore:!after,nextCursor:after?null:"ISSUED~"+at+"~"+id(101)}});
 },new AbortController().signal);
 assert.equal((await run(100)).length,101);
 await assert.rejects(run(101));
});
test("independent Sale opens without Draft and rejects unrelated reverse BillItem",async()=>{
 const {createIssuedBillSource}=await import("../app/bo/bills/issued-bill-provider");
 const scope={surface:"BO" as const,centerId:center},signal=new AbortController().signal;
 const fetcher:typeof fetch=async url=>{
  const path=String(url);
  if(path.includes("/subscription-bills/"))return Response.json({data:{scopeCenterId:center,subscriptionId:id(8),items:[]}});
  if(path.includes("/issued-bill-table/"))return Response.json({data:row});
  assert.equal(path,"/api/bo/billing/bills/"+billId);
  return Response.json({data:{bill:{id:billId,payerParentUserId:payer,version:1,dueOn:null,updatedAt:at},items:[{id:id(7),billId,studentProfileId:student,subscriptionId:id(8),quantity:1,descriptionSnapshot:"Course",unitPriceMinor:100}],transactions:[],netAmountMinor:100,balanceMinor:100,collectedAmountMinor:0}});
 };
 const source=createIssuedBillSource();
 assert.equal((await source.provider.detail(billId,scope,fetcher,signal))?.row.id,billId);
 assert.equal(source.lookup(billId,true)?.lines[0]?.target,undefined);
 assert.equal(await createIssuedBillSource({itemId:id(7),subscriptionId:id(8)}).provider.detail(billId,scope,fetcher,signal),null);
});

test("native Subscription Detail binds reverse BillItems to the exact selected Center and record",()=>{
 const native=readFileSync("app/bo/subscriptions/SubscriptionDirectoryDsa.tsx","utf8");
 assert.ok(native.includes('detailTab==="Detail"&&detail.row.centerId===centerId?<SubscriptionBillItems key={centerId+":"+detail.id} centerId={centerId} subscriptionId={detail.id}/>:null'));
 assert.equal(native.split("<SubscriptionBillItems ").length,2);
});