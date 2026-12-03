import test from "node:test";
import assert from "node:assert/strict";
import {composeMissionSources} from "../app/bo/missions/assignment-source-candidate";
const id=(n:number)=>"01990000-0000-7000-8000-"+String(n).padStart(12,"0");
const actorId=id(1),centerId=id(2),signal=()=>new AbortController().signal;
const row={id:id(3),name:"Mission",code:"M",student:"Student",status:"Đang giao",executionStatus:"Đang thực hiện",executionVersion:1,context:null,center:centerId,assignedAt:"2026-12-03T00:00:00Z",cancelledAt:null,cancelledReason:null,createdAt:"—",createdBy:"—",updatedAt:"—",updatedBy:"—"};
function fixture(){
 let activeActor=actorId,activeCenter=centerId;const grants=new Set(["team.bo.access","student.mission_assignment.view","staff.mission_assignment.view"]),calls:string[]=[];
 let student={row,centerId,version:"1"},staff={row:{...row,id:id(4),student:"Staff",category:"Staff Training",executionVersion:null},centerId,version:"2"},during=()=>{};
 const c=composeMissionSources({actorId,centerId},{verify:async()=>({actorId:activeActor,centerId:activeCenter,authorize:p=>grants.has(p)}),
 student:{list:async()=>{calls.push("student-list");during();return {records:[student],total:1};},detail:async(i)=>{calls.push("student-detail");return student.row.id===i?student:null;}},
 staff:{list:async()=>{calls.push("staff-list");return {records:[staff],total:1};},detail:async(i)=>{calls.push("staff-detail");return staff.row.id===i?staff:null;}}});
 return {c,grants,calls,changeActor:(v:string)=>activeActor=v,changeCenter:(v:string)=>activeCenter=v,during:(f:()=>void)=>during=f,duplicate:()=>staff={...staff,row:{...staff.row,id:student.row.id}},foreign:()=>staff={...staff,centerId:id(99)}};
}
test("both source-specific grants yield one list, exact IDs and no inferred Student category",async()=>{
 const x=fixture();const page=await x.c.list(signal());assert.equal(page.total,2);assert.deepEqual(page.records.map(r=>[r.kind,r.category,r.record.row.id]),[["Student",null,id(3)],["Staff","Staff Training",id(4)]]);
 assert.equal((await x.c.detail(id(4),signal()))?.kind,"Staff");assert.equal((await x.c.detail(id(3),signal()))?.kind,"Student");assert.equal(await x.c.detail(id(8),signal()),null);
});
test("Staff-only and Student-only never call unauthorized source; shell alone is denied",async()=>{
 const x=fixture();x.grants.delete("student.mission_assignment.view");assert.equal((await x.c.list(signal())).total,1);await x.c.detail(id(3),signal());assert.deepEqual(x.calls,["staff-list","staff-detail"]);
 x.grants.add("student.mission_assignment.view");x.grants.delete("staff.mission_assignment.view");assert.equal((await x.c.list(signal())).total,1);assert.equal(x.calls.at(-1),"student-list");x.grants.delete("student.mission_assignment.view");await assert.rejects(()=>x.c.list(signal()));assert.equal(x.calls.length,3);
});
test("scope changes and grant revocation discard mixed results; no fetch on wrong actor",async()=>{
 const x=fixture();x.during(()=>x.grants.delete("staff.mission_assignment.view"));await assert.rejects(()=>x.c.list(signal()));const n=x.calls.length;x.changeActor(id(99));await assert.rejects(()=>x.c.list(signal()));assert.equal(x.calls.length,n);
 x.changeActor(actorId);x.changeCenter(id(99));await assert.rejects(()=>x.c.detail(id(3),signal()));assert.equal(x.calls.length,n);
});
test("collision or foreign Center fails closed instead of fallback",async()=>{
 const x=fixture();x.duplicate();await assert.rejects(()=>x.c.list(signal()));await assert.rejects(()=>x.c.detail(id(3),signal()));const y=fixture();y.foreign();await assert.rejects(()=>y.c.list(signal()));await assert.rejects(()=>y.c.detail(id(4),signal()));
});
