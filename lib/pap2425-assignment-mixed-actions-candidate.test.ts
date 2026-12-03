import test from "node:test";
import assert from "node:assert/strict";
import {bindMixedMissionCandidate} from "../app/bo/missions/assignment-mixed-adapter-candidate";
import {bindMixedMissionActions} from "../app/bo/missions/assignment-mixed-actions-candidate";
import type {SurfaceSession} from "./workspace-adapters/session";
const id=(n:number)=>"01990000-0000-7000-8000-"+String(n).padStart(12,"0");
const actorId=id(1),centerId=id(2),studentId=id(3),staffId=id(4),at="2026-12-03T00:00:00.000Z";
const student={id:studentId,centerId,studentId:id(5),missionId:id(6),missionCodeSnapshot:"STUDENT",missionNameSnapshot:"Student Mission",contextKey:"",contextLabel:null,status:"ASSIGNED",assignedAt:at,updatedAt:at,assignedByUserId:actorId,updatedByUserId:actorId,cancelledAt:null,cancelledReason:null,version:1};
const staff={id:staffId,missionId:id(7),missionCode:"TRAIN",missionName:"Training",plsValueSnapshot:60,status:"ASSIGNED",version:1,assignedAt:at,updatedAt:at,staffMemberId:id(8),staffDisplayLabel:"Staff One",cancelWindowOpen:true};
function fixture(){
 const grants=new Set(["team.bo.access","student.mission_assignment.view","student.mission_assignment.manage","staff.mission_assignment.view","staff.mission_assignment.complete","staff.mission_assignment.reopen"]),calls:{method:string;path:string;key:string|null}[]=[];
 let row={...staff},pending:unknown=null,lost=false,actor=actorId;
 const scope={surface:"BO" as const,centerId},context={...scope,authorize:(p:string)=>grants.has(p)},principal=()=>({userId:actor,permissionKeys:[...grants]});
 const journal={read:async()=>pending,reserve:async(a:unknown)=>{if(pending!==null)return false;pending=a;return true;},complete:async(a:unknown)=>{assert.deepEqual(a,pending);pending=null;}};
 const transport:typeof fetch=async(input,init)=>{
  const u=new URL(String(input),"https://bo.staging.pinohouse.art"),method=init?.method??"GET";calls.push({method,path:u.pathname,key:new Headers(init?.headers).get("idempotency-key")});
  const s="/api/bo/learning/mission-assignments",t="/api/bo/learning/staff-mission-assignments";
  if(method==="POST"){
   assert.equal(u.pathname,t+"/"+staffId+"/complete");
   assert.deepEqual(JSON.parse(String(init?.body)),{centerId,expectedVersion:1});
   row={...row,status:"COMPLETED",version:2,cancelWindowOpen:false};
   if(lost)throw Error("lost");
   return Response.json({data:{id:id(9),assignmentId:staffId,version:2,action:"COMPLETE",source:"BO",statusBefore:"ASSIGNED",statusAfter:"COMPLETED",reason:null,occurredAt:at}});
  }
  assert.equal(u.searchParams.get("centerId"),centerId);
  if(u.pathname===t||u.pathname===t+"/"+staffId)return Response.json({data:{items:[row],nextCursor:null}});
  if(u.pathname.startsWith(t+"/"))return new Response(null,{status:404});
  if(u.pathname===s)return Response.json({data:[student]});
  if(u.pathname===s+"/"+studentId)return Response.json({data:student});
  if(u.pathname===s+"/"+studentId+"/execution")return Response.json({data:{assignmentId:studentId,centerId,assignmentStatus:"ASSIGNED",executionStatus:"COMPLETED",executionVersion:1,updatedAt:at,updatedByUserId:actorId}});
  if(u.pathname==="/api/bo/learners")return Response.json({data:[{id:student.studentId,displayName:"Student One"}]});
  return new Response(null,{status:404});
 };
 const session:SurfaceSession={scope,context,transport,refresh:async()=>principal(),json:async()=>null,origin:"https://bo.staging.pinohouse.art",get principal(){return principal();},revoke:()=>grants.clear(),dispose:()=>grants.clear()};
 return {session,grants,calls,journal,lose:(v:boolean)=>lost=v,actor:(v:string)=>actor=v};
}
const signal=()=>new AbortController().signal;
test("native adapter source admission controls Staff actions and Student history without permission alias",async()=>{
 const x=fixture(),a=await bindMixedMissionCandidate(x.session,signal()),c=bindMixedMissionActions(x.session,a,x.journal);
 assert.deepEqual(await c.inspect(studentId,signal()),{kind:"Student",diary:true,history:"student",studentReopen:true,staffComplete:false,staffReopen:false});
 assert.deepEqual(await c.inspect(staffId,signal()),{kind:"Staff",diary:false,history:"unavailable",studentReopen:false,staffComplete:true,staffReopen:false});
 await assert.rejects(()=>c.start(studentId,"COMPLETE",null,id(10),signal()));
 x.grants.delete("staff.mission_assignment.complete");assert.equal((await c.inspect(staffId,signal())).staffComplete,false);
 await assert.rejects(()=>c.start(staffId,"COMPLETE",null,id(10),signal()));assert.equal(x.calls.filter(v=>v.method==="POST").length,0);
});
test("fresh bound Staff detail then exact journal replay after lost committed response",async()=>{
 const x=fixture(),a=await bindMixedMissionCandidate(x.session,signal()),c=bindMixedMissionActions(x.session,a,x.journal);
 x.lose(true);assert.equal((await c.start(staffId,"COMPLETE",null,id(10),signal())).state,"unverified");
 const pending=await c.pending(signal());assert.ok(pending);assert.equal(pending.expectedVersion,1);
 x.lose(false);assert.equal((await c.reconcile(signal())).state,"verified");assert.equal(await c.pending(signal()),null);
 assert.deepEqual(x.calls.filter(v=>v.method==="POST").map(v=>v.key),Array(2).fill("bo-staff-mission-v1:"+id(10)));
 assert.equal((await c.inspect(staffId,signal())).staffReopen,true);
});
test("changed actor cannot issue action or read pending journal",async()=>{
 const x=fixture(),a=await bindMixedMissionCandidate(x.session,signal()),c=bindMixedMissionActions(x.session,a,x.journal);
 x.actor(id(99));await assert.rejects(()=>c.start(staffId,"COMPLETE",null,id(10),signal()));await assert.rejects(()=>c.pending(signal()));assert.equal(x.calls.length,0);
});

test("confirmation preserves shown CAS and retry refuses a changed journal key",async()=>{
 const x=fixture(),a=await bindMixedMissionCandidate(x.session,signal()),c=bindMixedMissionActions(x.session,a,x.journal);
 const target=await c.prepare(staffId,signal());assert.equal(target.version,1);assert.equal(target.kind,"Staff");
 await assert.rejects(()=>c.start(staffId,"COMPLETE",null,id(10),signal(),2));
 assert.equal(x.calls.filter(v=>v.method==="POST").length,0);assert.deepEqual(await c.journalState(signal()),{blocked:false,pending:null});
 x.lose(true);assert.equal((await c.start(staffId,"COMPLETE",null,id(10),signal(),1)).state,"unverified");
 const j=await c.journalState(signal());assert.equal(j.blocked,true);assert.ok(j.pending);
 await assert.rejects(()=>c.reconcile(signal(),{assignmentId:staffId,idempotencyKey:"bo-staff-mission-v1:"+id(99)}));assert.equal(x.calls.filter(v=>v.method==="POST").length,1);
 x.grants.delete("staff.mission_assignment.view");assert.deepEqual(await c.journalState(signal()),{blocked:true,pending:null});
});
