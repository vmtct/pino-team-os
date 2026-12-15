import test from "node:test";
import assert from "node:assert/strict";
import {createRuntimeGiftSession,observeRuntimeGiftVisit,unavailableRuntimeGiftRead,beginRuntimeGiftCommand,completeRuntimeGiftCommand,stationRuntimeGiftTurn,tvRuntimeGiftReceipt} from "./pap2768-student-house-runtime-session";
import {giftIntent} from "./pap2768-student-house-gift";
import type {GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import type {ReceptionDayVisit} from "./tos-reception-day-api";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const admission:GiftRuntimeReviewAdmission={environment:"staging",actorId:id(1),centerId:id(2),fixtureStudentProfileId:id(3),visitId:id(4),authorizedCenterIds:[id(2)],canChoose:true};
const visit:ReceptionDayVisit={id:id(4),studentProfileId:id(3),displayName:"QA learner",checkedInAt:"2026-12-14T03:00:00Z",checkedOutAt:null,version:1};
const item={itemId:id(5),displayName:"QA item",image:{mimeType:"image/png",bytesBase64:"AAAA"}};
const projection={data:{centerId:id(2),visitId:id(4),policyRef:"tvp2-house-ambient-"+id(2),items:[item]}};
const closed={...visit,version:2,checkedOutAt:"2026-12-14T03:30:00Z"};
const scope={centerId:id(2),authorizedCenterIds:[id(2)],canChoose:true};
const open=()=>observeRuntimeGiftVisit(createRuntimeGiftSession(admission),visit,projection);
const start=(s:ReturnType<typeof open>,action:"SELECT"|"SKIP"="SELECT")=>beginRuntimeGiftCommand(s,giftIntent(s.turn,scope,action,action==="SELECT"?item.itemId:null)!);
const viewer=(s:ReturnType<typeof open>)=>({canView:true,centerId:id(2),visitId:id(4),offerRevision:s.turn!.offerRevision});
test("no mock fallback before authorized real observation",()=>{
 const initial=createRuntimeGiftSession(admission);
 assert.equal(stationRuntimeGiftTurn(initial),null);
 assert.equal(stationRuntimeGiftTurn(observeRuntimeGiftVisit(initial,visit,null)),null);
 assert.equal(stationRuntimeGiftTurn(open())?.learnerName,"QA learner");
});
test("simulated completion is automatic contract outcome, one resolution per admitted Visit",()=>{
 const s=start(open());const done=completeRuntimeGiftCommand(s,s.sequence,visit,projection,"CONFIRM");
 assert.equal(tvRuntimeGiftReceipt(s,viewer(s)),null);
 assert.equal(tvRuntimeGiftReceipt(done,viewer(done))?.itemId,item.itemId);
 const refreshed=observeRuntimeGiftVisit(done,visit,projection);
 assert.equal(stationRuntimeGiftTurn(refreshed)?.status,"GRANTED");
 assert.equal(beginRuntimeGiftCommand(refreshed,s.pending!.intent),refreshed);
});
test("skip and zero offers resolve without receipt",()=>{
 const s=observeRuntimeGiftVisit(createRuntimeGiftSession(admission),visit,{data:{...projection.data,items:[]}});
 const p=start(s,"SKIP");const done=completeRuntimeGiftCommand(p,p.sequence,visit,{data:{...projection.data,items:[]}},"CONFIRM");
 assert.equal(done.turn?.status,"SKIPPED");assert.equal(tvRuntimeGiftReceipt(done,viewer(done)),null);
});
test("failure allows retry; stale completion cannot settle newer request",()=>{
 const s=start(open());const failed=completeRuntimeGiftCommand(s,s.sequence,visit,projection,"FAIL");
 assert.equal(failed.turn?.status,"OPEN");assert.equal(failed.pending,null);
 const retry=start(failed);assert.notEqual(retry.sequence,s.sequence);
 assert.equal(completeRuntimeGiftCommand(retry,s.sequence,visit,projection,"CONFIRM"),retry);
 assert.equal(completeRuntimeGiftCommand(retry,retry.sequence,visit,projection,"CONFIRM").turn?.status,"GRANTED");
});
test("checkout during pending closes regardless of Dressing availability and late results",()=>{
 const s=start(open());const done=observeRuntimeGiftVisit(s,closed,null);
 assert.equal(done.closed,true);assert.equal(done.pending,null);assert.equal(stationRuntimeGiftTurn(done),null);
 assert.equal(completeRuntimeGiftCommand(done,s.sequence,visit,projection,"CONFIRM"),done);
 assert.equal(observeRuntimeGiftVisit(done,visit,projection),done);
});
test("changed or missing reads cancel pending, hide UI and reject stale command",()=>{
 const s=start(open());const lost=unavailableRuntimeGiftRead(s);
 assert.equal(lost.pending,null);assert.equal(stationRuntimeGiftTurn(lost),null);
 assert.equal(completeRuntimeGiftCommand(lost,s.sequence,visit,projection,"CONFIRM"),lost);
 const changed=observeRuntimeGiftVisit(s,visit,{data:{...projection.data,items:[]}});
 assert.equal(changed.pending,null);assert.notEqual(changed.turn?.offerRevision,s.turn?.offerRevision);
 assert.equal(beginRuntimeGiftCommand(changed,s.pending!.intent),changed);
});
test("foreign Visit/Center and denied viewer never leak receipt",()=>{
 const s=start(open());const done=completeRuntimeGiftCommand(s,s.sequence,visit,projection,"CONFIRM");
 assert.equal(tvRuntimeGiftReceipt(done,{...viewer(done),canView:false}),null);
 assert.equal(tvRuntimeGiftReceipt(done,{...viewer(done),centerId:id(9)}),null);
 assert.equal(tvRuntimeGiftReceipt(done,{...viewer(done),visitId:id(9)}),null);
 assert.equal(stationRuntimeGiftTurn(observeRuntimeGiftVisit(done,{...visit,id:id(9)},projection)),null);
 assert.equal(observeRuntimeGiftVisit(done,{...closed,id:id(9)},null).closed,false);
});
test("read failure after resolution never permits a second simulated grant",()=>{
 const p=start(open());const done=completeRuntimeGiftCommand(p,p.sequence,visit,projection,"CONFIRM");
 const lost=unavailableRuntimeGiftRead(done);const again=observeRuntimeGiftVisit(lost,visit,projection);
 assert.equal(again.turn?.status,"GRANTED");assert.equal(beginRuntimeGiftCommand(again,p.pending!.intent),again);
});
