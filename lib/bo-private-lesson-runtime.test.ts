import {describe,it,expect,vi} from "vitest";
import {handleBoPrivateLessonMapping,type BoPrivateLessonEnv} from "./bo-private-lesson-runtime";
import type {TeamCredential} from "./team-auth";
const center="11111111-1111-7111-8111-111111111111",mission="22222222-2222-7222-8222-222222222222",assignment="33333333-3333-7333-8333-333333333333";
const host="bo.staging.pinohouse.art",path="/api/bo/learning/missions/"+mission+"/lesson-source";
const req=(suffix="?centerId="+center)=>new Request("https://"+host+path+suffix,{headers:{host}});
describe("PAP-2524 guarded native BO mapping",()=>{
 it("default off, production, wrong Center and malformed query never resolve credential or dispatch",async()=>{
  const credential=vi.fn(async():Promise<TeamCredential>=>({kind:"password",token:"synthetic"}));
  const core=vi.fn(async()=>({status:200,body:{data:{version:1}},requestId:"test"}));
  const env={APP_ENV:"staging",LESSON_M2_RUNTIME:"qa-private",LESSON_M1_REVIEW:"native-readonly",LESSON_M1_REVIEW_MISSION_ID:mission,LESSON_M1_REVIEW_CENTER_ID:center,LESSON_M1_REVIEW_ASSIGNMENT_ID:assignment,PINO_BO_CORE:{executeWithStaffPassword:core}} as unknown as BoPrivateLessonEnv;
  for(const invalid of [{...env,LESSON_M2_RUNTIME:"off"},{...env,APP_ENV:"production"},{...env,LESSON_M1_REVIEW_MISSION_ID:assignment}])expect((await handleBoPrivateLessonMapping(req(),invalid,credential)).status).toBe(404);
  expect((await handleBoPrivateLessonMapping(req("?centerId="+assignment),env,credential)).status).toBe(404);
  expect((await handleBoPrivateLessonMapping(req("?centerId="+center+"&centerId="+center),env,credential)).status).toBe(404);
  expect(credential).not.toHaveBeenCalled();expect(core).not.toHaveBeenCalled();
  expect((await handleBoPrivateLessonMapping(req(),env,credential)).status).toBe(200);
  expect(core).toHaveBeenCalledTimes(1);
 });
});
