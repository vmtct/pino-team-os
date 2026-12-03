import test from "node:test";
import assert from "node:assert/strict";
import {bindMixedMissionCandidate,mixedMissionQuery} from "../app/bo/missions/assignment-mixed-adapter-candidate";
import {authorizedTabs} from "./workspace-schema";
import type {SurfaceSession} from "./workspace-adapters/session";
const id=(n:number)=>"01990000-0000-7000-8000-"+String(n).padStart(12,"0");
const actorId=id(1),centerId=id(2),studentId=id(3),staffId=id(4),at="2026-12-03T00:00:00.000Z";
const stu={id:studentId,centerId,studentId:id(5),missionId:id(6),missionCodeSnapshot:"STUDENT",missionNameSnapshot:"Student Mission",contextKey:"",contextLabel:null,status:"ASSIGNED",assignedAt:at,updatedAt:at,assignedByUserId:actorId,updatedByUserId:actorId,cancelledAt:null,cancelledReason:null,version:1};
const staff={id:staffId,missionId:id(7),missionCode:"TRAIN",missionName:"Training",plsValueSnapshot:60,status:"ASSIGNED",version:1,assignedAt:at,updatedAt:at,staffMemberId:id(8),staffDisplayLabel:"Staff One",cancelWindowOpen:true};
function fixture(){
 const grants=new Set(["team.bo.access","student.mission_assignment.view","staff.mission_assignment.view"]),calls:string[]=[];
 const scope={surface:"BO" as const,centerId},context={...scope,authorize:(p:string)=>grants.has(p)},principal=()=>({userId:actorId,permissionKeys:[...grants]});
 const transport:typeof fetch=async(input,init)=>{
  const u=new URL(String(input),"https://bo.staging.pinohouse.art");calls.push(u.pathname);assert.equal(u.searchParams.get("centerId"),centerId);assert.equal(init?.method??"GET","GET");
  const s="/api/bo/learning/mission-assignments",t="/api/bo/learning/staff-mission-assignments";
  if(u.pathname===t||u.pathname===t+"/"+staffId)return Response.json({data:{items:[staff],nextCursor:null}});
  if(u.pathname.startsWith(t+"/"))return new Response(null,{status:404});
  if(u.pathname===s)return Response.json({data:[stu]});
  if(u.pathname===s+"/"+studentId)return Response.json({data:stu});
  if(u.pathname===s+"/"+studentId+"/execution")return Response.json({data:{assignmentId:studentId,centerId,assignmentStatus:"ASSIGNED",executionStatus:"IN_PROGRESS",executionVersion:0,updatedAt:null,updatedByUserId:null}});
  if(u.pathname==="/api/bo/learners")return Response.json({data:[{id:stu.studentId,displayName:"Student One"}]});
  return new Response(null,{status:404});
 };
 const session:SurfaceSession={scope,context,transport,refresh:async()=>principal(),json:async()=>null,origin:"https://bo.staging.pinohouse.art",get principal(){return principal();},revoke:()=>grants.clear(),dispose:()=>grants.clear()};
 return {session,grants,calls};
}
const signal=()=>new AbortController().signal;
test("native bindSurface single Missions table/detail; Student tabs only for Student record, Staff never gets Student execution version",async()=>{
 const x=fixture(),a=await bindMixedMissionCandidate(x.session,signal());
 const result=await a.list(mixedMissionQuery,signal());assert.equal(result.total,2);
 assert.deepEqual(result.rows.map(r=>[r.id,r.category,r.subjectKind]),[[studentId,null,"Student"],[staffId,"Staff Training","Staff"]]);
 assert.equal(a.schema.key,"missions");assert.equal(a.schema.fields.some(f=>f.key==="subjectKind"),true);assert.ok(!a.schema.table.columns.some(c=>c.field==="subjectKind"));
 const s=(await a.detail(studentId,signal()))!,t=(await a.detail(staffId,signal()))!;
 assert.deepEqual(authorizedTabs(a.schema,a.context,s.row).map(t=>t.id),["overview","results","diary","history"]);
 assert.deepEqual(authorizedTabs(a.schema,a.context,t.row).map(t=>t.id),["overview","history"]);
 assert.equal(t.row.executionVersion,null);assert.equal(a.mutation,undefined);assert.equal(a.schema.table.inlineEdit.enabled,false);
});
test("Staff-only works with real Staff permission, no call to Student; shell-only denied",async()=>{
 const x=fixture();x.grants.delete("student.mission_assignment.view");const a=await bindMixedMissionCandidate(x.session,signal());
 assert.equal(a.schema.capabilities.read,"staff.mission_assignment.view");assert.equal((await a.list(mixedMissionQuery,signal())).total,1);
 assert.ok(x.calls.every(p=>p.includes("staff-mission-assignments")));
 x.grants.delete("staff.mission_assignment.view");await assert.rejects(()=>a.list(mixedMissionQuery,signal()));await assert.rejects(()=>bindMixedMissionCandidate(x.session,signal()));
});
test("Student-only preserves Student tabs, no Staff route; loss of selected grant fails closed",async()=>{
 const x=fixture();x.grants.delete("staff.mission_assignment.view");const a=await bindMixedMissionCandidate(x.session,signal());const p=await a.list(mixedMissionQuery,signal());assert.equal(p.total,1);assert.ok(x.calls.every(p=>!p.includes("staff-mission-assignments")));
 assert.deepEqual(authorizedTabs(a.schema,a.context,p.rows[0]!).map(t=>t.id),["overview","results","diary","history"]);
 x.grants.delete("student.mission_assignment.view");x.grants.add("staff.mission_assignment.view");await assert.rejects(()=>a.list(mixedMissionQuery,signal()));
});
