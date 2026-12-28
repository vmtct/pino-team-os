import test from "node:test";
import assert from "node:assert/strict";
import {decideHostBoundary,HO_STAGING_HOSTNAME as host} from "./host-boundary";
import {handleLessonDraft,type HoMissionWriteEnv} from "./ho-mission-write-facade";
const path="/api/ho/learning/missions/lesson-drafts";
test("draft only accepts exact Staging HO POST",()=>{
 assert.equal(decideHostBoundary(host,path,"POST").action,"next");
 for(const method of ["GET","PUT","DELETE"])assert.notEqual(decideHostBoundary(host,path,method).action,"next");
 assert.notEqual(decideHostBoundary("ho.pinohouse.art",path,"POST").action,"next");
});
test("draft rejects invalid origin, missing key and production",async()=>{
 const env={APP_ENV:"staging"} as HoMissionWriteEnv;
 const req=(origin:string)=>new Request("https://"+host+path,{method:"POST",headers:{host,origin,"content-type":"application/json"},body:"{}"});
 assert.equal((await handleLessonDraft(req("https://example.org"),env)).status,400);
 assert.equal((await handleLessonDraft(req("https://"+host),env)).status,400);
 assert.equal((await handleLessonDraft(req("https://"+host),{...env,APP_ENV:"production"} as HoMissionWriteEnv)).status,404);
});