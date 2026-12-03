import test from "node:test";
import assert from "node:assert/strict";
import {staffMissionRequests,parseStaffMissionAssignment,parseStaffMissionCatalog,parseStaffMissionPage,parseStaffMissionEvent,toStaffAssignmentPresentation} from "./staff-mission-core-contract";
const id=(n:number)=>"01990000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),assignment=id(2),mission=id(3),staff=id(4),at="2026-11-29T00:00:00.000Z",key="staff-mission-key",base="learning/staff-mission-assignments";
const row={id:assignment,missionId:mission,missionCode:"TRAIN",missionName:"Training",plsValueSnapshot:60,status:"ASSIGNED",version:1,assignedAt:at,updatedAt:at,staffMemberId:staff,staffDisplayLabel:"Staff One",cancelWindowOpen:true};
test("exact Staff routes; no student or caller actor/source",()=>{
 assert.deepEqual(staffMissionRequests.tosRegister(center,mission,key),{method:"POST",path:base,body:{centerId:center,missionId:mission},idempotencyKey:key});
 assert.deepEqual(staffMissionRequests.boComplete(center,assignment,1,key),{method:"POST",path:base+"/"+assignment+"/complete",resource:{centerId:center},body:{expectedVersion:1},idempotencyKey:key});
 assert.deepEqual(staffMissionRequests.tosCancel(center,assignment,1,key).body,{centerId:center,expectedVersion:1});
 assert.deepEqual(staffMissionRequests.boReopen(center,assignment,2," Correct evidence ",key).body,{expectedVersion:2,reason:"Correct evidence"});
 assert.throws(()=>staffMissionRequests.boList(center,{limit:101}));assert.throws(()=>staffMissionRequests.tosRegister(center,mission,"x"));
 assert.throws(()=>staffMissionRequests.boReopen(center,assignment,2,"short",key));
});
test("exact projection; no Person or opaque display label; lifecycle preserved",()=>{
 const p=parseStaffMissionAssignment(row);assert.equal(p.plsValueSnapshot,60);
 assert.deepEqual(toStaffAssignmentPresentation(p),{category:"Staff Training",subject:{kind:"Staff",displayName:"Staff One"},status:"ASSIGNED",execution:"IN_PROGRESS"});
 const reopened=parseStaffMissionAssignment({...row,version:3,cancelWindowOpen:false});assert.equal(reopened.cancelWindowOpen,false);
 const completed=parseStaffMissionAssignment({...row,version:2,status:"COMPLETED",cancelWindowOpen:false});assert.equal(toStaffAssignmentPresentation(completed).execution,"COMPLETED");
 for(const bad of [{...row,personId:id(5)},{...row,staffDisplayLabel:staff},{...row,version:3},{...row,plsValueSnapshot:-1}])assert.throws(()=>parseStaffMissionAssignment(bad));
});
test("page ordering, exact detail and catalog READY not eligibility",()=>{
 assert.equal(parseStaffMissionPage({items:[row],nextCursor:assignment},parseStaffMissionAssignment,{limit:1}).nextCursor,assignment);
 assert.throws(()=>parseStaffMissionPage({items:[row,row],nextCursor:null},parseStaffMissionAssignment));
 assert.throws(()=>parseStaffMissionPage({items:[row],nextCursor:null},parseStaffMissionAssignment,{},id(99)));
 assert.throws(()=>parseStaffMissionPage({items:[row],nextCursor:id(99)},parseStaffMissionAssignment,{limit:1}));
 const catalog=parseStaffMissionCatalog({id:mission,code:"TRAIN",name:"Training",version:4,plsValue:90,reconciliation:"READY",prerequisiteMissionId:null});
 assert.equal(catalog.plsValue,90);assert.equal("eligible" in catalog,false);
});
test("exact transition response and CAS version",()=>{
 const event={id:id(8),assignmentId:assignment,version:3,action:"REOPEN",source:"BO",statusBefore:"COMPLETED",statusAfter:"ASSIGNED",reason:"Correct evidence",occurredAt:at};
 const input={assignmentId:assignment,action:"REOPEN" as const,expectedVersion:2,reason:"Correct evidence"};
 assert.equal(parseStaffMissionEvent(event,input).version,3);
 for(const bad of [{...event,assignmentId:id(9)},{...event,version:4},{...event,source:"TOS"},{...event,reason:"Wrong evidence"}])assert.throws(()=>parseStaffMissionEvent(bad,input));
});
