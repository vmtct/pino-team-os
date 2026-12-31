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
 "duty/board":board,"duty/briefing/acknowledge":{},"schedule":[{...scope,id:"a",shiftTemplateId:"tpl",status:"ACTIVE",note:"BO"}],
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

import {confirmStation,reviewStation,stationMessage} from "./shift-lead-station";
test("station header verifies manual answers, scope, CAS, receipt and readback",async()=>{
 const f=fixture();try{
  const live=await loadLive(scope);assert.ok(live.assignment);
  const source={centerId:"c",workDate:scope.workDate,shiftTemplateId:live.assignment.shiftTemplateId};
  const check={itemId:"UNIFORM",label:"Uniform",kind:"ATTESTATION",status:"PENDING"};
  const fact={itemId:"STAFF",label:"Staff",kind:"FACT",status:"SATISFIED"};
  const snapshot={scope:source,phase:"OPEN",status:"PENDING_OPEN",stateVersion:0,configId:source.shiftTemplateId,configVersion:1,checks:[check,fact]};
  f.data["duty/station-shift"]=snapshot;
  const review=await reviewStation(live);
  await assert.rejects(confirmStation(live,review,["STAFF"],"x"),/PENDING/);
  await assert.rejects(confirmStation(live,review,[],"x"),/PENDING/);
  f.current.staffMemberId="different";
  await assert.rejects(confirmStation(live,review,["UNIFORM"],"x"),/SCOPE/);
  f.current.staffMemberId="s";
  assert.deepEqual(f.calls,[]);
  const previous=globalThis.fetch;let writes=0;
  globalThis.fetch=async(url,init)=>{
   if(!String(url).endsWith("/duty/station-shift")||init?.method!=="POST")return previous(url,init);
   const body=JSON.parse(String(init.body));
   assert.equal(new Headers(init.headers).get("idempotency-key"),"nonce");
   assert.deepEqual(body.checkedItemIds,["UNIFORM"]);assert.equal(body.expectedStateVersion,0);
   assert.equal(body.assignmentId,"a");assert.equal(body.sessionId,"t");assert.equal(body.expectedConfigVersion,1);
   writes++;
   return Response.json({data:{scope:source,phase:"OPEN",stateVersion:1,configId:source.shiftTemplateId,configVersion:1,id:"receipt"}});
  };
  await assert.rejects(confirmStation(live,review,["UNIFORM"],"nonce"),/READBACK/);
  f.data["duty/station-shift"]={...snapshot,phase:"CLOSE",status:"OPEN",stateVersion:1,checks:[fact]};
  assert.equal((await confirmStation(live,review,["UNIFORM"],"nonce")).phase,"CLOSE");
  assert.equal(writes,2);
  f.data["duty/station-shift"]={...snapshot,scope:{...source,centerId:"other"}};
  await assert.rejects(reviewStation(live),/SCOPE/);
  delete f.data["duty/station-shift"];
  await assert.rejects(reviewStation(live),e=>stationMessage(e).includes("chưa có quyền"));
 }finally{f.close()}
});
