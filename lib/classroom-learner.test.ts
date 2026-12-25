import test from "node:test";
import assert from "node:assert/strict";
import {learnerRows,selectedGroups} from "./classroom-learner";
import type {ClassroomV4ViewModel,ScheduledClass} from "./tos-classroom-v4-view-model";

const group={runningClassId:"a",id:"a:2026-12-26",eligibleStudentIds:["s","other"]} as ScheduledClass;
const model={today:"2026-12-26",classes:[group],data:{
 participants:{[group.id]:["s","excluded"]},students:["s","other","excluded"].map(id=>({id})),
 diaries:[{studentId:"other",teachingContextKey:group.id},{studentId:"s",teachingContextKey:"b:2026-12-29"},{studentId:"s",teachingContextKey:group.id}]
}} as ClassroomV4ViewModel;

test("Only eligible participants and their diary from this occurrence are shown",()=>{
 const rows=learnerRows(model,group);
 assert.deepEqual(rows.map(r=>r.student.id),["s"]);
 assert.deepEqual(rows[0]?.diaries,[model.data.diaries[2]]);
 assert.deepEqual(learnerRows({...model,today:"2026-12-29"},group),[]);
 assert.deepEqual(learnerRows({...model,classes:[]},group),[]);
});
test("No fallback to the first learner when a selected student leaves",()=>{
 const groups=["a","b"].map(studentId=>({studentId,studentName:studentId,cards:[]}));
 assert.deepEqual(selectedGroups(groups,"b"),[groups[1]]);
 assert.deepEqual(selectedGroups(groups,"missing"),[]);
 assert.deepEqual(selectedGroups(groups,""),[]);
 assert.equal(selectedGroups(groups),groups);
});
