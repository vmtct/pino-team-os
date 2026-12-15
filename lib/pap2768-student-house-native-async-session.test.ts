import test from "node:test";
import assert from "node:assert/strict";
import {createNativeAsyncGiftState,observeNativeAsyncGiftRead,advanceNativeAsyncGiftScene,beginNativeAsyncGift,settleNativeAsyncGiftAdmission,settleNativeAsyncGiftWorker,nativeAsyncGiftStationTurn} from "./pap2768-student-house-native-async-session";
import {GIFT_WEAR_SLOTS,type PublishedGiftItem,type GiftWearSlot} from "./pap2768-student-house-async-review";
import {giftIntent} from "./pap2768-student-house-gift";
import type {GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import type {RuntimeAsyncGiftSeed} from "./pap2768-student-house-runtime-async";
import type {RuntimeGiftRead} from "./pap2768-student-house-runtime-read";
import type {WearingMedia} from "./pap2768-student-house-wearing-projection";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const image={mimeType:"image/png" as const,bytesBase64:"AAAA"};
const item:PublishedGiftItem={itemId:id(5),displayName:"Unit test wings",revision:5,status:"PUBLISHED",checkInItem:true,type:"ACCESSORY",slot:"BACK",image,positionX:0,positionY:0,scale:1,rotationDegrees:null};
const worn:WearingMedia[]=(["HAIR","FACE","OUTFIT"] as const).map((slot,i)=>({itemId:id(20+i),slot,revision:3,status:"PUBLISHED",image,positionX:0,positionY:0,scale:1,rotationDegrees:null}));
const slots=Object.fromEntries(GIFT_WEAR_SLOTS.map(s=>[s,worn.find(i=>i.slot===s)?.itemId??null])) as Record<GiftWearSlot,string|null>;
const a:GiftRuntimeReviewAdmission={environment:"staging",actorId:id(1),centerId:id(2),fixtureStudentProfileId:id(3),visitId:id(4),authorizedCenterIds:[id(2)],canChoose:true};
const seed:RuntimeAsyncGiftSeed={actorId:a.actorId,centerId:a.centerId,visitId:a.visitId,studentProfileId:a.fixtureStudentProfileId,catalog:[item],owned:worn.map(i=>i.itemId),wearing:{selfId:id(6),version:1,slots},media:{base:image,items:[...worn,item]}};
const data={centerId:a.centerId,visitId:a.visitId,policyRef:"tvp2-house-ambient-"+a.centerId,items:[{itemId:item.itemId,displayName:item.displayName,image}]};
const read:RuntimeGiftRead={visit:{id:a.visitId,studentProfileId:a.fixtureStudentProfileId,displayName:"QA unit learner",checkedInAt:"2026-12-14T03:00:00.000Z",checkedOutAt:null,version:1},projection:{data}};
const closed:RuntimeGiftRead={visit:{...read.visit,checkedOutAt:"2026-12-14T04:00:00.000Z",version:2},projection:null};
const scope={centerId:a.centerId,authorizedCenterIds:[a.centerId],canChoose:true};
const start=()=>createNativeAsyncGiftState(a);
const seen=()=>observeNativeAsyncGiftRead(start(),a,read,seed);
const choice=()=>advanceNativeAsyncGiftScene(seen());
const pending=()=>{const s=choice();const i=giftIntent(nativeAsyncGiftStationTurn(s),scope,"SELECT",item.itemId)!;const p=beginNativeAsyncGift(s,a,read,seed,i);assert.ok(p.binding?.review.pending);return p};
const accepted=()=>{const s=pending();return settleNativeAsyncGiftAdmission(s,s.binding!.review.sequence,true)};
test("actual Visit arrival drives Hello then Choice; denied read cannot start",()=>{
 const initial=start();assert.equal(observeNativeAsyncGiftRead(initial,a,null,seed).binding,null);assert.equal(observeNativeAsyncGiftRead(initial,{...a,canChoose:false},read,seed).binding,null);
 const s=seen();assert.equal(s.binding?.review.phase,"HELLO");assert.equal(nativeAsyncGiftStationTurn(s),null);
 assert.equal(nativeAsyncGiftStationTurn(choice())?.items[0].itemId,item.itemId);
});
test("refresh preserves current phase and accepted job; no duplicate selection",()=>{
 const s=accepted();assert.equal(s.binding?.review.phase,"AMBIENT");
 assert.deepEqual(s.binding?.review.wearing,seed.wearing);
 const r=observeNativeAsyncGiftRead(s,a,read,seed);assert.equal(r.binding,s.binding);assert.equal(nativeAsyncGiftStationTurn(r),null);
 const c=settleNativeAsyncGiftWorker(r,r.binding!.review.sequence,true);assert.equal(c.binding?.review.wearing.slots.BACK,item.itemId);
 const again=observeNativeAsyncGiftRead(c,a,read,seed);assert.equal(again.binding,c.binding);assert.equal(nativeAsyncGiftStationTurn(again),null);
});
test("read loss cancels unaccepted intent and cannot falsely close or equip",()=>{
 const p=pending(),seq=p.binding!.review.sequence;const denied=observeNativeAsyncGiftRead(p,a,null,seed);
 assert.equal(denied.closed,false);assert.equal(denied.readable,false);assert.equal(denied.binding?.review.pending,null);assert.equal(nativeAsyncGiftStationTurn(denied),null);
 assert.equal(settleNativeAsyncGiftAdmission(denied,seq,true),denied);
 const r=observeNativeAsyncGiftRead(denied,a,read,seed);assert.equal(r.binding?.review.phase,"CHOICE");assert.equal(r.binding?.review.pending,null);assert.ok(nativeAsyncGiftStationTurn(r));
 assert.equal(settleNativeAsyncGiftAdmission(r,seq,true),r);
});
test("admitted job stays admitted across read loss, not re-exposed as new offer",()=>{
 const s=accepted(),denied=observeNativeAsyncGiftRead(s,a,null,null);
 assert.equal(denied.binding?.review.job?.status,"ACCEPTED");
 const c=settleNativeAsyncGiftWorker(denied,s.binding!.review.sequence,true);assert.equal(c.readable,false);assert.equal(c.binding?.review.wearing.version,2);
 const r=observeNativeAsyncGiftRead(c,a,read,seed);assert.equal(r.readable,true);assert.equal(r.binding?.review.phase,"AMBIENT");assert.equal(nativeAsyncGiftStationTurn(r),null);
});
test("verified physical checkout closes independently of missing Dressing/seed and stale open cannot resurrect",()=>{
 const s=accepted(),end=observeNativeAsyncGiftRead(s,a,closed,null);
 assert.equal(end.closed,true);assert.equal(end.binding?.review.phase,"FAREWELL");assert.equal(nativeAsyncGiftStationTurn(end),null);
 const done=advanceNativeAsyncGiftScene(end);const after=settleNativeAsyncGiftWorker(done,s.binding!.review.sequence,true);
 assert.equal(after.binding?.review.phase,"DONE");assert.equal(after.binding?.review.wearing.version,2);
 const replay=observeNativeAsyncGiftRead(after,a,read,seed);assert.equal(replay.closed,true);assert.equal(replay.readable,false);assert.equal(nativeAsyncGiftStationTurn(replay),null);
});
test("foreign actor, stale closure, changed Visit snapshot and changed media fail closed",()=>{
 const s=choice();
 for(const [auth,r,fixture] of [[{...a,actorId:id(99)},read,seed],[a,{...closed,visit:{...closed.visit,version:1}},null],[a,{...closed,visit:{...closed.visit,checkedOutAt:"2026-12-14T02:00:00Z"}},null],[a,{...read,visit:{...read.visit,version:2}},seed],[a,{...read,projection:{data:{...data,items:[]}}},seed],[a,read,{...seed,wearing:{...seed.wearing,version:2}}]] as const){
  const x=observeNativeAsyncGiftRead(s,auth,r,fixture);assert.equal(x.readable,false);assert.equal(x.closed,false);assert.equal(nativeAsyncGiftStationTurn(x),null);
 }
});
test("closed before first open must not allow a delayed open read",()=>{
 const x=observeNativeAsyncGiftRead(start(),a,closed,null);assert.equal(x.closed,true);assert.equal(x.binding,null);
 const r=observeNativeAsyncGiftRead(x,a,read,seed);assert.equal(r.closed,true);assert.equal(nativeAsyncGiftStationTurn(r),null);
});
test("only identical authoritative closure may restore hidden farewell after read loss",()=>{
 const end=observeNativeAsyncGiftRead(accepted(),a,closed,null);
 const lost=observeNativeAsyncGiftRead(end,a,null,null);
 assert.equal(lost.readable,false);
 const altered=observeNativeAsyncGiftRead(lost,a,{...closed,visit:{...closed.visit,version:3}},null);
 assert.equal(altered.readable,false);assert.equal(altered.closed,true);
 const exact=observeNativeAsyncGiftRead(altered,a,closed,null);
 assert.equal(exact.readable,true);assert.equal(exact.binding?.review.phase,"FAREWELL");
 assert.equal(advanceNativeAsyncGiftScene(exact).binding?.review.phase,"DONE");
});
