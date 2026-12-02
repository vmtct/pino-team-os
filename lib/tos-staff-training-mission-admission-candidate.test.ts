import test from "node:test";
import assert from "node:assert/strict";
import {authorizeStaffTrainingCandidate} from "./tos-staff-training-admission-candidate.server";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const actor=id(1),staff=id(2),center=id(3),coreVersion=id(4),origin="https://tos.staging.pinohouse.art";
const url=new URL(origin+"/tos/training/progress?centerId="+center);
const headers=new Headers({host:"tos.staging.pinohouse.art",cookie:"pino_staff_password_session=synthetic"});
function fixture(){
 const calls:unknown[]=[];let count=0,drift=false,deny=false;
 const env={APP_ENV:"staging",TOS_TRAINING_RUNTIME_ADMISSION:"enabled",TOS_TRAINING_RUNTIME_CORE_VERSION_ID:coreVersion,TOS_TRAINING_RUNTIME_ACTOR_ID:actor,TOS_TRAINING_RUNTIME_STAFF_ID:staff,TOS_TRAINING_RUNTIME_CENTER_ID:center,
 PINO_STAFF_PASSWORD_CORE:{status:async(token:string)=>{assert.equal(token,"synthetic");return {userId:actor,staffMemberId:staff,passwordChangeRequired:false,email:"qa@example.invalid"};}},
 PINO_WORKFORCE_CORE:{executeWithStaffPassword:async(request:unknown,token:string,transport:unknown)=>{calls.push({request,token,transport});return {status:200,requestId:"qa",body:{data:{userId:actor,staffMemberId:staff,founderMode:false,centers:++count===2&&drift?[]:[{id:center}]}}};}},
 PINO_TOS_LEARNING_CORE:{executeWithStaffPassword:async(request:unknown,token:string)=>{calls.push({request,token});return {status:deny?409:200,requestId:"qa",body:{data:{items:[],nextCursor:null}}};}}};
 return {env,calls,drift:()=>{drift=true;},deny:()=>{deny=true;}};
}
test("server-only configured exact route, direct Staff, version-pinned context and canonical catalog",async()=>{
 const f=fixture();assert.deepEqual(await authorizeStaffTrainingCandidate(url,headers,f.env),{actorId:actor,staffMemberId:staff,centerId:center});
 assert.deepEqual(f.calls,[{request:{method:"GET",path:"/context"},token:"synthetic",transport:{expectedCoreVersionId:coreVersion}},{request:{method:"GET",path:"learning/staff-mission-catalog",body:{centerId:center,limit:1}},token:"synthetic"},{request:{method:"GET",path:"/context"},token:"synthetic",transport:{expectedCoreVersionId:coreVersion}}]);
 const g=fixture();assert.ok(await authorizeStaffTrainingCandidate(new URL(url.href.replace("/progress","/certificates")),headers,g.env));
});
test("deny unconfigured, Production, query opt-in, foreign Center, support before any Core call",async()=>{
 const f=fixture();
 for(const env of [{...f.env,APP_ENV:"production"},{...f.env,TOS_TRAINING_RUNTIME_ADMISSION:undefined},{...f.env,TOS_TRAINING_RUNTIME_CORE_VERSION_ID:"bad"}])assert.equal(await authorizeStaffTrainingCandidate(url,headers,env),null);
 for(const u of [new URL(url.href+"&preview=1"),new URL(url.href+"&centerId="+center),new URL(url.href.replace(center,id(9))),new URL(url.href.replace("/training/progress","/shift/today")),new URL(url.href.replace("tos.staging","bo.staging"))])assert.equal(await authorizeStaffTrainingCandidate(u,headers,f.env),null);
 assert.equal(await authorizeStaffTrainingCandidate(url,new Headers({host:"tos.staging.pinohouse.art",cookie:"pino_staff_password_session=synthetic; pino_support_session=qa"}),f.env),null);
 assert.equal(f.calls.length,0);
});
test("Core catalog admission denial and affiliation drift fail closed",async()=>{
 const f=fixture();f.deny();assert.equal(await authorizeStaffTrainingCandidate(url,headers,f.env),null);assert.equal(f.calls.length,2);
 const g=fixture();g.drift();assert.equal(await authorizeStaffTrainingCandidate(url,headers,g.env),null);assert.equal(g.calls.length,3);
});
