import test from "node:test";
import assert from "node:assert/strict";
import {createStaffTrainingMissionCommandCandidate} from "./tos-staff-training-mission-command-candidate";
import type {StaffTrainingAssignment} from "./tos-staff-training-mission-contract-candidate";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={actorId:id(1),centerId:id(2),staffMemberId:id(3)},at="2026-12-02T00:00:00.000Z";
const a:StaffTrainingAssignment={id:id(4),missionId:id(5),missionCode:"TRAIN",missionName:"Training",plsValueSnapshot:30,status:"ASSIGNED",version:1,assignedAt:at,updatedAt:at,staffMemberId:scope.staffMemberId,staffDisplayLabel:"QA",cancelWindowOpen:true};
const registration={id:a.id,centerId:scope.centerId,missionId:a.missionId,staffMemberId:a.staffMemberId,missionVersion:1,plsValueSnapshot:30,assignedAt:at,missionCode:a.missionCode,missionName:a.missionName};
const cancellation={id:id(6),assignmentId:a.id,version:2,action:"CANCEL",source:"TOS",statusBefore:"ASSIGNED",statusAfter:"CANCELLED",reason:null,occurredAt:at};
const cancelled={...a,status:"CANCELLED" as const,version:2,cancelWindowOpen:false};
const signal=()=>new AbortController().signal;
function host(){
 const calls:unknown[]=[];let raw:unknown=registration,detail=a,ambiguous=false;
 const c=createStaffTrainingMissionCommandCandidate(scope,{call:async r=>{calls.push(r);if(ambiguous)throw Error("ambiguous");return {status:200,body:{data:raw}};},detail:async()=>detail,verify:async()=>{}});
 return {c,calls,receipt:(r:unknown)=>{raw=r;},detail:(d:StaffTrainingAssignment)=>{detail=d;},ambiguous:(v:boolean)=>{ambiguous=v;}};
}
test("register and exact readback use no client Staff, Person or eligibility fields",async()=>{
 const h=host(),attempt=h.c.prepareRegister(a.missionId,id(20));assert.equal((await h.c.execute(attempt,signal())).assignment.id,a.id);
 assert.deepEqual(h.calls,[{method:"POST",path:"learning/staff-mission-assignments",body:{centerId:scope.centerId,missionId:a.missionId},idempotencyKey:attempt.key}]);
});
test("cancel needs canonical open window, exact CAS receipt and terminal readback",async()=>{
 const h=host();h.receipt(cancellation);h.detail(cancelled);
 assert.throws(()=>h.c.prepareCancel({...a,cancelWindowOpen:false},id(20)));
 const attempt=h.c.prepareCancel(a,id(21));assert.equal((await h.c.execute(attempt,signal())).assignment.status,"CANCELLED");
 assert.deepEqual(h.calls,[{method:"POST",path:"learning/staff-mission-assignments/"+a.id+"/cancel",body:{centerId:scope.centerId,expectedVersion:1},idempotencyKey:attempt.key}]);
 h.detail(a);await assert.rejects(h.c.execute(attempt,signal()));
});
test("ambiguous command is not retried automatically; explicit same attempt has exact key",async()=>{
 const h=host(),attempt=h.c.prepareRegister(a.missionId,id(22));h.ambiguous(true);await assert.rejects(h.c.execute(attempt,signal()),/ambiguous/);assert.equal(h.calls.length,1);
 h.ambiguous(false);await h.c.execute(attempt,signal());assert.deepEqual(h.calls[0],h.calls[1]);
});
test("scope drift, foreign receipt, forged attempt and altered snapshot fail closed",async()=>{
 const h=host(),attempt=h.c.prepareRegister(a.missionId,id(23));
 await assert.rejects(h.c.execute({...attempt,actorId:id(99)},signal()));assert.equal(h.calls.length,0);
 h.receipt({...registration,staffMemberId:id(99)});await assert.rejects(h.c.execute(attempt,signal()));
 h.receipt(registration);h.detail({...a,plsValueSnapshot:99});await assert.rejects(h.c.execute(attempt,signal()));
 let n=0;const c=createStaffTrainingMissionCommandCandidate(scope,{call:async()=>({status:200,body:{data:registration}}),detail:async()=>a,verify:async()=>{if(++n===2)throw Error("scope drift");}});
 await assert.rejects(c.execute(c.prepareRegister(a.missionId,id(24)),signal()),/scope drift/);
});
