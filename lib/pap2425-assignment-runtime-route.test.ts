import test from "node:test";
import assert from "node:assert/strict";
import {assignmentRuntimeEnabled,assignmentRuntimeAlias,hasAssignmentRuntimeView} from "../app/bo/missions/assignment-stage-route";
const host="bo.staging.pinohouse.art",env={APP_ENV:"staging",BO_MISSION_ASSIGNMENT_M2_RUNTIME:"enabled"};
test("M2 runtime default off, canonical Staging only; M1 review wins",()=>{
 assert.equal(assignmentRuntimeEnabled(env,host),true);
 for(const [e,h] of [[{APP_ENV:"staging"},host],[{...env,APP_ENV:"production"},host],[env,"bo.pinohouse.art"],[env,"tos.staging.pinohouse.art"],[{...env,BO_UI_ONLY:"enabled",BO_MISSION_ASSIGNMENT_M1_REVIEW:"enabled"},host]] as const)assert.equal(assignmentRuntimeEnabled(e,h),false);
});
test("legacy alias exact record/Center preserve, no arbitrary route or duplicate values",()=>{
 const id="01990000-0000-7000-8000-000000000001";
 assert.equal(assignmentRuntimeAlias(new URLSearchParams({module:"missions",centerId:id,record:id})),"/bo/missions?centerId="+id+"&record="+id);
 assert.equal(assignmentRuntimeAlias(new URLSearchParams("module=missions")),"/bo/missions");
 for(const q of ["module=missions&module=missions","module=missions&record=wrong","module=missions&next=https://other","module=classes"])assert.equal(assignmentRuntimeAlias(new URLSearchParams(q)),null);
});
test("source-view admission is not management or shell-only",()=>{
 assert.equal(hasAssignmentRuntimeView(["team.bo.access","staff.mission_assignment.view"]),true);
 assert.equal(hasAssignmentRuntimeView(["team.bo.access","student.mission_assignment.view"]),true);
 assert.equal(hasAssignmentRuntimeView(["team.bo.access"]),false);
 assert.equal(hasAssignmentRuntimeView(["staff.mission_assignment.view"]),false);
});
