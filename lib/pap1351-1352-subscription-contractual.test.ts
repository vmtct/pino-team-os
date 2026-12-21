import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {planBoSubscriptionContractualRequest} from "./bo-subscription-contractual-facade";
import {editSubscriptionContractEnd,readSubscriptionDiaryConsumption,readSubscriptionContractEnd,assertContractEndReadback,type ContractEndState} from "./bo-subscription-contractual-api";
import {BO_STAGING_HOSTNAME,BO_HOSTNAME,HO_STAGING_HOSTNAME,decideHostBoundary} from "./host-boundary";
const sub="01999999-9999-7999-8999-999999999999",center="01999999-9999-7999-8999-999999999998",other="01999999-9999-7999-8999-999999999997";
const read="subscriptions/"+sub+"/diary-consumption",patch="subscriptions/"+sub+"/contractual-end",query="?centerId="+center;
const base="https://"+BO_STAGING_HOSTNAME+"/api/bo/";
const body={contractualEndsOn:"2027-03-14",expectedVersion:2,reason:"Agreed date"};
const key="exact-contract-edit-key";
function request(path:string,method="GET",suffix=query,payload:unknown=body,headers:Record<string,string>={"content-type":"application/json","idempotency-key":key}){
 return new Request(base+path+suffix,{method,headers,...(method==="GET"?{}:{body:JSON.stringify(payload)})});
}
test("PAP-1351/PAP-1352 only exact BO Staging routes and methods are admitted",async()=>{
 for(const [path,method] of [[read,"GET"],[patch,"GET"],[patch,"PATCH"]] as const){
  assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,"/api/bo/"+path,method),{action:"next"});
  for(const host of [BO_HOSTNAME,HO_STAGING_HOSTNAME,"tos.staging.pinohouse.art"])assert.deepEqual(decideHostBoundary(host,"/api/bo/"+path,method),{action:"not_found"});
  assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,"/api/bo/"+path+"/extra",method),{action:"not_found"});
  assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,"/api/bo/"+path.replace(sub,"bad-id"),method),{action:"not_found"});
  assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,"/api/bo/"+path,"POST"),{action:"not_found"});
 }
 const route=await readFile("app/api/bo/[...path]/route.ts","utf8");
 assert.match(route,/isBoSubscriptionContractualPath\(joined\).*handleBoSubscriptionContractualRequest/);
});
test("PAP-1351/PAP-1352 facade passes exact immutable scope, input and replay key only",async()=>{
 assert.deepEqual(await planBoSubscriptionContractualRequest(request(read),read),{method:"GET",path:read,resource:{centerId:center}});
 assert.deepEqual(await planBoSubscriptionContractualRequest(request(patch),patch),{method:"GET",path:patch,resource:{centerId:center}});
 assert.deepEqual(await planBoSubscriptionContractualRequest(request(patch,"PATCH"),patch),{method:"PATCH",path:patch,resource:{centerId:center},body,idempotencyKey:key});
 for(const q of ["","?centerId="+center+"&centerId="+other,query+"&pathId="+other,"?centerId=bad"])await assert.rejects(planBoSubscriptionContractualRequest(request(read,"GET",q),read),RangeError);
 await assert.rejects(planBoSubscriptionContractualRequest(request(patch,"POST"),patch),RangeError);
 await assert.rejects(planBoSubscriptionContractualRequest(request(patch,"PATCH",query,body,{"content-type":"application/json"}),patch),RangeError);
 for(const payload of [{...body,contractualEndsOn:"2027-02-30"},{...body,expectedVersion:0},{...body,reason:" "},{...body,purchasedUnits:5},{...body,centerId:other}])await assert.rejects(planBoSubscriptionContractualRequest(request(patch,"PATCH",query,payload),patch),RangeError);
 await assert.rejects(planBoSubscriptionContractualRequest(new Request("https://"+BO_HOSTNAME+"/api/bo/"+read+query),read),RangeError);
});
test("PAP-1351 client keeps zero, unavailable, ambiguous and denied distinct; aborts stale Center",async()=>{
 const controller=new AbortController(),calls:string[]=[];
 const response={status:"AVAILABLE",subscriptionId:sub,consumedSessions:0,unallocated:7,ambiguous:2,provenance:"PATH_DIARY_HISTORICAL_ENROLLMENT"};
 const transport:typeof fetch=async(input,init)=>{calls.push(String(input));assert.equal(init?.method,"GET");assert.equal(init?.cache,"no-store");assert.equal(init?.signal,controller.signal);return Response.json({data:response});};
 assert.deepEqual(await readSubscriptionDiaryConsumption(sub,center,controller.signal,transport),response);
 assert.deepEqual(calls,["/api/bo/"+read+query]);
 assert.deepEqual(await readSubscriptionDiaryConsumption(sub,center,controller.signal,async()=>Response.json({data:{status:"UNAVAILABLE",subscriptionId:sub,reason:"SERVICE_START_UNKNOWN"}})),{status:"UNAVAILABLE",subscriptionId:sub,reason:"SERVICE_START_UNKNOWN"});
 await assert.rejects(readSubscriptionDiaryConsumption(sub,center,controller.signal,async()=>Response.json({data:{...response,subscriptionId:other}})),/Unexpected Subscription/);
 await assert.rejects(readSubscriptionDiaryConsumption(sub,center,controller.signal,async()=>Response.json({data:{...response,consumedSessions:null}})),/Invalid Diary/);
 await assert.rejects(readSubscriptionDiaryConsumption(sub,center,controller.signal,async()=>Response.json({error:{message:"Denied"}},{status:403})),{status:403});
 controller.abort();
 await assert.rejects(readSubscriptionDiaryConsumption(sub,center,controller.signal,transport),/Center changed/);
 assert.equal(calls.length,1);
});
test("PAP-1352 client exact replay, Center/ID/date/version attestation, no fabricated balance",async()=>{
 const receipt={subscriptionId:sub,centerId:center,previousContractualEndsOn:"2027-02-28",contractualEndsOn:body.contractualEndsOn,version:3,editedAt:"2026-12-15T01:00:00.000Z"},calls:unknown[]=[];
 const transport:typeof fetch=async(input,init)=>{calls.push({input,method:init?.method,key:new Headers(init?.headers).get("idempotency-key"),body:JSON.parse(String(init?.body))});return Response.json({data:receipt});};
 assert.deepEqual(await editSubscriptionContractEnd(sub,center,body,key,transport),receipt);
 assert.deepEqual(await editSubscriptionContractEnd(sub,center,body,key,transport),receipt);
 assert.deepEqual(calls,[{input:"/api/bo/"+patch+query,method:"PATCH",key,body},{input:"/api/bo/"+patch+query,method:"PATCH",key,body}]);
 for(const invalid of [{...receipt,centerId:other},{...receipt,subscriptionId:other},{...receipt,version:2},{...receipt,contractualEndsOn:"2027-04-01"}])await assert.rejects(editSubscriptionContractEnd(sub,center,body,key,async()=>Response.json({data:invalid})),/Invalid contract edit receipt/);
 await assert.rejects(editSubscriptionContractEnd(sub,center,body,key,async()=>Response.json({error:{message:"Stale version"}},{status:409})),{status:409});
});

test("PAP-1351 native Detail uses read-only Diary projection, separate from the table and existing four tabs",async()=>{
 const [native,progress]=await Promise.all([readFile("app/bo/subscriptions/SubscriptionDirectoryDsa.tsx","utf8"),readFile("app/bo/subscriptions/BoSubscriptionDiaryProgress.tsx","utf8")]);
 assert.match(native,/detailTab==="Detail"&&detail\.row\.centerId===centerId\?<BoSubscriptionDiaryProgress key=\{detail\.id\+":"\+centerId\}/);
 assert.match(progress,/readSubscriptionDiaryConsumption\(subscriptionId,centerId,ctl\.signal\)/);
 assert.match(progress,/record\.id!==subscriptionId\|\|record\.centerId!==centerId/);
 assert.match(progress,/return\(\)=>ctl\.abort\(\)/);
 assert.match(progress,/load\.value\.status==="UNAVAILABLE"/);
 assert.match(progress,/consumedSessions:projection\.consumedSessions/);
 assert.match(progress,/<PropertySections/);
 assert.match(progress,/canEdit=\{\(\)=>false\}/);
 assert.doesNotMatch(progress,/historicalBalance|effectiveAvailableUnits|remainingUnits|consumedSessions\s*\?\?\s*0|editSubscriptionContractEnd/);
});

test("PAP-1352 contract state is authorized by Core, with bounded typed history and no raw audit payload",async()=>{
 const ctl=new AbortController(),history=[{previousContractualEndsOn:"2027-02-28",contractualEndsOn:"2027-03-14",version:3,editedAt:"2026-12-15T01:00:00.000Z",actorLabel:"STAFF",reason:"Agreed date"}];
 const state={subscriptionId:sub,centerId:center,contractualEndsOn:"2027-03-14",version:3,minimumEndDate:"2026-12-15",canEdit:true,history,historyTruncated:false};
 const call=async(payload:unknown)=>readSubscriptionContractEnd(sub,center,ctl.signal,async(input,init)=>{assert.equal(String(input),"/api/bo/"+patch+query);assert.equal(init?.method,"GET");assert.equal(init?.cache,"no-store");return Response.json({data:payload});});
 assert.deepEqual(await call({...state,actorId:"must not project"}),state);
 const readOnly={...state,canEdit:false,history:[{...history[0],reason:null}]};assert.deepEqual(await call(readOnly),readOnly);
 for(const invalid of [{...state,centerId:other},{...state,version:0},{...state,minimumEndDate:"2027-04-01"},{...state,history:[...history,...history]},{...state,history:[{...history[0],version:4}]},{...state,history:[{...history[0],previousContractualEndsOn:"2027-02-31"}]}])await assert.rejects(call(invalid),/contract edit/);
 ctl.abort();await assert.rejects(call(state),/Center changed/);
});

test("PAP-1352 edit success requires exact durable audit and current-state readback",()=>{
 const receipt={subscriptionId:sub,centerId:center,previousContractualEndsOn:"2027-02-28",contractualEndsOn:"2027-03-14",version:3,editedAt:"2026-12-15T01:00:00.000Z"};
 const state:ContractEndState={subscriptionId:sub,centerId:center,contractualEndsOn:receipt.contractualEndsOn,version:3,minimumEndDate:"2026-12-15",canEdit:true,history:[{...receipt,actorLabel:"STAFF",reason:"Agreed date"}],historyTruncated:false};
 assert.doesNotThrow(()=>assertContractEndReadback(state,receipt));
 assert.doesNotThrow(()=>assertContractEndReadback({...state,version:4,contractualEndsOn:"2027-04-01"},receipt));
 for(const invalid of [{...state,centerId:other},{...state,version:2},{...state,contractualEndsOn:"2027-04-01"},{...state,history:[]},{...state,history:[{...state.history[0]!,editedAt:"2026-12-15T01:01:00.000Z"}]}])assert.throws(()=>assertContractEndReadback(invalid,receipt),/not verified/);
});
test("PAP-1352 one DSA end field, Core-authorized same-ID editor and bounded history",async()=>{
 const [native,panel]=await Promise.all([readFile("app/bo/subscriptions/SubscriptionDirectoryDsa.tsx","utf8"),readFile("app/bo/subscriptions/BoSubscriptionContractFields.tsx","utf8")]);
 assert.match(native,/version:canonical.version/);
 assert.match(native,/<BoSubscriptionContractFields key=\{detail\.id\+":"\+centerId\+":"\+detail\.row\.version\+":"\+detailTab\}/);
 assert.match(panel,/state\.version===record\.version/);
 assert.match(panel,/field\.key==="end"/);
 assert.match(panel,/editSubscriptionContractEnd\(subscriptionId,centerId,exact\.body,exact\.key\)/);
 assert.match(panel,/assertContractEndReadback\(current,receipt\)/);
 assert.match(panel,/fence\.current\|\|!state\.canEdit/);
 assert.match(panel,/state\.history\.map/);
 assert.match(panel,/className="edit-popover"/);
 assert.doesNotMatch(panel,/effectiveAvailableUnits|historicalBalance|remainingUnits|boApi\.subscriptionById/);
});

test("PAP-1351 direct Diary balance distinguishes unknown, zero and overage",async()=>{
 const signal=new AbortController().signal;
 const read=(purchasedSessions:number|null,remainingSessions:number|null,overage:boolean|null)=>
  readSubscriptionDiaryConsumption(sub,center,signal,async()=>Response.json({data:{
   status:"AVAILABLE",subscriptionId:sub,consumedSessions:6,purchasedSessions,remainingSessions,overage,provenance:"DIRECT_DIARY_LINK"
  }}));
 assert.equal(Reflect.get(await read(8,2,false),"remainingSessions"),2);
 assert.equal(Reflect.get(await read(6,0,false),"remainingSessions"),0);
 assert.equal(Reflect.get(await read(5,-1,true),"remainingSessions"),-1);
 assert.equal(Reflect.get(await read(null,null,null),"remainingSessions"),null);
 await assert.rejects(read(5,0,false),/Invalid Diary/);
 await assert.rejects(read(5,-1,false),/Invalid Diary/);
 await assert.rejects(read(null,0,false),/Invalid Diary/);
});

test("PAP-1351 projects only date, identity and status for a visible Diary",async()=>{
 const source={id:sub,day:"2026-09-08",status:"CLOSED"};
 const result=await readSubscriptionDiaryConsumption(sub,center,new AbortController().signal,
  async()=>Response.json({data:{status:"AVAILABLE",subscriptionId:sub,provenance:"DIRECT_DIARY_LINK",
   consumedSessions:2,purchasedSessions:5,remainingSessions:3,overage:false,sources:[{...source,notes:"private"}]}}));
 assert.deepEqual(Reflect.get(result,"sources"),[source]);
});
