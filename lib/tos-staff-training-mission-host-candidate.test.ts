import test from "node:test";
import assert from "node:assert/strict";
import {handleTosStaffTrainingCandidate} from "./tos-staff-training-host-candidate";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const actor=id(1),staff=id(2),center=id(3),mission=id(4),assignment=id(5),key="staff-training-v1:"+id(6);
const origin="https://tos.staging.pinohouse.art",root=origin+"/api/tos-learning/learning/",catalog=root+"staff-mission-catalog",base=root+"staff-mission-assignments";
function fixture(){const calls:unknown[]=[];let checks=0,driftAt=Infinity;
 const env={APP_ENV:"staging",TOS_TRAINING_RUNTIME_ADMISSION:"enabled",TOS_TRAINING_RUNTIME_ACTOR_ID:actor,TOS_TRAINING_RUNTIME_STAFF_ID:staff,TOS_TRAINING_RUNTIME_CENTER_ID:center,PINO_STAFF_PASSWORD_CORE:{async status(token:string){assert.equal(token,"qa");return {userId:++checks>=driftAt?id(9):actor,staffMemberId:staff,email:"qa@example.invalid",passwordChangeRequired:false};}},PINO_TOS_LEARNING_CORE:{async executeWithStaffPassword(request:unknown,token:string){calls.push({request,token});return {status:200,requestId:"qa",body:{data:{}}};}}};
 return {env,calls,drift:(n:number)=>{driftAt=n;}};
}
function req(url:string,method="GET",body?:unknown,headers:Record<string,string>={}){
 return new Request(url,{method,headers:{host:new URL(url).host,cookie:"pino_staff_password_session=qa","x-pino-expected-actor":actor,"x-pino-expected-staff":staff,...(body===undefined?{}:{origin,"content-type":"application/json","idempotency-key":key}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
}
test("exact staging direct Staff reads and commands preserve canonical body and idempotency",async()=>{
 const h=fixture(),q="?centerId="+center;
 const r=await handleTosStaffTrainingCandidate(req(catalog+q+"&limit=50&afterId="+mission),h.env);assert.equal(r.status,200);assert.match(r.headers.get("cache-control")!,/private, no-store/);
 assert.equal((await handleTosStaffTrainingCandidate(req(base+"/"+assignment+q),h.env)).status,200);
 assert.equal((await handleTosStaffTrainingCandidate(req(base,"POST",{centerId:center,missionId:mission}),h.env)).status,200);
 assert.equal((await handleTosStaffTrainingCandidate(req(base+"/"+assignment+"/cancel","POST",{centerId:center,expectedVersion:1}),h.env)).status,200);
 assert.deepEqual(h.calls,[{request:{method:"GET",path:"learning/staff-mission-catalog",body:{centerId:center,limit:50,afterId:mission}},token:"qa"},{request:{method:"GET",path:"learning/staff-mission-assignments/"+assignment,body:{centerId:center}},token:"qa"},{request:{method:"POST",path:"learning/staff-mission-assignments",body:{centerId:center,missionId:mission},idempotencyKey:key},token:"qa"},{request:{method:"POST",path:"learning/staff-mission-assignments/"+assignment+"/cancel",body:{centerId:center,expectedVersion:1},idempotencyKey:key},token:"qa"}]);
});
test("deny wrong principal, support, host, scope, method and overposting before dispatch",async()=>{
 const h=fixture(),q="?centerId="+center;
 for(const [r,status] of [[req(catalog+q,"GET",undefined,{"x-pino-expected-staff":id(9)}),403],[req(catalog+q,"GET",undefined,{cookie:"pino_support_session=x"}),403],[req(catalog+q,"GET",undefined,{cookie:""}),401],[req(catalog.replace("tos.staging","bo.staging")+q),404],[req(catalog+q+"&centerId="+center),400],[req(catalog+q+"&staffMemberId="+staff),400],[req(catalog+q+"&limit=101"),400],[req(base+"/"+assignment+"/complete","POST",{centerId:center,expectedVersion:1}),404],[req(base,"POST",{centerId:center,missionId:mission,personId:id(8)}),400],[req(base,"POST",{centerId:center,missionId:mission},{origin:"https://other.invalid"}),403],[req(base,"POST",{centerId:center,missionId:mission},{"idempotency-key":"bad"}),400],[req(base+"/"+assignment+"/cancel","POST",{centerId:center,expectedVersion:2}),400]] as const)assert.equal((await handleTosStaffTrainingCandidate(r,h.env)).status,status);
 assert.equal((await handleTosStaffTrainingCandidate(req(catalog+q),{...h.env,APP_ENV:"production"})).status,404);assert.equal(h.calls.length,0);
});
test("session drift before and after Core call is fail closed",async()=>{
 for(const n of [2,3]){const h=fixture();h.drift(n);const r=await handleTosStaffTrainingCandidate(req(catalog+"?centerId="+center),h.env);assert.equal(r.status,403);assert.equal(h.calls.length,n===2?0:1);assert.equal((await r.json()).data,undefined);}
});

test("pilot configuration is checked on every request, independent of browser headers",async()=>{
 const h=fixture(),q="?centerId="+center;
 for(const e of [{...h.env,TOS_TRAINING_RUNTIME_ADMISSION:undefined},{...h.env,TOS_TRAINING_RUNTIME_CENTER_ID:"bad"}])assert.equal((await handleTosStaffTrainingCandidate(req(catalog+q),e)).status,404);
 assert.equal((await handleTosStaffTrainingCandidate(req(catalog+q),{...h.env,TOS_TRAINING_RUNTIME_ACTOR_ID:id(9)})).status,403);
 assert.equal((await handleTosStaffTrainingCandidate(req(catalog+"?centerId="+id(9)),h.env)).status,403);
 assert.equal((await handleTosStaffTrainingCandidate(req(base,"POST",{centerId:id(9),missionId:mission}),h.env)).status,403);
 assert.equal(h.calls.length,0);
});
