import test from "node:test";
import assert from "node:assert/strict";
import {recordFixtureBypass,type BypassClassContext} from "./pap2439-opening-bypass-fixture";
import {createBypassAuditView,bypassOnlyTableRecord,bypassOnlyDetailModel,BYPASS_DETAIL_SUBJECT,type BypassAuditSubject} from "./pap2439-opening-bypass-presentation";
const c:BypassClassContext={centerId:"center-mock",classId:"class-mock",occurrenceId:"occurrence-02",actorId:"staff-mock",actorLabel:"Nhân viên mẫu"};
const subject:BypassAuditSubject={centerId:c.centerId,classId:c.classId,occurrenceId:c.occurrenceId,subjectId:"bypass-subject-mock",subjectLabel:"Piano mẫu",centerLabel:"Cần Thơ · Mẫu",workDate:"2026-11-29"};
const input={confirmed:true,eventId:"event-1",occurredAt:"2026-11-29T11:00:00Z"};
const ledger=recordFixtureBypass([],c,c,input,null);
test("bypass-only row exposes real audit fields but never a submission or review",()=>{const view=createBypassAuditView(ledger,subject,null)!;assert.equal(view.openedAt,null);assert.equal(view.openingState,"NOT_OPENED");assert.equal(view.history[0]!.actorLabel,c.actorLabel);const row=bypassOnlyTableRecord(view);assert.equal(row.status,"Chưa mở · Vào không mở");assert.equal(row.openedAt,"—");assert.equal(row.submittedBy,"—");assert.equal("canReview" in row,false);assert.equal("latestRoundId" in row,false);});
test("normal entry or foreign scope cannot generate a displayed bypass",()=>{assert.equal(createBypassAuditView([],subject,null),null);assert.equal(createBypassAuditView(ledger,{...subject,centerId:"foreign"},null),null);});
test("later genuine open retains bypass history without a second bypass-only row",()=>{const view=createBypassAuditView(ledger,subject,{centerId:c.centerId,classId:c.classId,occurrenceId:c.occurrenceId,openedAt:"2026-11-29T11:05:00Z"})!;assert.equal(view.openingLabel,"Đã mở");assert.equal(view.history.length,1);assert.throws(()=>bypassOnlyTableRecord(view),/OPENED_SUBJECT/);});
test("distinct confirmed entries retain actor and timestamp",()=>{const another={...c,actorId:"staff-two",actorLabel:"Nhân viên mẫu 2"};const two=recordFixtureBypass(ledger,another,another,{...input,eventId:"event-2",occurredAt:"2026-11-29T11:02:00Z"},null);const view=createBypassAuditView(two,subject,null)!;assert.equal(view.history.length,2);assert.equal(view.latest.actorLabel,another.actorLabel);assert.equal(bypassOnlyTableRecord(view).updatedAt,view.latest.occurredAt);});

test("bypass Full Detail uses distinct exact synthetic subject, no submission or review",()=>{
 const view=createBypassAuditView(ledger,{...subject,subjectId:BYPASS_DETAIL_SUBJECT},null)!;
 const detail=bypassOnlyDetailModel(view,c.centerId,BYPASS_DETAIL_SUBJECT);
 assert.equal(detail.href,"/bo/opening-evidence/class/"+BYPASS_DETAIL_SUBJECT+"?centerId="+c.centerId);
 assert.equal(detail.returnTo,"/bo/opening-evidence?centerId="+c.centerId);
 assert.equal(detail.properties.find(p=>p.key==="status")?.value,"Chưa mở · Vào không mở");
 assert.equal(detail.properties.find(p=>p.key==="opened")?.value,"—");
 assert.throws(()=>bypassOnlyDetailModel(view,"foreign",BYPASS_DETAIL_SUBJECT),/SCOPE_DENIED/);
 assert.throws(()=>bypassOnlyDetailModel(view,c.centerId,"foreign"),/SCOPE_DENIED/);
 assert.throws(()=>bypassOnlyDetailModel({...view,openingState:"OPEN"},c.centerId,BYPASS_DETAIL_SUBJECT),/SCOPE_DENIED/);
});
