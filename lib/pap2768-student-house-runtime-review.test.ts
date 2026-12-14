import test from "node:test";
import assert from "node:assert/strict";
import {runtimeGiftReviewTurn,simulateRuntimeGiftReviewCommand,type GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import {giftIntent,confirmedGiftItem} from "./pap2768-student-house-gift";
import type {ReceptionDayVisit} from "./tos-reception-day-api";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const admission:GiftRuntimeReviewAdmission={environment:"staging",actorId:id(1),centerId:id(2),fixtureStudentProfileId:id(3),visitId:id(4),authorizedCenterIds:[id(2)],canChoose:true};
const visit:ReceptionDayVisit={id:id(4),studentProfileId:id(3),displayName:"QA learner",checkedInAt:"2026-12-14T03:00:00.000Z",checkedOutAt:null,version:1};
const item={itemId:id(5),displayName:"QA item",image:{mimeType:"image/png",bytesBase64:"AAAA"}};
const projection={data:{centerId:id(2),visitId:id(4),policyRef:"tvp2-house-ambient-"+id(2),items:[item]}};
const scope={centerId:id(2),authorizedCenterIds:[id(2)],canChoose:true};
test("real read projection supplies exact Visit and item, with zero-offer support",()=>{
 const turn=runtimeGiftReviewTurn(admission,visit,projection,1);
 assert.equal(turn?.visitId,visit.id);assert.equal(turn?.learnerName,visit.displayName);assert.deepEqual(turn?.items,[item]);
 assert.equal(runtimeGiftReviewTurn(admission,visit,{data:{...projection.data,items:[]}},1)?.items.length,0);
});
test("missing, malformed, or foreign read never falls back to a mock learner or item",()=>{
 for(const p of [null,{data:{...projection.data,centerId:id(6)}},{data:{...projection.data,visitId:id(6)}},{data:{...projection.data,items:[item,item]}}])assert.equal(runtimeGiftReviewTurn(admission,visit,p,1),null);
});
test("exact admitted QA learner, Center, actor and open Visit required",()=>{
 for(const a of [{...admission,authorizedCenterIds:[]},{...admission,canChoose:false},{...admission,actorId:"unknown"},{...admission,fixtureStudentProfileId:id(7)},{...admission,visitId:id(8)},{...admission,environment:"production"} as unknown as GiftRuntimeReviewAdmission])assert.equal(runtimeGiftReviewTurn(a,visit,projection,1),null);
 assert.equal(runtimeGiftReviewTurn(admission,{...visit,checkedOutAt:"2026-12-14T04:00:00Z"},projection,1),null);
});
test("select/skip only simulate the missing command, without changing input or granting ownership",()=>{
 const turn=runtimeGiftReviewTurn(admission,visit,projection,7)!;
 const intent=giftIntent(turn,scope,"SELECT",item.itemId)!;
 const result=simulateRuntimeGiftReviewCommand(admission,visit,projection,turn,intent)!;
 assert.equal(result.kind,"SIMULATED_REVIEW");assert.equal(confirmedGiftItem(result.turn)?.itemId,item.itemId);assert.equal(turn.status,"OPEN");
 const skip=giftIntent(turn,scope,"SKIP",null)!;
 assert.equal(simulateRuntimeGiftReviewCommand(admission,visit,projection,turn,skip)?.turn.status,"SKIPPED");
 assert.equal(simulateRuntimeGiftReviewCommand(admission,visit,projection,result.turn,skip),null);
});
test("stale intent, changed offer, closed Visit or mismatched scope cannot produce a review result",()=>{
 const turn=runtimeGiftReviewTurn(admission,visit,projection,7)!;
 const intent=giftIntent(turn,scope,"SELECT",item.itemId)!;
 for(const i of [{...intent,offerRevision:6},{...intent,visitId:id(8)},{...intent,centerId:id(9)},{...intent,itemId:id(10)}])assert.equal(simulateRuntimeGiftReviewCommand(admission,visit,projection,turn,i),null);
 assert.equal(simulateRuntimeGiftReviewCommand(admission,visit,{data:{...projection.data,items:[]}},turn,intent),null);
 assert.equal(simulateRuntimeGiftReviewCommand(admission,{...visit,checkedOutAt:"2026-12-14T04:00:00Z"},projection,turn,intent),null);
});
