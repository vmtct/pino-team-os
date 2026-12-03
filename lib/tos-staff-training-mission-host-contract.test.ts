import test from "node:test";
import assert from "node:assert/strict";
import {decideHostBoundary} from "./host-boundary";
import {handleHoStagingRequest} from "./ho-worker-routing";
import {staffTrainingHostDecision,staffTrainingPagePath,reservedStaffTrainingGenericPath} from "./tos-staff-training-host-contract";
const host="tos.staging.pinohouse.art",root="/api/tos-learning/learning/staff-mission-",id="019a0000-0000-7000-8000-000000000001";
test("exact Staff Training namespace and method, staging only",()=>{
 for(const [suffix,method] of [["catalog","GET"],["assignments","GET"],["assignments","POST"],["assignments/"+id,"GET"],["assignments/"+id+"/cancel","POST"]])assert.equal(staffTrainingHostDecision(host,root+suffix,method),"next");
 for(const [suffix,method] of [["catalog","POST"],["catalog/","GET"],["assignments/"+id+"/complete","POST"],["assignments/"+id+"/reopen","POST"],["assignments/"+id+"/cancel","GET"],["assignments/"+id,"POST"],["assignments/INVALID","GET"],["assignments","DELETE"]])assert.equal(staffTrainingHostDecision(host,root+suffix,method),"not_found");
 for(const other of ["tos.pinohouse.art","bo.staging.pinohouse.art","ho.staging.pinohouse.art","localhost"])assert.equal(staffTrainingHostDecision(other,root+"catalog","GET"),"not_found");
 assert.equal(staffTrainingHostDecision(host,root+"CATALOG","GET"),"not_found");
 assert.equal(staffTrainingHostDecision(host,"/api/tos-learning/pinoria/pls-wish/quote","GET"),null);
 assert.equal(staffTrainingHostDecision(host,"/api/tos-learning/learning/student-missions","POST"),null);
 assert.equal(staffTrainingPagePath("/tos/training/progress"),true);
 assert.equal(staffTrainingPagePath("/tos/training/certificates"),true);
 assert.equal(staffTrainingPagePath("/tos/training"),false);
});

test("generic facade cannot dispatch Staff Training reserved paths or aliases",()=>{
 for(const path of ["learning/staff-mission-catalog","learning/staff-mission-assignments","learning/staff-mission-assignments/"+id+"/cancel","learning/staff-mission-assignments/"+id+"/complete","learning/STAFF-MISSION-CATALOG","learning/%73taff-mission-catalog","learning%2fstaff-mission-assignments","learning//staff-mission-catalog","/learning/staff-mission-catalog"])assert.equal(reservedStaffTrainingGenericPath(path),true,path);
 for(const path of ["learning/mission-assignments/"+id+"/completion","learning/student-missions","pinoria/pls-wish/quote","sessions/day"])assert.equal(reservedStaffTrainingGenericPath(path),false,path);
});

test("PAP-2425 actual shared perimeter admits exactly four BO Staff Mission routes",async()=>{
 const base="/api/bo/learning/staff-mission-assignments",bo="bo.staging.pinohouse.art";
 const allowed=[[base,"GET"],[base+"/"+id,"GET"],[base+"/"+id+"/complete","POST"],[base+"/"+id+"/reopen","POST"]] as const;
 const denied=[[base,"POST"],[base,"HEAD"],[base+"/"+id,"POST"],[base+"/"+id+"/complete","GET"],[base+"/"+id+"/reopen","PATCH"],[base+"/"+id+"/cancel","POST"],[base+"/junk","GET"],[base+"/"+id+"/","GET"],[base+"/"+id+"/complete/extra","POST"],[base+"/%30"+id.slice(1),"GET"],[base+"%2F"+id,"GET"],[base.toUpperCase(),"GET"],[base+"/"+id.replace("-7000-","-4000-"),"GET"],["/api/bo/learning/staff-mission-catalog","GET"]] as const;
 let calls=0;
 const worker=async(h:string,path:string,method:string)=>handleHoStagingRequest(new Request("https://"+h+path,{method}),{ASSETS:{fetch:async()=>{throw Error("Unexpected assets")}}},async()=>{calls++;return new Response(null,{status:204})});
 for(const [path,method] of allowed){
  assert.equal(decideHostBoundary(bo,path,method).action,"next");
  assert.equal((await worker(bo,path,method)).status,204);
  for(const h of ["bo.pinohouse.art","ho.staging.pinohouse.art","tos.staging.pinohouse.art","tos.pinohouse.art","join.pinohouse.art","example.invalid","localhost"]){
   assert.equal(decideHostBoundary(h,path,method).action,"not_found");
   assert.equal((await worker(h,path,method)).status,404);
  }
 }
 for(const [path,method] of denied){
  assert.equal(decideHostBoundary(bo,path,method).action,"not_found",path+" "+method);
  assert.equal((await worker(bo,path,method)).status,404);
 }
 assert.equal(calls,4);
 assert.equal(staffTrainingHostDecision(bo,"/api/bo/learning/mission-assignments","GET"),null);
 assert.equal(decideHostBoundary(bo,"/api/bo/learning/mission-assignments","GET").action,"next");
 assert.equal(decideHostBoundary(host,root+"catalog","GET").action,"next");
});
