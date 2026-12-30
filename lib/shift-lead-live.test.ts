import test from "node:test";
import assert from "node:assert/strict";
import {loadLive,submitDuty} from "./shift-lead-live";
const scope={centerId:"c",userId:"u",staffMemberId:"s",sessionId:"t",assignmentId:"a",workDate:"2026-12-29",handoffReady:true,handoffRecorded:false};
function fixture(){
 const calls:string[]=[];
 const briefing={...scope,briefingRef:"b",revision:"1",items:[]};
 const h:{ready:boolean;eligible:boolean;receipt:null|{sessionId:string;note:string}}={ready:true,eligible:true,receipt:null};
 const current={...scope,id:"t",status:"OPEN"};
 const board={...scope,timekeepingSession:current,briefing,acknowledgement:null,duties:[],gate:{allowed:true,blockers:[],unavailableSources:[]}};
 const data:Record<string,unknown>={
 "context":{...scope,founderMode:false,centers:[{id:"c"}]},"timekeeping/current":current,"duty/leader-handoff":h,
 "duty/board":board,"duty/briefing/acknowledge":{},"schedule":[{...scope,id:"a",status:"ACTIVE",note:"BO"}],
 "classroom/day":{centerId:"c",localDate:scope.workDate,occurrences:[],suppressed:[],diagnostics:[]},
 "arrival-desk":{centerId:"c",localDate:scope.workDate,timeZone:"Asia/Ho_Chi_Minh",dayVisitsComplete:true,window:{startsAt:"2026-12-29T00:00:00Z",endsAt:"2026-12-29T16:00:00Z"},learners:[],sessions:[],dayVisits:[]}};
 const old=globalThis.fetch;
 globalThis.fetch=async(input,init)=>{
 const key=String(input).split("?")[0].split("/").slice(3).join("/");
 if(init?.method==="POST")calls.push(key);
 return Response.json({data:data[key]},{status:key in data?200:403});
 };
 return {calls,h,current,data,close:()=>{globalThis.fetch=old}};
}
test("live shift reads the exact assignment and distinguishes empty days from unavailable sources",async()=>{
 const f=fixture();try{
 const d=await loadLive(scope);assert.equal(d.assignment?.note,"BO");assert.ok(d.classes);assert.ok(d.reception);
 delete f.data["arrival-desk"];f.data["classroom/day"]={centerId:"other",localDate:scope.workDate};
 const partial=await loadLive(scope);assert.equal(partial.reception,null);assert.equal(partial.classes,null);
 assert.equal(f.calls.length,0);
 }finally{f.close()}
});
test("shift replacement rejects commands before POST",async()=>{
 const f=fixture();try{const d=await loadLive(scope);f.current.id="new";
 await assert.rejects(submitDuty(d,"ack",""));await assert.rejects(submitDuty(d,"handoff","abc"));assert.deepEqual(f.calls,[]);
 }finally{f.close()}
});
test("handoff refuses duplicate, short note and blocked duty; briefing and valid handoff post once",async()=>{
 const f=fixture();try{const d=await loadLive(scope);
 await assert.rejects(submitDuty(d,"handoff","a"));
 f.h.ready=false;await assert.rejects(submitDuty(d,"handoff","abc"));f.h.ready=true;
 await submitDuty(d,"ack","");await submitDuty(d,"handoff","abc");
 f.h.receipt={sessionId:"t",note:"abc"};await assert.rejects(submitDuty(d,"handoff","abc"));
 assert.deepEqual(f.calls,["duty/briefing/acknowledge","duty/leader-handoff"]);
 }finally{f.close()}
});

test("changed staff on an otherwise matching session prevents both writes",async()=>{
 const f=fixture();try{
  const live=await loadLive(scope);f.current.staffMemberId="other";
  await assert.rejects(submitDuty(live,"ack",""),/SCOPE/);
  await assert.rejects(submitDuty(live,"handoff","Ghi chú"),/SCOPE/);
  assert.deepEqual(f.calls,[]);
 }finally{f.close()}
});
