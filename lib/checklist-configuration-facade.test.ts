import test from "node:test";
import assert from "node:assert/strict";
import {handleChecklistConfiguration,type ChecklistFacadeEnv} from "./checklist-configuration-facade";
import {readHoChecklistAdmission} from "./checklist-ho-admission";
import {checklistExpectedPrincipalHeader} from "./checklist-configuration-browser";
import {catalogView,catalogManage,assignmentView,assignmentManage} from "./checklist-configuration-session";
import type {BoAccessRequest,BoAccessResponse} from "./bo-core";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const actor=id(1),scope={centerId:id(2),runningClassId:id(3)},item={itemId:id(4),label:"Desk",mode:"CHECK",status:"PUBLISHED",version:1};
const ho="https://ho.staging.pinohouse.art",bo="https://bo.staging.pinohouse.art";
const hoPath="/api/ho/checklist",boBase="/api/bo/delivery/running-classes/"+scope.runningClassId+"/checklist",boPath=boBase+"?centerId="+scope.centerId;
const assignment={...scope,version:1,itemIds:[item.itemId]};
const ok=(data:unknown,status=200):BoAccessResponse=>({status,body:{data},requestId:"synthetic"});
function setup(options:{mode?:string;deny?:boolean;founder?:boolean;sessionActor?:string;capabilityActor?:string;wrongCenter?:boolean;readOnly?:boolean;conflict?:boolean;revokedAfter?:boolean;missingHo?:boolean;production?:boolean;badReceipt?:boolean}={}){
 const calls:{surface:string;req:BoAccessRequest}[]=[];let changed=false;
 function result(surface:"HO"|"BO",r:BoAccessRequest):BoAccessResponse{
  calls.push({surface,req:r});
  if(r.path.endsWith("/capabilities")){
   if(options.revokedAfter&&changed)return ok({privateDiagnostic:"revoked"},403);
   return ok({surface,actorId:options.capabilityActor??actor,environment:"staging",mode:options.mode??"CHECKLIST_V1",permissionKeys:surface==="HO"?(options.readOnly?[catalogView]:[catalogView,catalogManage]):(options.readOnly?[assignmentView]:[assignmentView,assignmentManage]),...(surface==="BO"?{scope:options.wrongCenter?{...scope,centerId:id(9)}:scope}:{})});
  }
  if(options.deny)return {status:403,body:{error:{message:"private diagnostic"}},requestId:"synthetic"};
  if(r.path==="ho/checklist/shifts")return r.method==="GET"?ok({schema:1,templates:[],catalog:[]}):ok({version:1,items:[],shiftTemplateId:id(2),checksum:r.idempotencyKey},201);
  if(r.method!=="GET"){
   changed=true;
   if(options.conflict)return {status:409,body:{error:{message:"private diagnostic"}},requestId:"synthetic"};
   return ok(options.badReceipt?{wrong:"receipt"}:surface==="HO"?item:assignment,r.method==="POST"?201:200);
  }
  return ok(surface==="HO"?[item]:{assignment,catalog:[item]});
 }
 const env:ChecklistFacadeEnv={APP_ENV:options.production?"production":"staging",CHECKLIST_M3_RUNTIME:"enabled",HO_PILOT_FOUNDER_USER_IDS:actor,
  PINO_BO_CORE:{async executeWithStaffPassword(r,token){
   if(token!=="qa-session")return ok({},401);
   if(r.path==="context")return ok({surface:"BO",entitled:true,userId:options.sessionActor??actor,email:"qa@pino.invalid",permissionKeys:["team.bo.access"]});
   if(r.path==="ho/admission")return ok({admitted:options.founder!==false},options.founder===false?403:200);
   return result("BO",r);
  }},
  ...(options.missingHo?{}:{PINO_HO_CHECKLIST_CORE:{async executeWithStaffPassword(r,token){assert.equal(token,"qa-session");return result("HO",r);}}})};
 return {env,calls};
}
function req(base:string,path:string,method="GET",body?:unknown,overrides:Record<string,string>={}){
 return new Request(base+path,{method,headers:{host:new URL(base).hostname,cookie:"pino_staff_password_session=qa-session",[checklistExpectedPrincipalHeader]:actor,...(method!=="GET"?{origin:base,"content-type":"application/json"}:{}),...overrides},...(body!==undefined?{body:JSON.stringify(body)}:{})});
}
test("PAP-2489 HO capability and canonical POST/PATCH use private HO RPC and preserve exact idempotency, no-store",async()=>{
 const {env,calls}=setup();
 const capability=await handleChecklistConfiguration(req(ho,hoPath+"/capabilities"),env);
 assert.equal(capability.status,200);
 assert.equal((await capability.json() as {data:{actorId:string}}).data.actorId,actor);
 const body={label:"Desk",mode:"CHECK",status:"PUBLISHED"};
 const response=await handleChecklistConfiguration(req(ho,hoPath,"POST",body,{"idempotency-key":"request-123"}),env);
 assert.equal(response.status,201);assert.equal(response.headers.get("cache-control"),"private, no-store");
 assert.deepEqual(await response.json(),{data:item});
 assert.equal((await handleChecklistConfiguration(req(ho,hoPath+"/"+item.itemId,"PATCH",{...body,expectedVersion:1}),env)).status,200);
 assert.ok(calls.every(x=>x.surface==="HO"));
 assert.deepEqual(calls.filter(x=>x.req.method!=="GET").map(x=>x.req),[
  {method:"POST",path:"ho/checklist",idempotencyKey:"request-123",body},
  {method:"PATCH",path:"ho/checklist/"+item.itemId,body:{...body,expectedVersion:1}}
 ]);
 assert.equal(calls.filter(x=>x.req.path.endsWith("/capabilities")).length,3);
});
test("PAP-2489 BO exact selected Center capability, read and ordered assignment CAS",async()=>{
 const {env,calls}=setup();
 assert.equal((await handleChecklistConfiguration(req(bo,boBase+"/capabilities?centerId="+scope.centerId),env)).status,200);
 assert.deepEqual(await (await handleChecklistConfiguration(req(bo,boPath),env)).json(),{data:{assignment,catalog:[item]}});
 const body={itemIds:[item.itemId],expectedVersion:0};
 assert.equal((await handleChecklistConfiguration(req(bo,boPath,"PATCH",body),env)).status,200);
 assert.deepEqual(calls.filter(x=>x.req.method==="PATCH"),[{surface:"BO",req:{method:"PATCH",path:"running-classes/"+scope.runningClassId+"/checklist",resource:{centerId:scope.centerId},body}}]);
 assert.ok(calls.every(x=>x.surface==="BO"&&x.req.resource?.centerId===scope.centerId));
});
test("PAP-2489 wrong host, origin, actor, Founder, session and scope never reach a write",async()=>{
 const body={label:"Desk",mode:"CHECK",status:"PUBLISHED"},key={"idempotency-key":"request-123"};
 for(const [opts,status] of [[{production:true},404],[{founder:false},403],[{sessionActor:id(9)},403],[{capabilityActor:id(9)},403],[{missingHo:true},503],[{readOnly:true},403],[{mode:"BRIDGE"},403],[{mode:"HOLD"},403]] as const){
  const {env,calls}=setup(opts);
  assert.equal((await handleChecklistConfiguration(req(ho,hoPath,"POST",body,key),env)).status,status);
  assert.ok(calls.every(x=>x.req.method==="GET"));
 }
 const {env,calls}=setup();
 for(const [request,status] of [
  [req(bo,hoPath,"POST",body,key),404],
  [req(ho,hoPath,"POST",body,{...key,origin:bo}),403],
  [req(ho,hoPath,"POST",body,{...key,[checklistExpectedPrincipalHeader]:id(9)}),403],
  [req(ho,hoPath,"GET",undefined,{cookie:""}),401],
  [req(bo,boPath+"&centerId="+id(9)),404],
  [req(bo,boPath,"PATCH",{itemIds:[item.itemId],expectedVersion:0,actorId:actor}),400],
  [req(ho,hoPath,"POST",{...body,label:"x".repeat(9000)},key),413],
  [req(ho,hoPath,"POST",body,{...key,"content-type":"text/plain"}),415],
  [req(ho,hoPath,"POST",body),400]
 ] as const)assert.equal((await handleChecklistConfiguration(request,env)).status,status);
 assert.ok(calls.every(x=>x.req.method==="GET"));
 const wrong=setup({wrongCenter:true});
 assert.equal((await handleChecklistConfiguration(req(bo,boPath,"PATCH",{itemIds:[item.itemId],expectedVersion:0}),wrong.env)).status,403);
 assert.ok(wrong.calls.every(x=>x.req.method==="GET"));
});
test("PAP-2489 denial, CAS conflict and malformed receipt fail closed without leaking private diagnostic",async()=>{
 const body={label:"Desk",mode:"CHECK",status:"PUBLISHED"},key={"idempotency-key":"request-123"};
 for(const [opts,status] of [[{deny:true},403],[{conflict:true},409],[{badReceipt:true},503]] as const){
  const {env,calls}=setup(opts);
  const r=await handleChecklistConfiguration(req(ho,hoPath,"POST",body,key),env);
  assert.equal(r.status,status);assert.ok(!(await r.text()).includes("private diagnostic"));
  assert.equal(calls.filter(x=>x.req.method==="POST").length,1);
 }
});

test("PAP-2489 absent, conflicting or invalid runtime activation rejects before any provider call",async()=>{
 for(const flags of [{CHECKLIST_M3_RUNTIME:undefined},{CHECKLIST_M3_RUNTIME:"true"},{CHECKLIST_M1_REVIEW:"enabled"},{CHECKLIST_M1_REVIEW:"typo"}]){
  const {env,calls}=setup();
  assert.equal((await handleChecklistConfiguration(req(ho,hoPath+"/capabilities"),{...env,...flags})).status,404);
  assert.equal(calls.length,0);
 }
});

test("PAP-2489 HO runtime page proof derives current actor, never caller assertion or fixture",async()=>{
 const incoming=new Headers(req(ho,hoPath+"/capabilities").headers);
 incoming.set(checklistExpectedPrincipalHeader,id(9));
 const {env,calls}=setup();
 const admitted=await readHoChecklistAdmission(incoming,env);
 assert.equal(admitted?.context.actorId,actor);
 assert.equal(admitted?.proof.surface,"HO");
 assert.equal(admitted?.proof.mode,"CHECKLIST_V1");
 assert.ok(calls.every(x=>x.surface==="HO"&&x.req.method==="GET"&&x.req.path==="ho/checklist/capabilities"));
 for(const opts of [{founder:false},{capabilityActor:id(9)},{missingHo:true},{production:true},{mode:"HOLD"}]){
  const denied=setup(opts);
  assert.equal(await readHoChecklistAdmission(incoming,denied.env),null);
  assert.ok(denied.calls.every(x=>x.req.method==="GET"));
 }
 for(const flags of [{CHECKLIST_M3_RUNTIME:undefined},{CHECKLIST_M1_REVIEW:"enabled"}]){
  const disabled=setup();
  assert.equal(await readHoChecklistAdmission(incoming,{...disabled.env,...flags}),null);
  assert.equal(disabled.calls.length,0);
 }
 const bridge=setup({mode:"BRIDGE"});
 assert.equal((await readHoChecklistAdmission(incoming,bridge.env))?.proof.mode,"BRIDGE");
 const foreign=new Headers(incoming);foreign.set("host","bo.staging.pinohouse.art");
 assert.equal(await readHoChecklistAdmission(foreign,env),null);
});

test("PAP-944 Pi3 manual import requires writable Founder HO session, exact host, origin and SHA256",async()=>{
 const path=hoPath+"/shifts",key={"idempotency-key":"a".repeat(64)};
 const {env,calls}=setup();
 const invoke=(request:Request,e=env)=>handleChecklistConfiguration(request,e).then(r=>r.status);
 assert.equal(await invoke(req(ho,path)),200);
 assert.equal(await invoke(req(ho,path,"POST",{},key)),201);
 assert.equal(await invoke(req(ho,path,"POST",{})),400);
 assert.equal(await invoke(req(ho,path,"POST",{},{...key,origin:bo})),403);
 assert.equal(await invoke(req(ho,path,"POST",{},key),setup({readOnly:true}).env),403);
 assert.equal(await invoke(req(bo,path)),404);
 assert.equal(calls.filter(c=>c.req.path==="ho/checklist/shifts"&&c.req.method==="POST").length,1);
});
