import test from "node:test";
import assert from "node:assert/strict";
import {classroomV4ReadModel} from "./tos-classroom-v4-view-model";
test("other staff can see class lifecycle without a private opening record",()=>{
 const dayStatus={openedBy:"Teacher",openedAt:"2026-12-25T11:00:00Z",closedAt:null,closedBy:null};
 const occurrences=["LPP","PH","AC"].map(id=>({teachingContextKey:id,runningClassId:id,operationalName:id,occurrence:{},roster:[],dayStatus}));
 const model=classroomV4ReadModel({centerId:"ct",localDate:"2026-12-25",occurrences} as unknown as Parameters<typeof classroomV4ReadModel>[0],"Observer");
 assert.deepEqual(model.classes.map(c=>c.dayStatus),[dayStatus,dayStatus,dayStatus]);
 assert.deepEqual(model.data.openings,{});
});
