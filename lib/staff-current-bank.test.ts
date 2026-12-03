import test from "node:test";
import assert from "node:assert/strict";
import { decodeStaffBankProfile,decodeStaffBankReceipt,parseStaffBankCorrection,normalizeStaffBankValue } from "./staff-current-bank-contract";
import { handleStaffCurrentBank,type StaffCurrentBankEnv } from "./bo-staff-current-bank-handler";
import { readNativeStaffBank,saveNativeStaffBank } from "./staff-current-bank-native";
import { surfaceSession } from "./workspace-adapters/session";
import { BO_STAGING_HOSTNAME,BO_HOSTNAME,HO_STAGING_HOSTNAME,TOS_STAGING_HOSTNAME,decideHostBoundary } from "./host-boundary";
import type { BoAccessRequest } from "./bo-core";
const id=(n:number)=>"019d1000-0001-7000-8000-"+String(n).padStart(12,"0");
const selection={staffMemberId:id(1),selectedCenterId:id(2)}, actorId=id(3),sourceRegistrationId=id(4);
const origin="https://"+BO_STAGING_HOSTNAME,root="workforce/staff-records/"+selection.staffMemberId;
const endpoint=(action:"profile"|"correction")=>origin+"/api/bo/"+root+"/current-bank-"+action+"?centerId="+selection.selectedCenterId;
const profile={bankName:"Vietcombank",bankAccountNumber:"0000000008",bankAccountHolder:"SYNTHETIC HOLDER",bankBranch:null};
const before=decodeStaffBankProfile({...selection,sourceRegistrationId,sourceRegistrationVersion:2,status:"AVAILABLE",profileVersion:0,profile},selection);
if(before.status!=="AVAILABLE")throw Error("Fixture unavailable");
const input=parseStaffBankCorrection({field:"bankBranch",value:" Synthetic branch ",sourceRegistrationId,expectedSourceRegistrationVersion:2,expectedProfileVersion:0});
const receipt={...selection,sourceRegistrationId,sourceRegistrationVersion:2,profileVersion:1,field:"bankBranch",changed:true};
const after={...before,profileVersion:1,profile:{...profile,bankBranch:"Synthetic branch"}};
test("PAP-2537 exact typed bank snapshot and receipt refuse extra fields, invalid provenance, malformed values",()=>{
  assert.equal(normalizeStaffBankValue("bankAccountNumber","0000 000008"),"0000000008");
  assert.equal(normalizeStaffBankValue("bankBranch",null),null);
  assert.throws(()=>normalizeStaffBankValue("bankName","not in bank catalog"));
  for(const v of [{...before,password:"synthetic"},{...before,profile:{...profile,objectKey:"synthetic"}},{...before,sourceRegistrationVersion:0},{...before,selectedCenterId:id(9)}])assert.throws(()=>decodeStaffBankProfile(v,selection));
  assert.deepEqual(decodeStaffBankProfile({...selection,sourceRegistrationId:null,sourceRegistrationVersion:null,status:"AMBIGUOUS",profileVersion:null,profile:null},selection).status,"AMBIGUOUS");
  assert.deepEqual(decodeStaffBankReceipt(receipt,selection,input),receipt);
  for(const v of [{...receipt,profileVersion:2},{...receipt,sourceRegistrationId:id(9)},{...receipt,value:"synthetic"}])assert.throws(()=>decodeStaffBankReceipt(v,selection,input));
});
test("PAP-2537 exact BO Staging methods and malformed descendants only",()=>{
  for(const [action,method] of [["profile","GET"],["correction","POST"]] as const){
    const p="/api/bo/"+root+"/current-bank-"+action;
    assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,p,method),{action:"next"});
    for(const host of [BO_HOSTNAME,HO_STAGING_HOSTNAME,TOS_STAGING_HOSTNAME,"localhost"])assert.deepEqual(decideHostBoundary(host,p,method),{action:"not_found"});
    assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,p+"/extra",method),{action:"not_found"});
    assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,p,method==="GET"?"POST":"GET"),{action:"not_found"});
  }
});
function request(action:"profile"|"correction",headers:Record<string,string>={},target=endpoint(action),payload:unknown=input){
  return new Request(target,{method:action==="profile"?"GET":"POST",headers:{origin,"content-type":"application/json","x-pino-expected-actor":actorId,cookie:"pino_staff_password_session=synthetic-bank",...headers},...(action==="correction"?{body:JSON.stringify(payload)}:{})});
}
function fixture(data:unknown,status=200,actor=actorId,appEnv="staging"){
  const calls:BoAccessRequest[]=[];
  const env:StaffCurrentBankEnv={APP_ENV:appEnv,PINO_BO_CORE:{async executeWithStaffPassword(r,token){assert.equal(token,"synthetic-bank");calls.push(r);return r.path==="context"?{status:200,body:{data:{userId:actor,surface:"BO",entitled:true}},requestId:"ctx"}:{status,body:status===200?{data}:{error:{message:"private upstream detail"}},requestId:"bank"};}}};
  return {env,calls};
}
test("PAP-2537 BFF same credential, no-store, exact Center read and one CAS without raw receipt",async()=>{
  for(const [action,raw] of [["profile",before],["correction",receipt]] as const){
    const f=fixture(raw),r=await handleStaffCurrentBank(request(action),f.env);
    assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"private, no-store");assert.deepEqual(await r.json(),{data:raw});
    assert.deepEqual(f.calls,[{method:"GET",path:"context"},{method:action==="profile"?"GET":"POST",path:root+"/current-bank-"+action,resource:{centerId:selection.selectedCenterId},...(action==="correction"?{body:input}:{})}]);
  }
});
test("PAP-2537 BFF deny origin, actor drift, support, foreign host, unexpected fields and sanitize stale responses",async()=>{
  for(const r of [request("correction",{origin:"https://other.invalid"}),request("correction",{"sec-fetch-site":"cross-site"}),request("profile",{cookie:"pino_support_session=synthetic"}),
    request("profile",{"x-pino-expected-actor":"bad"}),request("correction",{"idempotency-key":"extra"}),request("profile",{},endpoint("profile")+"&centerId="+id(8)),
    request("correction",{},endpoint("correction"),{...input,password:"synthetic"}),request("profile",{},endpoint("profile").replace(BO_STAGING_HOSTNAME,BO_HOSTNAME))]){
    const f=fixture(before);assert.ok([400,403,404,405].includes((await handleStaffCurrentBank(r,f.env)).status));assert.equal(f.calls.length,0);
  }
  const actor=fixture(receipt,200,id(8));assert.equal((await handleStaffCurrentBank(request("correction"),actor.env)).status,403);assert.equal(actor.calls.length,1);
  const prod=fixture(before,200,actorId,"production");assert.equal((await handleStaffCurrentBank(request("profile"),prod.env)).status,404);
  const stale=fixture(null,409);const r=await handleStaffCurrentBank(request("correction"),stale.env);assert.equal(r.status,409);assert.doesNotMatch(await r.text(),/private upstream detail/);assert.equal(stale.calls.length,2);
  const wrong=fixture({...receipt,sourceRegistrationId:id(8)});assert.equal((await handleStaffCurrentBank(request("correction"),wrong.env)).status,502);
});
test("PAP-2537 native single-write and full-field readback fences",async()=>{
  for(const mode of ["ok","wrongActor","missingUpdate","lateRevoked","wrongReceipt","drift","stale","transport","selectionChanged"] as const){
    let posts=0,reads=0;
    const fetcher=(async(url:RequestInfo|URL,init?:RequestInit)=>{
      const parsed=new URL(String(url));assert.equal(init?.cache,"no-store");assert.equal(init?.credentials,"same-origin");
      if(parsed.pathname==="/api/bo/context")return Response.json({data:{surface:"BO",entitled:true,userId:mode==="wrongActor"?id(9):actorId,permissionKeys:mode==="missingUpdate"||(mode==="lateRevoked"&&posts>0)?["team.bo.access","staff.record.view"]:["team.bo.access","staff.record.view","staff.record.update"]}});
      if(parsed.pathname==="/api/bo/centers")return Response.json({data:[{id:selection.selectedCenterId}]});
      assert.equal(new Headers(init?.headers).get("x-pino-expected-actor"),actorId);
      if(parsed.pathname.endsWith("/current-bank-correction")){
        posts++;assert.deepEqual(JSON.parse(String(init?.body)),input);
        if(mode==="stale")return Response.json({error:{code:"CONFLICT"}},{status:409});
        if(mode==="transport")throw Error("synthetic network error");
        return Response.json({data:mode==="wrongReceipt"?{...receipt,sourceRegistrationId:id(9)}:receipt});
      }
      reads++;return Response.json({data:posts===0?before:mode==="drift"?{...after,profile:{...after.profile,bankAccountHolder:"OTHER SYNTHETIC"}}:after});
    }) as typeof fetch;
    const session=surfaceSession("BO",origin,fetcher,{id:selection.selectedCenterId,source:"centers"});
    try{
      const ctx={session,actorId,signal:new AbortController().signal,isCurrentSelection:()=>!(mode==="selectionChanged"&&posts>0)};
      if(mode==="ok"){assert.deepEqual(await readNativeStaffBank({...ctx,selection}),before);assert.deepEqual(await saveNativeStaffBank({...ctx,snapshot:before,field:"bankBranch",rawValue:" Synthetic branch "}),after);}
      else await assert.rejects(saveNativeStaffBank({...ctx,snapshot:before,field:"bankBranch",rawValue:" Synthetic branch "}));
      assert.equal(posts,["wrongActor","missingUpdate"].includes(mode)?0:1);
      assert.equal(reads,mode==="ok"?2:mode==="drift"?1:0);
    }finally{session.dispose();}
  }
});
