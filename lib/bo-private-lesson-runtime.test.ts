import test from "node:test";
import assert from "node:assert/strict";
import {handleBoPrivateLessonMapping,type BoPrivateLessonEnv} from "./bo-private-lesson-runtime";
import type {TeamCredential} from "./team-auth";
const center="11111111-1111-7111-8111-111111111111",mission="22222222-2222-7222-8222-222222222222",assignment="33333333-3333-7333-8333-333333333333";
const host="bo.staging.pinohouse.art",path="/api/bo/learning/missions/"+mission+"/lesson-source";
const req=(suffix="?centerId="+center)=>new Request("https://"+host+path+suffix,{headers:{host}});
test("PAP-2524 guarded native BO mapping; default off, wrong actor scope and malformed query do not dispatch",async()=>{
 let authCalls=0,coreCalls=0;
 const credential=async():Promise<TeamCredential>=>{authCalls++;return {kind:"password",token:"synthetic"};};
 const core=async()=>{coreCalls++;return {status:200,body:{data:{version:1}},requestId:"test"};};
 const env={APP_ENV:"staging",LESSON_M2_RUNTIME:"qa-private",LESSON_M1_REVIEW:"native-readonly",LESSON_M1_REVIEW_MISSION_ID:mission,LESSON_M1_REVIEW_CENTER_ID:center,LESSON_M1_REVIEW_ASSIGNMENT_ID:assignment,PINO_BO_CORE:{executeWithStaffPassword:core}} as unknown as BoPrivateLessonEnv;
 for(const invalid of [{...env,LESSON_M2_RUNTIME:"off"},{...env,APP_ENV:"production"},{...env,LESSON_M1_REVIEW_MISSION_ID:assignment}])assert.equal((await handleBoPrivateLessonMapping(req(),invalid,credential)).status,404);
 assert.equal((await handleBoPrivateLessonMapping(req("?centerId="+assignment),env,credential)).status,404);
 assert.equal((await handleBoPrivateLessonMapping(req("?centerId="+center+"&centerId="+center),env,credential)).status,404);
 assert.equal(authCalls,0);assert.equal(coreCalls,0);
 assert.equal((await handleBoPrivateLessonMapping(req(),env,credential)).status,200);
 assert.equal(authCalls,1);assert.equal(coreCalls,1);

 const qa="01a2724a-8c36-7c8f-ad95-d9e3521fff6d";
 const pilotEnv={...env,LESSON_M1_REVIEW_CENTER_ID:qa};
 for(const pilot of ["01a29290-ac79-7b5c-8515-b03336b59b57","01a29290-aa48-7f99-8880-5fec047644df"]){
  const request=(c:string)=>new Request("https://"+host+path.replace(mission,pilot)+"?centerId="+c,{headers:{host}});
  assert.equal((await handleBoPrivateLessonMapping(request(center),env,credential)).status,404);
  assert.equal((await handleBoPrivateLessonMapping(request(qa),{...pilotEnv,APP_ENV:"production"},credential)).status,404);
  assert.equal((await handleBoPrivateLessonMapping(request(qa),pilotEnv,credential)).status,200);
 }
 assert.equal(coreCalls,3);
});
