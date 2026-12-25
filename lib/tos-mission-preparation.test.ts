import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const component=(name:string)=>readFileSync("app/components/tos-vnext/"+name+".tsx","utf8");
test("PAP-2999 preparation uses selected day and rejects mismatched center/day",()=>{
 const source=component("MissionPreparation");
 assert.match(source,/loadClassroomV4\(centerId,date,label\)/);
 assert.ok(readFileSync("lib/tos-classroom-v4-reader.ts","utf8").includes("day.centerId!==centerId||day.localDate!==localDate"));
 assert.ok(source.includes('c.id===c.runningClassId+":"+date'));
 assert.ok(component("ClassroomLearner").includes("localDate:model.today,runningClassId:group.runningClassId,teachingContextKey:group.id"));
});
test("PAP-2999 future preparation keeps operations out and disables swap",()=>{
 assert.match(component("TosVNextClassroom"),/canonicalNavigation&&!readOnly&&!openingRoute\)return <MissionPreparation/);
 const source=component("MissionPreparation");
 assert.ok(source.includes("date===today?children:"));
 assert.ok(source.includes("historical={date<today}"));
 assert.match(source,/if\(historical\).*return\}/);
 assert.match(source,/<ClassroomLearner key=\{current.id\}/);
 assert.match(component("ClassroomLearner"),/<MissionAssignmentTab key=\{student.id\} preparing/);
 assert.doesNotMatch(source+component("ClassroomLearner"),/ClassroomV4Presentation|addClassroomStudent|DiaryCapturePanel/);
 assert.match(component("MissionAssignmentTab"),/disabled=\{preparing\|\|!canWrite\}/);
});
