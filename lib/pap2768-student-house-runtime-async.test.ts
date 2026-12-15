import test from "node:test";
import assert from "node:assert/strict";
import {bindRuntimeAsyncGift,beginBoundRuntimeAsyncGift,type RuntimeAsyncGiftSeed} from "./pap2768-student-house-runtime-async";
import {GIFT_WEAR_SLOTS,observeAsyncGiftArrival,advanceAsyncGiftScene,asyncGiftStationTurn,settleAsyncGiftAdmission,settleAsyncGiftWorker,observeAsyncGiftCheckout,type PublishedGiftItem,type GiftWearSlot} from "./pap2768-student-house-async-review";
import {giftIntent} from "./pap2768-student-house-gift";
import type {GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import type {RuntimeGiftRead} from "./pap2768-student-house-runtime-read";
import type {WearingMedia} from "./pap2768-student-house-wearing-projection";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const image={mimeType:"image/png" as const,bytesBase64:"AAAA"};
const item:PublishedGiftItem={itemId:id(5),displayName:"Unit-test accessory",revision:5,status:"PUBLISHED",checkInItem:true,type:"ACCESSORY",slot:"BACK",image,positionX:0,positionY:0,scale:1,rotationDegrees:null};
const worn:WearingMedia[]=(["HAIR","FACE","OUTFIT"] as const).map((slot,i)=>({itemId:id(20+i),slot,revision:3,status:"PUBLISHED",image,positionX:0,positionY:0,scale:1,rotationDegrees:null}));
const slots=Object.fromEntries(GIFT_WEAR_SLOTS.map(s=>[s,worn.find(i=>i.slot===s)?.itemId??null])) as Record<GiftWearSlot,string|null>;
const admission:GiftRuntimeReviewAdmission={environment:"staging",actorId:id(1),centerId:id(2),fixtureStudentProfileId:id(3),visitId:id(4),authorizedCenterIds:[id(2)],canChoose:true};
const seed:RuntimeAsyncGiftSeed={centerId:id(2),visitId:id(4),studentProfileId:id(3),actorId:id(1),catalog:[item],owned:worn.map(i=>i.itemId),wearing:{selfId:id(6),version:8,slots},media:{base:image,items:[...worn,item]}};
const nativeOffer={itemId:item.itemId,displayName:item.displayName,image:item.image};
const data={centerId:id(2),visitId:id(4),policyRef:"tvp2-house-ambient-"+id(2),items:[nativeOffer]};
const read:RuntimeGiftRead={visit:{id:id(4),studentProfileId:id(3),displayName:"QA unit learner",checkedInAt:"2026-12-14T03:00:00.000Z",checkedOutAt:null,version:1},projection:{data}};
const scope={centerId:id(2),authorizedCenterIds:[id(2)],canChoose:true};
const open=()=>{const b=bindRuntimeAsyncGift(admission,read,seed,1)!;assert.ok(b);return {...b,review:advanceAsyncGiftScene(observeAsyncGiftArrival(b.review))}};
const withItems=(items:unknown[])=>({...read,projection:{data:{...data,items}}});
test("native read binds exactly authorized Visit and published calibrated offer; source fixture unmodified",()=>{
 const s=open();assert.equal(s.review.phase,"CHOICE");assert.equal(s.review.fixture.learnerName,read.visit.displayName);assert.deepEqual(s.review.fixture.catalog,[item]);assert.deepEqual(s.review.wearing,seed.wearing);
 assert.notEqual(s.review.fixture.catalog,seed.catalog);
});
test("zero native offers never resurrect pinned inventory",()=>{
 const b=bindRuntimeAsyncGift(admission,withItems([]),seed,1)!;
 assert.equal(b.review.fixture.catalog.length,0);assert.equal(advanceAsyncGiftScene(observeAsyncGiftArrival(b.review)).phase,"AMBIENT");
});
test("missing and foreign reads, actor or fixture mismatch are not mock fallback",()=>{
 for(const r of [null,{...read,projection:null},{...read,projection:{data:{...data,centerId:id(99)}}},{...read,visit:{...read.visit,checkedOutAt:"2026-12-14T04:00:00Z"}},{...read,visit:{...read.visit,checkedInAt:"bad"}},{...read,visit:{...read.visit,studentProfileId:id(99)}}])assert.equal(bindRuntimeAsyncGift(admission,r,seed,1),null);
 for(const a of [{...admission,canChoose:false},{...admission,authorizedCenterIds:[]},{...admission,actorId:id(99)}])assert.equal(bindRuntimeAsyncGift(a,read,seed,1),null);
 for(const f of [{...seed,visitId:id(99)},{...seed,studentProfileId:id(99)},{...seed,centerId:id(99)}])assert.equal(bindRuntimeAsyncGift(admission,read,f,1),null);
});
test("projection must match verified metadata, image, rarity-independent calibration and ownership",()=>{
 for(const r of [withItems([{...nativeOffer,itemId:id(99)}]),withItems([{...nativeOffer,image:{...image,bytesBase64:"BBBB"}}]),withItems([nativeOffer,nativeOffer])])assert.equal(bindRuntimeAsyncGift(admission,r,seed,1),null);
 for(const f of [{...seed,catalog:[]},{...seed,catalog:[item,item]},{...seed,catalog:[{...item,scale:2}]},{...seed,catalog:[{...item,revision:6}]},{...seed,owned:[...seed.owned,item.itemId]},{...seed,media:{...seed.media,items:worn}},{...seed,media:{...seed.media,items:[item]}}])assert.equal(bindRuntimeAsyncGift(admission,read,f,1),null);
});
test("fresh exact read is required at command boundary; accepted async path has no early equip",()=>{
 const b=open(),intent=giftIntent(asyncGiftStationTurn(b.review),scope,"SELECT",item.itemId)!;
 const p=beginBoundRuntimeAsyncGift(b,admission,read,seed,intent)!;
 assert.equal(p.review.pending?.intent.itemId,item.itemId);assert.equal(p.review.job,null);
 const accepted=settleAsyncGiftAdmission(p.review,p.review.sequence,true);
 assert.equal(accepted.phase,"AMBIENT");assert.deepEqual(accepted.wearing,seed.wearing);
 const committed=settleAsyncGiftWorker(accepted,accepted.sequence,true);
 assert.equal(committed.wearing.slots.BACK,item.itemId);assert.equal(committed.wearing.version,9);assert.deepEqual(committed.owned,[...seed.owned,item.itemId]);
 assert.equal(beginBoundRuntimeAsyncGift({...b,review:accepted},admission,read,seed,intent),null);
});
test("changed Visit version, offer list, snapshot or closed phase rejects stale request",()=>{
 const b=open(),intent=giftIntent(asyncGiftStationTurn(b.review),scope,"SELECT",item.itemId)!;
 for(const r of [null,withItems([]),{...read,visit:{...read.visit,version:2}},{...read,visit:{...read.visit,checkedOutAt:"2026-12-14T04:00:00Z"}}])assert.equal(beginBoundRuntimeAsyncGift(b,admission,r,seed,intent),null);
 assert.equal(beginBoundRuntimeAsyncGift(b,admission,read,{...seed,wearing:{...seed.wearing,version:9}},intent),null);
 assert.equal(beginBoundRuntimeAsyncGift(b,admission,read,{...seed,media:{...seed.media,base:{...image,bytesBase64:"BBBB"}}},intent),null);
 assert.equal(beginBoundRuntimeAsyncGift(b,admission,read,{...seed,media:{...seed.media,items:[{...worn[0],revision:4},...worn.slice(1),item]}},intent),null);
 const changed={...item,revision:6};
 assert.equal(beginBoundRuntimeAsyncGift(b,admission,read,{...seed,catalog:[changed],media:{...seed.media,items:[...worn,changed]}},intent),null);
 assert.equal(beginBoundRuntimeAsyncGift({...b,review:observeAsyncGiftCheckout(b.review)},admission,read,seed,intent),null);
});
