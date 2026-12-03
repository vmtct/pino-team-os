import test from "node:test";
import assert from "node:assert/strict";
import {staffTrainingLaunchHref,safeStaffTrainingReturnTo} from "./tos-staff-training-launch-candidate";
import type {WorkforceContext} from "./workforce-api";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const p={actorId:id(1),staffMemberId:id(2),centerId:id(3)};
const c={userId:p.actorId,staffMemberId:p.staffMemberId,founderMode:false,email:"qa@example.invalid",centers:[{id:p.centerId,key:"QA",displayName:"QA",timeZone:"Asia/Ho_Chi_Minh"}],termWeeks:[]} satisfies WorkforceContext;
test("launcher preserves existing behavior when proof is absent or scope changes",()=>{
 assert.equal(staffTrainingLaunchHref(p,c,p.centerId),"/tos/training/progress?centerId="+p.centerId);
 for(const ctx of [null,{...c,founderMode:true},{...c,founderMode:undefined},{...c,userId:id(4)},{...c,staffMemberId:id(4)},{...c,centers:[]},{...c,centers:[...c.centers,...c.centers]}])assert.equal(staffTrainingLaunchHref(p,ctx,p.centerId),null);
 assert.equal(staffTrainingLaunchHref(null,c,p.centerId),null);
 assert.equal(staffTrainingLaunchHref(p,c,id(4)),null);
});
test("safe continuation is exact and only a navigation hint",()=>{
 for(const tab of ["progress","certificates"]){const url="/tos/training/"+tab+"?centerId="+p.centerId;assert.equal(safeStaffTrainingReturnTo(url),url);}
 const base="/tos/training/progress?centerId="+p.centerId;
 for(const bad of [null,"",base+"&centerId="+p.centerId,base+"&staffMemberId="+p.staffMemberId,base+"#foo","https://evil.example"+base,"//evil.example"+base,base.replace("progress","%70rogress"),base.replace("progress","progress/"),"/tos/training?centerId="+p.centerId,"/tos/shift/today?centerId="+p.centerId,base.replace(p.centerId,"bad")])assert.equal(safeStaffTrainingReturnTo(bad),null);
});
