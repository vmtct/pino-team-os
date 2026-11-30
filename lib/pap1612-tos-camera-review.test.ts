import assert from "node:assert/strict";
import test from "node:test";
import {cameraReviewTransition,isTosCameraLocalReview,isTosChecklistLocalReview,isTosCombinedLocalReview} from "./pap1612-tos-camera-review";
test("PAP-1612 TOS camera review exact local opaque route only",()=>{
 assert.equal(isTosCameraLocalReview("http://desktop-isrdren:8800","null","/tos","",""),true);
 for(const [origin,opaque,path,search,hash] of [["https://tos.staging.pinohouse.art","null","/tos","",""],["http://desktop-isrdren:8800","http://desktop-isrdren:8800","/tos","",""],["http://desktop-isrdren:8800","null","/tos-v4","",""],["http://desktop-isrdren:8800","null","/tos","?review=1",""],["http://desktop-isrdren:8800","null","/tos","","#other"]])assert.equal(isTosCameraLocalReview(origin,opaque,path,search,hash),false);
});
test("PAP-1612 simulated capture required before local confirmation, terminal confirmation cannot repeat",()=>{
 assert.equal(cameraReviewTransition("framing","confirm"),"framing");
 assert.equal(cameraReviewTransition("framing","capture"),"preview");
 assert.equal(cameraReviewTransition("preview","retake"),"framing");
 assert.equal(cameraReviewTransition("preview","confirm"),"confirmed");
 for(const action of ["capture","retake","confirm"] as const)assert.equal(cameraReviewTransition("confirmed",action),"confirmed");
});
test("PAP-2451 combined local review preserves exactly six canonical paths with separate camera and checklist guards",()=>{
 const origin="http://desktop-isrdren:8800",paths=["/tos","/tos/shift/today","/tos/shift/schedule","/tos/shift/history","/tos/shift/income","/tos/classroom"];
 for(const path of paths){
  assert.equal(isTosCombinedLocalReview(origin,"null",path,"",""),true);
  assert.equal(isTosCameraLocalReview(origin,"null",path,"",""),path!=="/tos/classroom");
  assert.equal(isTosChecklistLocalReview(origin,"null",path,"",""),path==="/tos"||path==="/tos/classroom");
  for(const guard of [isTosCombinedLocalReview,isTosCameraLocalReview,isTosChecklistLocalReview]){
   assert.equal(guard("https://tos.staging.pinohouse.art","null",path,"",""),false);
   assert.equal(guard(origin,origin,path,"",""),false);
   assert.equal(guard(origin,"null",path,"?review=1",""),false);
   assert.equal(guard(origin,"null",path,"","#fragment"),false);
  }
 }
 for(const path of ["/tos/shift","/tos/classroom/11111111-1111-7111-8111-111111111111/2026-11-29/opening","/tos/classroom/","/tos/reception/overview","/tos/training/progress","/tos-v4","/tos/%63lassroom"]){
  for(const guard of [isTosCombinedLocalReview,isTosCameraLocalReview,isTosChecklistLocalReview])assert.equal(guard(origin,"null",path,"",""),false);
 }
});
