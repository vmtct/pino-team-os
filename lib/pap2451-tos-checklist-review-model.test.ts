import test from "node:test";
import assert from "node:assert/strict";
import {createTosChecklistReviewState,tosChecklistReviewModel,recordTosChecklistBypass} from "./pap2451-tos-checklist-review-model";
import {checklistFingerprint,requirementsFor,openChecklistFixture} from "./pap2439-checklist-fixture";
import {CHECKLIST_CONTEXT} from "@/app/bo/opening-evidence/checklist-local-review";
test("TOS Checklist review projects only exact approved synthetic class and isolated seed",()=>{
 const a=createTosChecklistReviewState(),b=createTosChecklistReviewState(),model=tosChecklistReviewModel(a);
 assert.notEqual(a.fixture,b.fixture);assert.notEqual(a.fixture.catalog,b.fixture.catalog);
 assert.deepEqual(model.classes.map(c=>[c.id,c.runningClassId,c.name]),[["occurrence-01","RUNNING-CLASS-MOCK-001","Piano · Thứ hai"]]);
 assert.deepEqual(model.data,{students:[],participants:{"occurrence-01":[]},openings:{},diaries:[],sequence:0});
 assert.equal(model.centerId,CHECKLIST_CONTEXT.centerId);assert.equal(model.staffLabel,"Nhân viên mẫu");assert.equal(model.today,"2026-11-30");
});
test("TOS Checklist review projects only in-memory whole-instance receipt, with required item photo and no append",()=>{
 const state=createTosChecklistReviewState(),c=CHECKLIST_CONTEXT,req=requirementsFor(state.fixture,c),openedAt="2026-11-30T11:00:00.000Z";
 const next=openChecklistFixture(state.fixture,c,{fingerprint:checklistFingerprint(req),answers:req.map(item=>({itemId:item.id,checked:true,...(item.mode==="CHECK_PHOTO"?{photo:{id:"test-photo",occurrenceId:c.occurrenceId,centerId:c.centerId,actorId:c.openerId,itemId:item.id}}:{})}))},c);
 const model=tosChecklistReviewModel({fixture:next,photos:{"test-photo":"data:image/png;base64,AA=="},openedAt});
 const opening=model.data.openings[c.occurrenceId]!;
 assert.equal(opening.canAppend,false);assert.equal(opening.version,1);assert.equal(opening.rounds?.length,1);
 assert.equal(opening.rounds?.[0].status,"PENDING");assert.equal(opening.rounds?.[0].photos[0].fileName,"Kiểm tra học cụ");assert.equal(opening.rounds?.[0].photos[0].preview,"data:image/png;base64,AA==");
 assert.deepEqual(tosChecklistReviewModel(state).data.openings,{});
});

test("confirmed TOS local bypass is immutable audit only, retry and cancel are safe",()=>{
 const state=createTosChecklistReviewState(),c=CHECKLIST_CONTEXT,input={confirmed:true,eventId:"local-1",occurredAt:"2026-11-30T10:55:00.000Z"};
 const first=recordTosChecklistBypass(state,[],c.classId,c.occurrenceId,input);
 assert.equal(first.length,1);assert.equal(first[0]?.actorId,c.openerId);assert.equal(first[0]?.centerId,c.centerId);
 assert.equal(recordTosChecklistBypass(state,first,c.classId,c.occurrenceId,input),first);
 assert.equal(recordTosChecklistBypass(state,first,c.classId,c.occurrenceId,{...input,confirmed:false,eventId:"cancel"}),first);
 assert.throws(()=>recordTosChecklistBypass(state,first,c.classId,"foreign-occurrence",input),/WRONG_CONTEXT/);
 assert.deepEqual(tosChecklistReviewModel(state).data.openings,{});
 const req=requirementsFor(state.fixture,c);
 const fixture=openChecklistFixture(state.fixture,c,{fingerprint:checklistFingerprint(req),answers:req.map(item=>({itemId:item.id,checked:true,...(item.mode==="CHECK_PHOTO"?{photo:{id:"local-photo",occurrenceId:c.occurrenceId,centerId:c.centerId,actorId:c.openerId,itemId:item.id}}:{})}))},c);
 const opened={fixture,photos:{},openedAt:"2026-11-30T11:00:00.000Z"};
 assert.equal(recordTosChecklistBypass(opened,first,c.classId,c.occurrenceId,{...input,eventId:"normal-entry"}),first);
 assert.equal(first.length,1);assert.ok(tosChecklistReviewModel(opened).data.openings[c.occurrenceId]);
});
