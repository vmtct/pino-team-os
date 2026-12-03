import test from "node:test";
import assert from "node:assert/strict";
import {createBoStaffMissionActionController} from "../app/bo/missions/staff-assignment-action-candidate";
const id=(n:number)=>"01990000-0000-7000-8000-"+String(n).padStart(12,"0");
const actorId=id(1),centerId=id(2),assignment=id(3),mission=id(4),staff=id(5),at="2026-11-29T00:00:00.000Z";
const row={id:assignment,missionId:mission,missionCode:"TRAIN",missionName:"Training",plsValueSnapshot:60,status:"ASSIGNED" as const,version:1,assignedAt:at,updatedAt:at,staffMemberId:staff,staffDisplayLabel:"Staff One",cancelWindowOpen:true};
function fixture(){
 let pending:unknown=null,mode="verified",grant=new Set(["team.bo.access","staff.mission_assignment.view","staff.mission_assignment.complete","staff.mission_assignment.reopen"]),currentCenter=centerId;
 const calls:{url:string;method:string;key:string|null;body:unknown}[]=[];
 const journal={read:async()=>pending,reserve:async(a:unknown)=>{if(pending!==null)return false;pending=a;return true;},complete:async(a:unknown)=>{assert.deepEqual(a,pending);pending=null;}};
 const fetcher:typeof fetch=async(url,init)=>{
  const method=init?.method??"GET",key=new Headers(init?.headers).get("idempotency-key");calls.push({url:String(url),method,key,body:init?.body?JSON.parse(String(init.body)):null});
  if(mode==="lost")throw Error("network");
  const reopen=calls.filter(c=>c.method==="POST").at(-1)?.url.endsWith("/reopen")??false;
  if(method==="POST"){
   if(mode==="conflict")return new Response(null,{status:409});
   return Response.json({data:{id:id(6),assignmentId:assignment,version:reopen?3:2,action:reopen?"REOPEN":"COMPLETE",source:"BO",statusBefore:reopen?"COMPLETED":"ASSIGNED",statusAfter:reopen?"ASSIGNED":"COMPLETED",reason:reopen?"Correct evidence":null,occurredAt:at}});
  }
  if(mode==="receipt")return new Response(null,{status:503});
  return Response.json({data:{items:[{...row,status:reopen?"ASSIGNED":"COMPLETED",version:reopen?3:2,cancelWindowOpen:false,staffMemberId:mode==="wrong"?id(99):staff}],nextCursor:null}});
 };
 const make=(center=centerId)=>createBoStaffMissionActionController({actorId,centerId:center},{verify:async()=>({actorId,centerId:currentCenter,authorize:p=>grant.has(p)}),journal,fetcher});
 return {make,calls,stored:()=>pending,mode:(m:string)=>mode=m,grant,center:(v:string)=>currentCenter=v};
}
const signal=()=>new AbortController().signal;
test("complete and reopen exact BO commands; no optimistic clear",async()=>{
 const x=fixture(),c=x.make();assert.equal((await c.start("COMPLETE",row,null,id(7),signal())).state,"verified");assert.equal(x.stored(),null);
 assert.equal((await c.start("REOPEN",{...row,status:"COMPLETED",version:2,cancelWindowOpen:false}," Correct evidence ",id(8),signal())).state,"verified");
 assert.equal(x.stored(),null);assert.deepEqual(x.calls.filter(c=>c.method==="POST").map(c=>c.body),[{centerId,expectedVersion:1},{centerId,expectedVersion:2,reason:"Correct evidence"}]);
});
test("no Student grant alias; denied complete and bad status never reserve or send",async()=>{
 const x=fixture(),c=x.make();x.grant.delete("staff.mission_assignment.complete");x.grant.add("student.mission_assignment.manage");
 await assert.rejects(()=>c.start("COMPLETE",row,null,id(7),signal()));assert.equal(x.calls.length,0);assert.equal(x.stored(),null);
 await assert.rejects(()=>c.start("REOPEN",row,"Correct evidence",id(7),signal()));assert.equal(x.calls.length,0);
});
test("lost response retains exact key; no auto retry; explicit same-key replay",async()=>{
 const x=fixture(),c=x.make();x.mode("lost");assert.equal((await c.start("COMPLETE",row,null,id(7),signal())).state,"unverified");const a=await c.pending(signal());assert.ok(a);
 await assert.rejects(()=>c.start("COMPLETE",row,null,id(8),signal()));assert.equal(x.calls.length,1);
 x.mode("verified");assert.equal((await x.make().reconcile(a,signal())).state,"verified");assert.equal(x.stored(),null);
 assert.deepEqual(x.calls.filter(c=>c.method==="POST").map(c=>c.key),["bo-staff-mission-v1:"+id(7),"bo-staff-mission-v1:"+id(7)]);
});
test("receipt-only, conflict and identity mismatch retain custody; cross Center blocked",async()=>{
 const x=fixture(),c=x.make();x.mode("receipt");assert.equal((await c.start("COMPLETE",row,null,id(7),signal())).state,"receipt_only");const a=await c.pending(signal());assert.ok(a);
 x.center(id(10));await assert.rejects(()=>x.make(id(10)).reconcile(a,signal()));assert.equal(x.calls.length,2);x.center(centerId);
 x.mode("conflict");assert.equal((await c.reconcile(a,signal())).state,"conflict");assert.deepEqual(x.stored(),a);
 x.mode("wrong");await assert.rejects(()=>c.reconcile(a,signal()));assert.deepEqual(x.stored(),a);
 x.grant.delete("staff.mission_assignment.complete");const n=x.calls.length;await assert.rejects(()=>c.reconcile(a,signal()));assert.equal(x.calls.length,n);
});
