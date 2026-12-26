import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const component=(name:string)=>readFileSync("app/components/tos-vnext/"+name+".tsx","utf8");
test("PAP-2999 preparation uses selected day and rejects mismatched center/day",()=>{
 const source=component("MissionPreparation");
 assert.match(source,/loadClassroomV4\(centerId,date,"Nhân sự",early/);
 assert.ok(source.includes("staffLabel:label"));
 assert.ok(source.includes("[centerId,date,readDay]"));
 assert.ok(readFileSync("lib/tos-classroom-v4-reader.ts","utf8").includes("day.centerId!==centerId||day.localDate!==localDate"));
 assert.ok(source.includes('c.id===c.runningClassId+":"+date'));
 assert.ok(component("ClassroomLearner").includes("localDate:model.today,runningClassId:group.runningClassId,teachingContextKey:group.id"));
});
test("PAP-2999 future preparation keeps operations out and disables swap",()=>{
 assert.match(component("TosVNextClassroom"),/canonicalNavigation&&!readOnly&&!openingRoute\)return <MissionPreparation/);
 const source=component("MissionPreparation");
 assert.ok(source.includes("date===today?children:"));
 assert.ok(source.includes("historical={date<today}"));
 assert.ok(source.includes("readDay(date)"));
 assert.doesNotMatch(source,/window.location.assign|tosClassroomOpeningPath/);
 assert.ok(source.includes("historical={historical}"));
 assert.ok(component("ClassroomLearner").includes("readOnly={historical}"));
 assert.match(source,/<ClassroomLearner key=\{current.id\}/);
 assert.ok(component("ClassroomLearner").includes("<MissionAssignmentTab visible={tab===1} key={JSON.stringify([model.centerId,model.today,group.id,student.id])} preparing"));
 assert.doesNotMatch(source+component("ClassroomLearner"),/ClassroomV4Presentation|addClassroomStudent|DiaryCapturePanel/);
 assert.match(component("MissionAssignmentTab"),/disabled=\{preparing\|\|!canWrite\}/);
});
test("PAP-3018 dates stay above a bounded scrolling list on current and future days",()=>{
 const view=component("MissionPreparation");
 const css=readFileSync("app/components/tos-vnext/classroom-dates.module.css","utf8");
 assert.match(view, /<div className=\{rail\.viewport\}>\s*<nav[\s\S]*date===today\?children:<PreparationDay/);
 const box=css.match(/\.viewport\s*\{([^}]+)\}/)?.[1]??"";
 for(const rule of ["display:flex","flex-direction:column","height:100%","min-height:0"])assert.ok(box.replaceAll(" ","").split(";").includes(rule),rule);
 assert.match(css,/\.panel\{[^}]*overflow-y:auto/);
 assert.match(css,/\.dates ~ \[data-tos-slot="shell"\]\{[^}]*min-height:0/);
});

test("PAP-3018 closed classes open a read-only roster without opening a session",()=>{
 const source=component("ClassroomV4Presentation");
 assert.ok(source.includes("state?.closedAt?review(c.id):enter(c)"));
 assert.ok(source.includes("group={closed} model={model} historical"));
 assert.ok(source.includes("initialStudent={learner}"));
 assert.doesNotMatch(source,/className=\{styles.sessionBack\}/);
});
