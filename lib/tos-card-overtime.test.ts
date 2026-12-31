import test from "node:test";
import assert from "node:assert/strict";
import {overtimeEligibility,ownCardRequests,buildCardOvertimePayload,overtimeStatus,overtimeSubmitError} from "./tos-card-overtime";
import type {Assignment,TimekeepingSession} from "./workforce-api";
import {ExtraTimeApiError,type OwnExtraTimeRequest} from "./tos-payroll-extra-time-api";
const date="2026-12-31",center="qa-center",clock=(s:string)=>date+"T"+s+":00+07:00";
const base:TimekeepingSession={id:"session",centerId:center,assignmentId:"assignment",workDate:date,status:"CLOSED",checkInAt:clock("17:00"),checkOutAt:clock("21:35"),effective:{checkInAt:clock("17:10"),checkOutAt:clock("21:25"),durationSeconds:15300},assignmentSummary:{displayLabel:"Ca tối",startLocalTime:"17:30",endLocalTime:"21:00",coverageMode:"FULL_SHIFT"},payroll:{status:"READY",payableStartAt:clock("17:30"),payableEndAt:clock("21:00"),payableMinutes:210}};
const request:OwnExtraTimeRequest={id:"r1",centerId:center,staffMemberId:"self",assignmentId:"assignment",workDate:date,startAt:clock("17:10"),endAt:clock("17:20"),reason:"Hỗ trợ chuẩn bị phòng",status:"PENDING",createdAt:clock("21:30"),createdByUserId:"actor"};
test("PAP-941 locked card uses corrected closed attendance, outside assignment only",()=>{
 const result=overtimeEligibility(base,[base],[],center);
 assert.deepEqual(result.parts.map(({label,start,end})=>[label,start,end]),[["Trước ca","17:10","17:30"],["Sau ca","21:00","21:25"]]);
 assert.equal(result.reason,"");
 const p=result.parts[0]!;
 const reason="Hỗ trợ chuẩn bị phòng";
 assert.equal(buildCardOvertimePayload(p,center,"17:20","17:30",reason,[request]).assignmentId,"assignment");
 assert.throws(()=>buildCardOvertimePayload(p,center,"17:09","17:20",reason,[]));
 assert.throws(()=>buildCardOvertimePayload(p,center,"17:20","17:31",reason,[]));
 assert.throws(()=>buildCardOvertimePayload(p,center,"17:15","17:20",reason,[request]));
 assert.throws(()=>buildCardOvertimePayload(p,"other","17:20","17:30",reason,[]));
 assert.throws(()=>buildCardOvertimePayload(p,center,"17:20","17:30","Short",[]));
});
test("PAP-941 no early/late, open, unresolved, unscheduled, cross-center or ambiguous card fails closed",()=>{
 for(const row of [
 {...base,status:"OPEN" as const},
 {...base,assignmentId:null},
 {...base,centerId:"other"},
 {...base,payroll:{...base.payroll!,status:"PENDING_RECONCILIATION" as const}},
 {...base,effective:{checkInAt:clock("17:30"),checkOutAt:clock("21:00"),durationSeconds:12600}},
 ])assert.deepEqual(overtimeEligibility(row,[row],[],center).parts,[]);
 assert.deepEqual(overtimeEligibility(base,[base,{...base,id:"other-session"}],[],center).parts,[]);
 assert.deepEqual(overtimeEligibility(base,[{...base,id:"replacement"}],[],center).parts,[]);
});
test("PAP-941 classroom envelope does not offer gaps; custom historic bounds fail closed",()=>{
 const row:TimekeepingSession={...base,assignmentSummary:{...base.assignmentSummary!,coverageMode:"CLASSROOM_TIME"}};
 const a:Assignment={id:"assignment",centerId:center,workDate:date,shiftTemplateId:"t",timeBasis:"TEACHING_SESSIONS",coverageMode:"CLASSROOM_TIME",effectiveStartLocal:null,effectiveEndLocal:null,termWeekId:null,status:"ACTIVE",shift:null,effectiveWork:{assignmentId:"assignment",timeBasis:"TEACHING_SESSIONS",coverageMode:"CLASSROOM_TIME",reconciliationRequired:false,windows:[{startsLocal:"17:30",endsLocal:"18:15",sourceType:"SESSION",sourceIds:["x"]},{startsLocal:"19:00",endsLocal:"21:00",sourceType:"SESSION",sourceIds:["y"]}]}};
 assert.deepEqual(overtimeEligibility(row,[row],[a],center).parts.map(p=>[p.start,p.end]),[["17:10","17:30"],["21:00","21:25"]]);
 assert.deepEqual(overtimeEligibility(row,[row],[],center).parts,[]);
 assert.deepEqual(overtimeEligibility({...base,assignmentSummary:{...base.assignmentSummary!,coverageMode:"CUSTOM_RANGE"}},[base],[],center).parts,[]);
});
test("PAP-941 minute representability clamps attendance without rounding outside it",()=>{
 const row:TimekeepingSession={...base,effective:{checkInAt:date+"T17:10:42+07:00",checkOutAt:date+"T21:25:20+07:00",durationSeconds:15278}};
 assert.deepEqual(overtimeEligibility(row,[row],[],center).parts.map(p=>[p.start,p.end]),[["17:11","17:30"],["21:00","21:25"]]);
});
test("PAP-941 history bound to center/day/unique assignment and partial decision truth",()=>{
 assert.deepEqual(ownCardRequests(base,[base],[request,{...request,id:"x",centerId:"other"},{...request,id:"y",assignmentId:"different"}]),[request]);
 assert.deepEqual(ownCardRequests(base,[base,{...base,id:"duplicate"}],[request]),[]);
 assert.equal(overtimeStatus(request),"Chờ duyệt");
 assert.equal(overtimeStatus({...request,status:"APPROVED",review:{type:"APPROVED",reason:"ok",approvedStartAt:clock("17:10"),approvedEndAt:clock("17:15"),reviewedAt:clock("21:40")}}),"Duyệt một phần");
 assert.equal(overtimeStatus({...request,status:"REJECTED"}),"Từ chối");
});

test("PAP-941 overlap preflight matches D1 reservation across same-day assignments and decisions",()=>{
 const part=overtimeEligibility(base,[base],[],center).parts[0]!;
 const reason="Hỗ trợ chuẩn bị phòng";
 const submit=(r:OwnExtraTimeRequest)=>buildCardOvertimePayload(part,center,"17:15","17:20",reason,[r]);
 assert.throws(()=>submit({...request,assignmentId:"other-assignment"}),/trùng/);
 assert.throws(()=>submit({...request,status:"REJECTED"}),/từ chối/);
 assert.throws(()=>submit({...request,status:"APPROVED",review:{type:"APPROVED",reason:"ok",approvedStartAt:clock("17:10"),approvedEndAt:clock("17:15"),reviewedAt:clock("21:40")}}),/trùng/);
 assert.doesNotThrow(()=>submit({...request,status:"WITHDRAWN"}));
 assert.doesNotThrow(()=>submit({...request,centerId:"other"}));
 assert.doesNotThrow(()=>submit({...request,workDate:"2026-12-30"}));
});
test("PAP-941 Core conflict feedback explains what the staff can do",()=>{
 const err=(message:string)=>new ExtraTimeApiError(409,"CONFLICT",message);
 assert.match(overtimeSubmitError(err("PAYROLL_EXTRA_SOURCE_CHANGED")),/tải lại/);
 assert.match(overtimeSubmitError(err("PAYROLL_EXTRA_SOURCE_NOT_ELIGIBLE")),/chấm công/);
 assert.match(overtimeSubmitError(err("PAYROLL_EXTRA_REQUEST_FINALIZED_LOCK")),/đã được chốt/);
 assert.match(overtimeSubmitError(err("PAYROLL_EXTRA_ALREADY_PAID_STANDARD")),/ngoài ca/);
 assert.match(overtimeSubmitError(err("PAYROLL_EXTRA_REQUEST_OVERLAP")),/trùng/);
 assert.match(overtimeSubmitError(new ExtraTimeApiError(403,"FORBIDDEN","DENIED")),/quyền/);
 assert.equal(overtimeSubmitError(new Error("Lý do không hợp lệ.")),"Lý do không hợp lệ.");
});