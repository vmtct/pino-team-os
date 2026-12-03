import test from "node:test";
import assert from "node:assert/strict";
import {createStaffMissionCommandCandidate,type StaffMissionCommand} from "./staff-mission-command-candidate";
const id=(n:number)=>"01990000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),assignment=id(2),mission=id(3),staff=id(4),at="2026-11-29T00:00:00.000Z",key="staff-mission-key",base="learning/staff-mission-assignments";
const row={id:assignment,missionId:mission,missionCode:"TRAIN",missionName:"Training",plsValueSnapshot:60,status:"ASSIGNED",version:1,assignedAt:at,updatedAt:at,staffMemberId:staff,staffDisplayLabel:"Staff One",cancelWindowOpen:true};
const receipt={id:assignment,centerId:center,missionId:mission,staffMemberId:staff,missionVersion:3,plsValueSnapshot:60,assignedAt:at,missionCode:"TRAIN",missionName:"Training"};
const register:StaffMissionCommand={action:"REGISTER",centerId:center,missionId:mission,idempotencyKey:key};
const reopen:StaffMissionCommand={action:"REOPEN",centerId:center,assignmentId:assignment,expectedVersion:2,reason:"Correct evidence",idempotencyKey:key};
const event={id:id(8),assignmentId:assignment,version:3,action:"REOPEN",source:"BO",statusBefore:"COMPLETED",statusAfter:"ASSIGNED",reason:"Correct evidence",occurredAt:at};
const json=(data:unknown,status=200)=>Response.json({data},{status});
function fixture(...responses:(Response|Error)[]){
 const calls:{url:string;init?:RequestInit}[]=[];
 const run=createStaffMissionCommandCandidate(async(url,init)=>{
  calls.push({url:String(url),init});
  const r=responses.shift();if(!r||r instanceof Error)throw r??new Error("unexpected call");return r;
 });
 return {run,calls};
}
test("register exact receipt and fresh TOS projection, one POST with unchanged key",async()=>{
 const x=fixture(json(receipt),json({items:[row],nextCursor:null}));
 const r=await x.run(register);assert.equal(r.state,"verified");
 assert.equal(x.calls[0]?.url,"/api/tos-learning/"+base);
 assert.deepEqual(JSON.parse(String(x.calls[0]?.init?.body)),{centerId:center,missionId:mission});
 assert.equal(new Headers(x.calls[0]?.init?.headers).get("idempotency-key"),key);
 assert.equal(x.calls[1]?.init?.method,"GET");assert.equal(x.calls.length,2);
});
test("BO reopen verifies exact CAS detail and refuses changed projection",async()=>{
 const changed={...row,version:3,cancelWindowOpen:false};
 const x=fixture(json(event),json({items:[changed],nextCursor:null}));
 assert.equal((await x.run(reopen)).state,"verified");
 assert.equal(x.calls[1]?.url,"/api/bo/"+base+"/"+assignment+"?centerId="+center);
 const y=fixture(json(event),json({items:[{...changed,status:"COMPLETED",version:4}],nextCursor:null}));
 assert.equal((await y.run(reopen)).state,"receipt_only");assert.equal(y.calls.length,2);
});
test("failure and receipt-only do not automatically reissue mutation",async()=>{
 for(const [response,state] of [[json({},409),"conflict"],[json({},403),"denied"],[new Error("lost ACK"),"unverified"],[json({...receipt,missionId:id(99)}),"unverified"]] as const){
  const x=fixture(response);assert.equal((await x.run(register)).state,state);assert.equal(x.calls.length,1);
 }
 const x=fixture(json(receipt),new Error("refresh failed"));assert.equal((await x.run(register)).state,"receipt_only");assert.equal(x.calls.length,2);
});
test("single in-flight command, abort after receipt never reports verified",async()=>{
 let finish!:(r:Response)=>void;let count=0;
 const run=createStaffMissionCommandCandidate(async()=>{count++;return new Promise<Response>(resolve=>{finish=resolve;});});
 const ctrl=new AbortController(),first=run(register,ctrl.signal);
 assert.equal((await run(register)).state,"busy");ctrl.abort();finish(json(receipt));
 assert.equal((await first).state,"receipt_only");assert.equal(count,1);
});
test("invalid command does not issue network call; cancellation and completion exact transition",async()=>{
 const x=fixture();assert.equal((await x.run({...register,idempotencyKey:"x"})).state,"invalid");assert.equal(x.calls.length,0);
 const c=fixture(json({...event,version:2,action:"CANCEL",source:"TOS",statusBefore:"ASSIGNED",statusAfter:"CANCELLED",reason:null}),json({items:[{...row,status:"CANCELLED",version:2,cancelWindowOpen:false}],nextCursor:null}));
 assert.equal((await c.run({action:"CANCEL",centerId:center,assignmentId:assignment,expectedVersion:1,idempotencyKey:key})).state,"verified");
 const b=fixture(json({...event,version:2,action:"COMPLETE",statusBefore:"ASSIGNED",statusAfter:"COMPLETED",reason:null}),json({items:[{...row,status:"COMPLETED",version:2,cancelWindowOpen:false}],nextCursor:null}));
 assert.equal((await b.run({action:"COMPLETE",centerId:center,assignmentId:assignment,expectedVersion:1,idempotencyKey:key})).state,"verified");
});
