import test from "node:test";
import assert from "node:assert/strict";
import {classroomV4ReadModel} from "./tos-classroom-v4-view-model";
import {isConfirmedSkipDiaryEntry,isVerifiedChecklistDiaryEntry} from "./tos-diary-skip-opening";
import type {ClassOpeningSnapshot} from "./tos-class-opening-client";
import type {V18bClassroomToday} from "./tos-classroom-v18b-api";
const context="class-1:2026-11-03";
function model(status:"CANDIDATE"|"CONFLICT"="CANDIDATE"){
 const day:V18bClassroomToday={
  centerId:"center-1",localDate:"2026-11-03",timeZone:"Asia/Ho_Chi_Minh",
  suppressed:[],diagnostics:[],occurrences:[{
   teachingContextKey:context,runningClassId:"class-1",operationalName:"QA Art",
   occurrence:{occurrenceKey:context,pathProgramId:"path-1",localDate:"2026-11-03",
    status:"SCHEDULED",localInterval:null},
   roster:[{studentProfileId:"student-1",studentDisplayName:"Synthetic QA",
    status,planned:true,includedManually:false,inclusionId:null,expectedSources:[]}],
   rosterCoverage:"ENROLLMENTS_AND_GRACE_ONLY",
  }],
 };
 return classroomV4ReadModel(day,"QA Staff");
}
test("PAP-727 actual eligible Core classroom requires explicit per-class Skip confirmation",()=>{
 const m=model(),room=m.classes[0]!;
 assert.equal(isConfirmedSkipDiaryEntry(m,room,""),false);
 assert.equal(isConfirmedSkipDiaryEntry(m,room,"another-class:2026-11-03"),false);
 assert.equal(isConfirmedSkipDiaryEntry(m,room,context),true);
 assert.equal(m.openingReadState,"UNAVAILABLE","skip must not claim an opening");
 assert.deepEqual(m.data.openings,{},"skip must not manufacture a photo");
});
test("PAP-727 skip never admits missing, conflicting or mismatched roster",()=>{
 const m=model(),room=m.classes[0]!;
 assert.equal(isConfirmedSkipDiaryEntry(model("CONFLICT"),model("CONFLICT").classes[0]!,context),false);
 assert.equal(isConfirmedSkipDiaryEntry({...m,classes:[]},room,context),false);
 assert.equal(isConfirmedSkipDiaryEntry({...m,today:"2026-11-04"},room,context),false);
 assert.equal(isConfirmedSkipDiaryEntry({...m,data:{...m.data,participants:{}}},room,context),false);
 assert.equal(isConfirmedSkipDiaryEntry({...m,conflictStudentIds:["student-1"]},room,context),false);
 assert.equal(isConfirmedSkipDiaryEntry(m,{...room,runningClassId:"class-other"},context),false);
});

test("PAP-2773 verified current Checklist opening admits the existing Diary entry only",()=>{
 const m=model(),room=m.classes[0]!;
 const receipt="00000000-0000-7000-8000-000000000001",at="2026-11-03T11:00:00.000Z";
 const round="00000000-0000-7000-8000-000000000002";
 const snapshot:ClassOpeningSnapshot={canConfirm:false,opening:{receiptId:receipt,version:1,openedAt:at,openedBy:"QA",image:"",fileName:""},
  checklistContract:{requirements:null,checklist:{centerId:m.centerId,runningClassId:room.runningClassId,localDate:m.today,
   openingReceiptId:receipt,roundId:round,openedAt:at,runningClassVersion:1,assignmentVersion:0,version:1,items:[],
   history:[{kind:"SUBMISSION",eventId:round,roundId:round,version:1,occurredAt:at,note:"",items:[]}]}}};
 const proof=snapshot.checklistContract!.checklist!;
 assert.equal(isConfirmedSkipDiaryEntry(m,room,""),false);
 assert.equal(isVerifiedChecklistDiaryEntry(m,room,snapshot),true);
 for(const denied of [null,{...snapshot,canConfirm:true},{...snapshot,opening:null},{...snapshot,checklistContract:undefined},
  {...snapshot,opening:{...snapshot.opening!,receiptId:"local-mock"}},
  {...snapshot,checklistContract:{requirements:null,checklist:{...proof,centerId:"foreign"}}},
  {...snapshot,checklistContract:{requirements:null,checklist:{...proof,runningClassId:"other"}}},
  {...snapshot,checklistContract:{requirements:null,checklist:{...proof,localDate:"2026-11-04"}}},
  {...snapshot,checklistContract:{requirements:null,checklist:{...proof,version:2}}},
  {...snapshot,checklistContract:{requirements:null,checklist:{...proof,openingReceiptId:round}}}])
  assert.equal(isVerifiedChecklistDiaryEntry(m,room,denied),false);
 assert.equal(isVerifiedChecklistDiaryEntry({...m,conflictStudentIds:["student-1"]},room,snapshot),false);
 assert.equal(isVerifiedChecklistDiaryEntry({...m,today:"2026-11-04"},room,snapshot),false);
 assert.equal(isVerifiedChecklistDiaryEntry({...m,data:{...m.data,participants:{}}},room,snapshot),false);
 assert.equal(isVerifiedChecklistDiaryEntry({...m,classes:[]},room,snapshot),false);
});
