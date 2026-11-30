import assert from "node:assert/strict";
import {test} from "node:test";
import {verifyCameraCheckinReadiness,uniqueCameraAssignment} from "./workforce-camera-checkin-readiness";
import type {Assignment,StaffDutyBoard,TimekeepingSession,WorkforceContext,UnscheduledCheckInSelfState} from "./workforce-api";
const scope={centerId:"center",workDate:"2026-11-29",assignmentId:"assignment"};
function fixture(){
 const context={staffMemberId:"staff",founderMode:false,centers:[{id:scope.centerId}]} as WorkforceContext;
 const assignment={id:scope.assignmentId,centerId:scope.centerId,workDate:scope.workDate,status:"ACTIVE"} as Assignment;
 const board={staffMemberId:"staff",centerId:scope.centerId,workDate:scope.workDate,briefing:null,acknowledgement:null,gate:{action:"CHECK_IN",allowed:true}} as StaffDutyBoard;
 let schedule=[assignment];
 let current:TimekeepingSession|null=null;
 let eligibility:UnscheduledCheckInSelfState={kind:"ELIGIBLE_ASSIGNMENT",assignment};
 return {context,assignment,board,setSchedule:(rows:Assignment[])=>{schedule=rows},setCurrent:(value:TimekeepingSession|null)=>{current=value},setEligibility:(value:UnscheduledCheckInSelfState)=>{eligibility=value},api:{
  context:async()=>({data:context}),currentTimekeeping:async()=>({data:current}),
  checkInExceptionStatus:async()=>({data:eligibility}),dutyBoard:async()=>({data:board}),schedule:async()=>({data:schedule})
 }};
}
test("PAP-1431 fresh exact Staff assignment and allowed duty board; advisory briefing does not block",async()=>{await verifyCameraCheckinReadiness(scope,fixture().api)});
test("PAP-1431 multiple active assignments never silently choose first; scope drift denies",async()=>{
 const f=fixture(),other={...f.assignment,id:"second"};
 for(const rows of [[f.assignment,other],[other,f.assignment],[f.assignment,f.assignment],[],[other]]){f.setSchedule(rows);await assert.rejects(verifyCameraCheckinReadiness(scope,f.api),/ambiguous or changed/);}
 const filtered=[{...other,status:"CANCELLED"},{...other,centerId:"foreign"},{...other,workDate:"2026-11-30"},f.assignment];
 assert.equal(uniqueCameraAssignment(filtered,scope.centerId,scope.workDate),f.assignment);f.setSchedule(filtered);await verifyCameraCheckinReadiness(scope,f.api);
});
test("PAP-1431 founder, missing Staff or foreign center cannot use camera check-in",async()=>{
 for(const mutate of [(f:ReturnType<typeof fixture>)=>{f.context.founderMode=true},(f:ReturnType<typeof fixture>)=>{f.context.staffMemberId=null},(f:ReturnType<typeof fixture>)=>{f.context.centers=[]}]){
  const f=fixture();mutate(f);await assert.rejects(verifyCameraCheckinReadiness(scope,f.api),/Staff scope/);
 }
});
test("PAP-1431 stale schedule is insufficient and current session blocks another clock",async()=>{
 const f=fixture();f.setCurrent({id:"open"} as TimekeepingSession);await assert.rejects(verifyCameraCheckinReadiness(scope,f.api),/already open/);
 f.setCurrent(null);f.setEligibility({kind:"NO_ELIGIBLE_ASSIGNMENT",request:null});await assert.rejects(verifyCameraCheckinReadiness(scope,f.api),/eligible/);
});
test("PAP-1431 mismatched or cancelled eligible assignment and denied duty gate fail closed",async()=>{
 for(const mutate of [(f:ReturnType<typeof fixture>)=>{f.assignment.id="other"},(f:ReturnType<typeof fixture>)=>{f.assignment.workDate="2026-11-28"},(f:ReturnType<typeof fixture>)=>{f.assignment.status="CANCELLED"},(f:ReturnType<typeof fixture>)=>{f.board.staffMemberId="other"},(f:ReturnType<typeof fixture>)=>{f.board.gate.allowed=false}]){
  const f=fixture();mutate(f);await assert.rejects(verifyCameraCheckinReadiness(scope,f.api));
 }
});
