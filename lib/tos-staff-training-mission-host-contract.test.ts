import test from "node:test";
import assert from "node:assert/strict";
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
