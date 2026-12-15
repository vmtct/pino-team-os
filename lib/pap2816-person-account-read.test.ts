import test from "node:test";
import assert from "node:assert/strict";
import {handleBoPersonAccountRead,type BoPersonAccountReadEnv} from "./bo-person-account-read-handler";
import {PERSON_ACCOUNT_M1B_CENTER as C,PERSON_ACCOUNT_PATH as P,personAccountReadRequest,projectPersonAccountRead} from "./bo-person-account-read-contract";
import {decideHostBoundary} from "./host-boundary";
import type {BoAccessRequest} from "./bo-core";
const A="01912345-6789-7abc-8def-0123456789ab",B="01912345-6789-7abc-8def-0123456789ac",origin="https://bo.staging.pinohouse.art",t="2026-12-15T00:00:00.000Z";
const row={personId:A,personVersion:3,fullName:"Synthetic Person",displayName:"Synthetic Person",age:42,mobileLastFour:"0000",roles:["Parent"],roleEligibility:"ELIGIBLE_ACTOR_LINK",label:"Synthetic Person",account:{status:"ACTIVE",createdAt:t,createdBy:null,updatedAt:t,updatedBy:null,version:1,createdCenterId:C,createdByUserId:B,updatedByUserId:B},loginReadiness:{mobileVerified:false,credentialReady:false,ready:false}};
const list=(items:unknown[]=[row],scope=C,nextPersonId:string|null=null)=>({data:{scopeCenterId:scope,items,nextPersonId}});
const url=(path=P,q="?centerId="+C,host=origin)=>host+"/api/bo/"+path+q;
const req=(path=P,q="?centerId="+C,method="GET",auth=true,host=origin,headers:Record<string,string>={})=>new Request(url(path,q,host),{method,headers:{...(auth?{cookie:"pino_staff_password_session=synthetic-test-session"}:{}),...headers}});
function stub(body:unknown=list(),status=200){
 const requests:BoAccessRequest[]=[];
 const env:BoPersonAccountReadEnv={APP_ENV:"staging",PAP2816_PERSON_ACCOUNT_M1B:"1",PINO_BO_CORE:{async executeWithStaffPassword(request,token){assert.equal(token,"synthetic-test-session");requests.push(request);return{status,body,requestId:"synthetic-receipt"};}}};
 return {env,requests};
}
test("exact read host admission; no write or descendant and no production/HO/TOS",()=>{
 for(const p of [P,P+"/"+A]){
  assert.equal(decideHostBoundary("bo.staging.pinohouse.art","/api/bo/"+p,"GET").action,"next");
  for(const method of ["POST","PATCH","DELETE","HEAD"])assert.equal(decideHostBoundary("bo.staging.pinohouse.art","/api/bo/"+p,method).action,"not_found");
  for(const host of ["bo.pinohouse.art","ho.staging.pinohouse.art","tos.staging.pinohouse.art"])assert.equal(decideHostBoundary(host,"/api/bo/"+p,"GET").action,"not_found");
 }
 assert.equal(decideHostBoundary("bo.staging.pinohouse.art","/api/bo/"+P+"/"+A+"/pin","GET").action,"not_found");
});
test("read exact QA Center; query canonicalization, no caller identity, no credential forwarding in response",async()=>{
 const {env,requests}=stub(list([{...row,temporaryPin:"000000",account:{...row.account,session:"do-not-expose"}}]));
 const r=await handleBoPersonAccountRead(req(P,"?centerId="+C+"&limit=25&search=Test"),env,P);
 assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"no-store");
 assert.deepEqual(requests,[{method:"GET",path:P+"?limit=25&search=Test",resource:{centerId:C}}]);
 const body=await r.json(),projected=body.data.items[0];
 assert.equal(projected.personId,A);assert.equal(projected.mobileDisplay,null);assert.equal(projected.loginReadiness.ready,false);
 assert.ok(!JSON.stringify(body).includes("temporaryPin"));assert.ok(!JSON.stringify(body).includes("do-not-expose"));assert.ok(!JSON.stringify(body).includes("createdByUserId"));
});
test("flag off, non-staging, wrong host/header, wrong center, unknown/duplicate query and method deny before Core",async()=>{
 const {env,requests}=stub();
 const q="?centerId="+C;
 for(const flag of [undefined,"0"])assert.equal((await handleBoPersonAccountRead(req(),{...env,PAP2816_PERSON_ACCOUNT_M1B:flag},P)).status,404);
 assert.equal((await handleBoPersonAccountRead(req(),{...env,APP_ENV:"production"},P)).status,404);
 assert.equal((await handleBoPersonAccountRead(req(P,q,"GET",true,"https://bo.pinohouse.art"),env,P)).status,404);
 assert.equal((await handleBoPersonAccountRead(req(P,q,"GET",true,origin,{host:"ho.staging.pinohouse.art"}),env,P)).status,404);
 assert.equal((await handleBoPersonAccountRead(req(P,"?centerId="+B),env,P)).status,403);
 for(const bad of ["",q+"&centerId="+C,q+"&limit=51",q+"&actorId="+A,q+"&afterPersonId=bad",q+"&search=%0A"])assert.equal((await handleBoPersonAccountRead(req(P,bad),env,P)).status,400);
 assert.equal((await handleBoPersonAccountRead(req(P,q,"POST"),env,P)).status,405);
 assert.equal((await handleBoPersonAccountRead(req(P,q,"GET",true,origin,{"sec-fetch-site":"cross-site"}),env,P)).status,403);
 assert.equal((await handleBoPersonAccountRead(req(P,q,"GET",false),env,P)).status,401);
 assert.equal((await handleBoPersonAccountRead(req(P,q,"GET",true,origin,{cookie:"pino_staff_password_session=synthetic-test-session; pino_support_session=test"}),env,P)).status,403);
 assert.equal(requests.length,0);
});
test("Core denial is not replaced by mock or raw response",async()=>{
 const {env,requests}=stub({error:{private:"do-not-expose"}},403);
 const r=await handleBoPersonAccountRead(req(),env,P);
 assert.equal(r.status,403);assert.equal(requests.length,1);assert.ok(!(await r.text()).includes("do-not-expose"));
});
test("scope, exact detail Person, cursor ordering, credential readiness and mobile mismatch fail closed",async()=>{
 const request=personAccountReadRequest(P,new URL(url()));
 for(const bad of [list([row],B),list([row,row]),list([{...row,account:null}]),list([{...row,mobileDisplay:"+84000000001"}]),list([{...row,loginReadiness:{...row.loginReadiness,ready:true}}]),list([row],C,A)])assert.throws(()=>projectPersonAccountRead(bad,request));
 const path=P+"/"+A,{env,requests}=stub({data:{...row,scopeCenterId:C}});
 const r=await handleBoPersonAccountRead(req(path),env,path);
 assert.equal(r.status,200);assert.deepEqual(requests,[{method:"GET",path,resource:{centerId:C}}]);
 const mismatch=stub({data:{...row,personId:B,scopeCenterId:C}});
 assert.equal((await handleBoPersonAccountRead(req(path),mismatch.env,path)).status,502);
 assert.equal((await handleBoPersonAccountRead(req(path,"?centerId="+C+"&limit=1"),env,path)).status,400);
});
