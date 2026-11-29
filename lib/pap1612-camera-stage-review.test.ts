import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {CAMERA_STAGE_HOST,CAMERA_STAGE_PATH,configuredCameraReview,configuredTosShiftCameraReview,parseCameraStageReview} from "./pap1612-camera-stage-route";
const center="01912345-6789-7abc-8def-0123456789ab";
const env={APP_ENV:"staging",BO_CAMERA_M1_REVIEW:"enabled",TOS_CAMERA_M1_REVIEW:"enabled"};
for(const surface of ["BO","TOS"] as const){
 const base="https://"+CAMERA_STAGE_HOST[surface]+CAMERA_STAGE_PATH[surface];
 const query="?cameraReview=1&centerId="+center;
 test("PAP-1612 "+surface+" canonical exact explicit staging review",()=>{
  assert.deepEqual(parseCameraStageReview(surface,new URL(base+query),env),{surface,centerId:center});
  for(const disabled of [{},{...env,APP_ENV:"production"},{...env,BO_CAMERA_M1_REVIEW:undefined,TOS_CAMERA_M1_REVIEW:undefined}])assert.equal(parseCameraStageReview(surface,new URL(base+query),disabled),null);
 });
 test("PAP-1612 "+surface+" denies malformed or foreign review",()=>{
  for(const u of [base,base+"?cameraReview=1",base+query+"&centerId="+center,base+query+"&cameraReview=1",base+query+"&actorId=x",base+query+"#x",base+"?cameraReview=0&centerId="+center,base+"?cameraReview=1&centerId=mock",base.replace("https:","http:")+query,base.replace(".staging","")+query,"https://"+CAMERA_STAGE_HOST[surface]+"/tos-v4"+query])assert.equal(parseCameraStageReview(surface,new URL(u),env),null,u);
 });
}
test("PAP-1612 server proof uses only existing authenticated scoped reads",()=>{
 const s=readFileSync("lib/pap1612-camera-stage-admission.server.ts","utf8");
 for(const evidence of ["authorizeBoShell","staff.timekeeping.view","workforce/timekeeping/centers","authorizeTosV4Staging","/timekeeping/current","current.userId!==actor.userId","current.staffMemberId!==actor.staffMemberId","centerIncluded","credential.kind!==\"password\""])assert.ok(s.includes(evidence),evidence);
 assert.doesNotMatch(s,/method:\s*["'](?:POST|PUT|PATCH|DELETE)["']|executeWithSupportSession/);
});

test("PAP-1612 clean URLs select only explicitly configured staging review scope",()=>{
 const actorId="01912345-6789-7abc-8def-0123456789ac";
 const config={APP_ENV:"staging",BO_CAMERA_M1_REVIEW:"enabled",TOS_CAMERA_M1_REVIEW:"enabled",CAMERA_M1_REVIEW_CENTER_ID:center,BO_CAMERA_M1_REVIEW_ACTOR_ID:actorId};
 const bo=new URL("https://"+CAMERA_STAGE_HOST.BO+CAMERA_STAGE_PATH.BO);
 const tos=new URL("https://"+CAMERA_STAGE_HOST.TOS+CAMERA_STAGE_PATH.TOS);
 assert.deepEqual(configuredCameraReview("BO",bo,config)?.actorId,actorId);
 assert.equal(configuredCameraReview("TOS",tos,config),null);
 assert.equal(configuredCameraReview("TOS",tos,{...config,TOS_CAMERA_M1_REVIEW_ACTOR_ID:actorId})?.reviewUrl.searchParams.get("centerId"),center);
 assert.equal(configuredCameraReview("BO",bo,{...config,APP_ENV:"production"}),null);
 assert.equal(configuredCameraReview("BO",new URL("?centerId="+actorId,bo),config),null);
 assert.equal(configuredCameraReview("BO",new URL("?centerId="+center,bo),config)?.reviewUrl.searchParams.get("centerId"),center);
 assert.equal(configuredCameraReview("BO",new URL("/bo/payroll-daily",bo),config),null);
});

test("PAP-1612 canonical shift paths select only configured actor and effective Center",()=>{
 const actor="01912345-6789-7abc-8def-0123456789ac";
 const config={...env,CAMERA_M1_REVIEW_CENTER_ID:center,TOS_CAMERA_M1_REVIEW_ACTOR_ID:actor};
 const base="https://"+CAMERA_STAGE_HOST.TOS;
 for(const tab of ["today","schedule","history","income"]){
  const path=base+"/tos/shift/"+tab;
  for(const suffix of ["","?centerId="+center]){
   const url=new URL(path+suffix);
   assert.equal(configuredTosShiftCameraReview(url,config,actor,center)?.reviewUrl.searchParams.get("centerId"),center);
   assert.equal(configuredTosShiftCameraReview(url,config,"other",center),null);
   assert.equal(configuredTosShiftCameraReview(url,config,actor,"other"),null);
   assert.equal(configuredTosShiftCameraReview(url,{...config,APP_ENV:"production"},actor,center),null);
  }
  for(const suffix of ["?cameraReview=1","?centerId=other","?centerId="+center+"&centerId="+center,"#x"])assert.equal(configuredTosShiftCameraReview(new URL(path+suffix),config,actor,center),null);
 }
 for(const path of ["/tos","/tos/shift","/tos/shift/unknown","/tos/reception/overview","/tos-v4","/"])assert.equal(configuredTosShiftCameraReview(new URL(base+path),config,actor,center),null);
});
