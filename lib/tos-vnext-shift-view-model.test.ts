import test from "node:test";
import assert from "node:assert/strict";
import {shiftWeek,assignmentHours,assignmentManagerNote,formatIncome,incomeBreakdown,shiftRoleLabel} from "./tos-vnext-shift-view-model";
import type {Assignment} from "./workforce-api";
test("center-local carousel spans seven days across month and year boundaries",()=>{
 assert.deepEqual(shiftWeek("2027-01-01").map(x=>x.date),["2026-12-28","2026-12-29","2026-12-30","2026-12-31","2027-01-01","2027-01-02","2027-01-03"]);
 assert.equal(shiftWeek("2026-10-26")[0].label,"T2");
 for(const invalid of ["2026-02-30","2026-13-01","x","2026-1-01"])assert.throws(()=>shiftWeek(invalid));
});
test("schedule times and role facts come from Core, including custom ranges",()=>{
 const row={effectiveStartLocal:"2026-10-26T18:30:00",effectiveEndLocal:"2026-10-26T21:00:00",shift:{startLocalTime:"18:00:00",endLocalTime:"22:00:00"},roleAssignments:[{roleType:"TEACHER"}]} as Assignment;
 assert.equal(assignmentHours(row),"18:30–21:00");
 assert.equal(assignmentHours({...row,effectiveStartLocal:null,effectiveEndLocal:null}),"18:00–22:00");
 assert.equal(shiftRoleLabel(row),"Giáo viên");
 assert.equal(shiftRoleLabel({...row,roleAssignments:undefined}),"Chưa có vai trò được phân công");
});
test("unknown income stays unknown; zero and negative adjustments remain server facts",()=>{
 assert.equal(formatIncome(undefined),"—");assert.equal(formatIncome(null),"—");
 assert.match(formatIncome(0),/0/);assert.match(formatIncome(-50000),/-50\.000/);
});

test("PAP-2136 renders identical integer VND from BO and TOS, without /100",()=>{for(const amount of [62400,12500,0,-50000])assert.equal(formatIncome(amount),new Intl.NumberFormat("vi-VN",{style:"currency",currency:"VND",maximumFractionDigits:0}).format(amount));});

test("PAP-2429 period breakdown includes exact approved extra-time and preserves unavailable amounts",()=>{
 const period={periodId:"period",name:"November",startDate:"2026-11-01",endDate:"2026-11-30",status:"DRAFT",amountMinor:62400,standardMinor:50000,extraTimeMinor:12500,adjustmentsMinor:-100,paidMinutes:120,warnings:[],finalizedAt:null,paidAt:null,paymentDate:null,estimateAvailable:true} as const;
 assert.deepEqual(incomeBreakdown({...period,warnings:[]}).map(x=>x[1]),[50000,12500,-100]);
 assert.deepEqual(incomeBreakdown({...period,warnings:[],extraTimeMinor:0}).map(x=>x[1]),[50000,0,-100]);
 assert.equal(incomeBreakdown({...period,warnings:[],extraTimeMinor:null})[1][1],null);
 assert.deepEqual(incomeBreakdown(undefined).map(x=>x[1]),[undefined,undefined,undefined]);
});
import {monthToDateHistory,effectiveHistorySeconds,formatHistoryHours} from "./tos-vnext-shift-view-model";
import type {TimekeepingSession} from "./workforce-api";
test("PAP-2429 sums effective closed attendance, excludes future and previous-month rows, and preserves unknown",()=>{
 const closed:TimekeepingSession={id:"1",centerId:"center",assignmentId:null,workDate:"2026-11-01",status:"CLOSED",
  checkInAt:"2026-11-01T01:00:00Z",checkOutAt:"2026-11-01T04:00:00Z",
  effective:{checkInAt:"2026-11-01T01:30:00Z",checkOutAt:"2026-11-01T04:00:00Z",durationSeconds:9000},corrected:true};
 const split={...closed,id:"2",effective:{...closed.effective!,durationSeconds:1800}};
 assert.equal(effectiveHistorySeconds(closed),9000);
 assert.equal(monthToDateHistory([closed,split,{...closed,id:"3",workDate:"2026-11-28"},{...closed,id:"4",workDate:"2026-10-31"}],"2026-11-27").seconds,10800);
 assert.equal(monthToDateHistory([closed,{...closed,id:"5",status:"OPEN"}],"2026-11-27").seconds,null);
 const {effective:_,...legacy}=closed;
 assert.equal(monthToDateHistory([legacy],"2026-11-27").seconds,null);
 assert.equal(monthToDateHistory([],"2026-11-27").seconds,0);
 assert.equal(monthToDateHistory(null,"2026-11-27").seconds,null);
 assert.equal(formatHistoryHours(9000),"2,5 giờ");
 assert.equal(formatHistoryHours(null),"—");
});
import {currentIncomePeriod} from "./tos-vnext-shift-view-model";
import type {OwnIncomePeriod} from "./tos-own-income-api";
test("PAP-2824 current income excludes future, archived and expired periods without removing history",()=>{
 const base:OwnIncomePeriod={periodId:"current",name:"Current",startDate:"2026-12-01",endDate:"2026-12-31",status:"DRAFT",amountMinor:62400,standardMinor:62400,extraTimeMinor:0,adjustmentsMinor:0,paidMinutes:104,warnings:[],finalizedAt:null,paidAt:null,paymentDate:null,estimateAvailable:true};
 const future:OwnIncomePeriod={...base,periodId:"future",startDate:"2027-02-01",endDate:"2027-02-07",status:"ARCHIVED_UNAVAILABLE",amountMinor:null};
 const prior:OwnIncomePeriod={...base,periodId:"prior",startDate:"2026-11-01",endDate:"2026-11-30",status:"PAID"};
 const rows=[future,prior,base];
 assert.equal(currentIncomePeriod(rows,"2026-12-15"),base);
 assert.deepEqual(rows.map(row=>row.periodId),["future","prior","current"]);
 assert.equal(currentIncomePeriod([future,prior],"2026-12-15"),undefined);
 assert.equal(currentIncomePeriod([{...base,status:"ARCHIVED_UNAVAILABLE"}],"2026-12-15"),undefined);
 assert.equal(currentIncomePeriod([{...future,status:"DRAFT"}],"2026-12-15"),undefined);
 assert.equal(currentIncomePeriod([],"2026-12-15"),undefined);
 assert.equal(currentIncomePeriod(null,"2026-12-15"),undefined);
 for(const status of ["DRAFT","FINALIZED","PAID"] as const){const row={...base,status};assert.equal(currentIncomePeriod([row],"2026-12-01"),row);assert.equal(currentIncomePeriod([row],"2026-12-31"),row);}
 const cross={...base,startDate:"2026-11-27",endDate:"2026-12-03"};
 assert.equal(currentIncomePeriod([cross],"2026-12-01"),cross);
 assert.equal(currentIncomePeriod([base,{...base,periodId:"overlap"}],"2026-12-15"),undefined);
});

test("PAP-3162 notes are scoped to the active assignment and center; preserve Unicode and long text",()=>{
 const a={id:"a",centerId:"center-a",status:"ACTIVE",note:"Chuẩn bị đàn.\nHỗ trợ học viên mới."} as Assignment;
 const b={...a,id:"b",centerId:"center-b",note:"Ghi chú riêng"};
 assert.equal(assignmentManagerNote(a,"center-a"),a.note);
 assert.equal(assignmentManagerNote(b,"center-b"),b.note);
 assert.equal(assignmentManagerNote(a,"center-b"),null);
 assert.equal(assignmentManagerNote(b,"center-a"),null);
 for(const note of [undefined,null,"","  \n  "])assert.equal(assignmentManagerNote({...a,note},"center-a"),null);
 assert.equal(assignmentManagerNote({...a,status:"CANCELLED"},"center-a"),null);
 assert.equal(assignmentManagerNote({...a,note:"Đ".repeat(500)},"center-a"),"Đ".repeat(500));
 assert.equal(assignmentManagerNote({...a,note:"Đã sửa"},"center-a"),"Đã sửa");
});

import {formatDurationMinutesVi,formatVnTime,formatVnWorkDate,monthToDateHoursSummary,buildHoursSessionCard} from "./tos-vnext-shift-view-model";
test("PAP-3179 formats VN times and 3g 30p durations; distinguishes scheduled, raw/adjusted, and payable windows",()=>{
 assert.equal(formatDurationMinutesVi(180),"3g 00p");
 assert.equal(formatDurationMinutesVi(210),"3g 30p");
 assert.equal(formatDurationMinutesVi(45),"0g 45p");
 assert.equal(formatDurationMinutesVi(null),"—");
 assert.equal(formatVnTime("2026-12-17T11:10:53.384Z"),"18:10");
 assert.equal(formatVnWorkDate("2026-12-17"),"T5, 17/12");

 const rounded:TimekeepingSession={
  id:"s1",centerId:"c1",assignmentId:"a1",workDate:"2026-12-17",status:"CLOSED",
  checkInAt:"2026-12-17T10:34:00.000Z",checkOutAt:"2026-12-17T13:52:00.000Z",
  effective:{checkInAt:"2026-12-17T10:34:00.000Z",checkOutAt:"2026-12-17T13:52:00.000Z",durationSeconds:11880},
  corrected:false,
  assignmentSummary:{displayLabel:"Ca Tối",startLocalTime:"17:30",endLocalTime:"21:00",coverageMode:"FULL_SHIFT",roleLabels:["Giáo viên"]},
  payroll:{status:"READY",payableStartAt:"2026-12-17T10:45:00.000Z",payableEndAt:"2026-12-17T13:45:00.000Z",payableMinutes:180,adjustmentNote:"Vào trễ 4p → tính từ 17:45 · Ra sớm 8p → tính đến 20:45"},
 };
 const adjusted:TimekeepingSession={
  id:"s2",centerId:"c1",assignmentId:"a2",workDate:"2026-12-16",status:"CLOSED",
  checkInAt:"2026-12-16T01:12:00.000Z",checkOutAt:"2026-12-16T04:55:00.000Z",
  effective:{checkInAt:"2026-12-16T01:00:00.000Z",checkOutAt:"2026-12-16T05:00:00.000Z",durationSeconds:14400},
  corrected:true,
  assignmentSummary:{displayLabel:"Ca Sáng",startLocalTime:"08:00",endLocalTime:"12:00",coverageMode:"FULL_SHIFT",roleLabels:["Tiếp tân"]},
  payroll:{status:"READY",payableStartAt:"2026-12-16T01:00:00.000Z",payableEndAt:"2026-12-16T05:00:00.000Z",payableMinutes:240,adjustmentNote:null},
 };
 const card1=buildHoursSessionCard(rounded,[]);
 assert.equal(card1.dateLabel,"T5, 17/12");
 assert.equal(card1.scheduledRange,"17:30 – 21:00");
 assert.equal(card1.effectiveClockRange,"17:34 – 20:52");
 assert.equal(card1.payableRange,"17:45 – 20:45");
 assert.equal(card1.payableMinutes,180);
 assert.equal(card1.rawClockRange,null);
 assert.equal(card1.showActualDiff,true);
 assert.equal(card1.adjustmentNote,"Vào trễ 4p → tính từ 17:45 · Ra sớm 8p → tính đến 20:45");

 const card2=buildHoursSessionCard(adjusted,[]);
 assert.equal(card2.effectiveClockRange,"08:00 – 12:00");
 assert.equal(card2.rawClockRange,"08:12 – 11:55");
 assert.equal(card2.showActualDiff,false);
 assert.equal(card2.adjustmentNote,null);

 const summary=monthToDateHoursSummary([rounded,adjusted],"2026-12-17");
 assert.equal(summary.payableMinutes,420);
 assert.equal(summary.actualMinutes,438);
 assert.equal(summary.readyCount,2);
 assert.equal(summary.openCount,0);
 assert.equal(summary.pendingCount,0);
 assert.equal(summary.hasPayableGap,false);
});

import {previousMonthKey,shiftMonthRange,monthHoursSummary} from "./tos-vnext-shift-view-model";
test("PAP-3259 month picker handles year boundaries, leap years, future cap, and exact month filtering",()=>{
 assert.equal(previousMonthKey("2027-01"),"2026-12");
 assert.equal(previousMonthKey("2026-03"),"2026-02");
 assert.deepEqual(shiftMonthRange("2027-01","2027-01-02"),{monthKey:"2027-01",startDate:"2027-01-01",endDate:"2027-01-02",label:"Tháng 01/2027",isCurrent:true});
 assert.deepEqual(shiftMonthRange("2026-12","2027-01-02"),{monthKey:"2026-12",startDate:"2026-12-01",endDate:"2026-12-31",label:"Tháng 12/2026",isCurrent:false});
 assert.equal(shiftMonthRange("2024-02","2027-01-02").endDate,"2024-02-29");
 assert.equal(shiftMonthRange("2026-02","2027-01-02").endDate,"2026-02-28");
 assert.equal(shiftMonthRange("2027-08","2027-01-02").monthKey,"2027-01");

 const decRow:TimekeepingSession={
  id:"d1",centerId:"c1",assignmentId:"a1",workDate:"2026-12-17",status:"CLOSED",
  checkInAt:"2026-12-17T10:30:00.000Z",checkOutAt:"2026-12-17T13:30:00.000Z",
  effective:{checkInAt:"2026-12-17T10:30:00.000Z",checkOutAt:"2026-12-17T13:30:00.000Z",durationSeconds:10800},
  payroll:{status:"READY",payableStartAt:"2026-12-17T10:30:00.000Z",payableEndAt:"2026-12-17T13:30:00.000Z",payableMinutes:180},
 };
 const janRow:TimekeepingSession={...decRow,id:"j1",workDate:"2027-01-02",payroll:{...decRow.payroll!,payableMinutes:60},effective:{...decRow.effective!,durationSeconds:3600}};
 const decSummary=monthHoursSummary([decRow,janRow],"2026-12","2027-01-02");
 assert.equal(decSummary.rows?.length,1);
 assert.equal(decSummary.payableMinutes,180);
 assert.equal(decSummary.actualMinutes,180);
 const janSummary=monthHoursSummary([decRow,janRow],"2027-01","2027-01-02");
 assert.equal(janSummary.rows?.length,1);
 assert.equal(janSummary.payableMinutes,60);
});

import {computeExtraTimeEligibility,extraTimeStatusMeta} from "./tos-vnext-shift-view-model";
test("PAP-3263 computes exact pre/post-shift extra-time intervals and blocks invalid/covered/open cases",()=>{
 const asg={id:"a-eve",centerId:"c1",workDate:"2026-12-17",status:"ACTIVE",effectiveStartLocal:"17:30",effectiveEndLocal:"21:00",shift:{code:"EVE",displayLabel:"Ca Tối",startLocalTime:"17:30",endLocalTime:"21:00"}} as Assignment;
 const both:TimekeepingSession={
  id:"s-both",centerId:"c1",assignmentId:"a-eve",workDate:"2026-12-17",status:"CLOSED",
  checkInAt:"2026-12-17T10:10:00.000Z",checkOutAt:"2026-12-17T14:25:00.000Z",
  effective:{checkInAt:"2026-12-17T10:10:00.000Z",checkOutAt:"2026-12-17T14:25:00.000Z",durationSeconds:15300},
 };
 const res=computeExtraTimeEligibility(both,[asg],[]);
 assert.equal(res.eligible,true);
 assert.equal(res.intervals.length,2);
 assert.deepEqual(res.intervals.map(x=>[x.kind,x.startTime,x.endTime,x.durationMinutes]),[
  ["BEFORE_SHIFT","17:10","17:30",20],
  ["AFTER_SHIFT","21:00","21:25",25],
 ]);
 // Subtract an already-PENDING pre-shift request -> only AFTER_SHIFT remains.
 const filtered=computeExtraTimeEligibility(both,[asg],[{assignmentId:"a-eve",workDate:"2026-12-17",status:"PENDING",startAt:"2026-12-17T10:10:00.000Z",endAt:"2026-12-17T10:30:00.000Z"}]);
 assert.equal(filtered.intervals.length,1);
 assert.equal(filtered.intervals[0]!.kind,"AFTER_SHIFT");
 // Open session rejected with clear reason
 assert.equal(computeExtraTimeEligibility({...both,status:"OPEN",checkOutAt:null},[asg],[]).eligible,false);
 // Unscheduled session rejected with clear reason
 assert.equal(computeExtraTimeEligibility({...both,assignmentId:null},[asg],[]).eligible,false);
 // Inside shift window rejected with clear reason
 const inside={...both,checkInAt:"2026-12-17T10:35:00.000Z",checkOutAt:"2026-12-17T13:55:00.000Z",effective:{checkInAt:"2026-12-17T10:35:00.000Z",checkOutAt:"2026-12-17T13:55:00.000Z",durationSeconds:12000}};
 assert.equal(computeExtraTimeEligibility(inside,[asg],[]).eligible,false);
 // Partial approval status label
 assert.equal(extraTimeStatusMeta({status:"APPROVED",startAt:"2026-12-17T14:00:00.000Z",endAt:"2026-12-17T14:25:00.000Z",review:{approvedStartAt:"2026-12-17T14:00:00.000Z",approvedEndAt:"2026-12-17T14:20:00.000Z",reason:"Duyệt 20p"}}).label,"Đã duyệt một phần");
 assert.equal(extraTimeStatusMeta({status:"APPROVED",startAt:"2026-12-17T14:00:00.000Z",endAt:"2026-12-17T14:25:00.000Z",review:{approvedStartAt:"2026-12-17T14:00:00.000Z",approvedEndAt:"2026-12-17T14:25:00.000Z",reason:"Duyệt đủ"}}).label,"Đã duyệt");
 // Pending reconciliation (e.g. cancelled assignment) blocks upfront with clear Vietnamese reason
 const recon=computeExtraTimeEligibility({...both,payroll:{status:"PENDING_RECONCILIATION",payableStartAt:null,payableEndAt:null,payableMinutes:null}},[asg],[]);
 assert.equal(recon.eligible,false);
 assert.match(recon.reason??"",/đối soát/);
});

import {formatExtraTimeErrorVi} from "./tos-vnext-shift-view-model";
test("PAP-3263 translates Core extra-time conflict codes into plain Vietnamese",()=>{
 assert.match(formatExtraTimeErrorVi("PAYROLL_EXTRA_ASSIGNMENT_INVALID"),/bị hủy|không còn hiệu lực/);
 assert.match(formatExtraTimeErrorVi("PAYROLL_EXTRA_OVERLAPS_STANDARD_SHIFT"),/lấn vào giờ ca phân công/);
 assert.equal(formatExtraTimeErrorVi("Lỗi mạng tạm thời"),"Lỗi mạng tạm thời");
});
