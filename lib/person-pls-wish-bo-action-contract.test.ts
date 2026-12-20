import test from "node:test";
import assert from "node:assert/strict";
import {parsePersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {prepareNativeWishAttempt,readNativeWishAttempt,verifyNativeWishCompletion,nativeWishRewardPin,verifyNativeWishRewardPin} from "./person-pls-wish-bo-action-contract";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const at="2026-11-30T00:00:00.000Z",center=id(4),event=id(1),actor=id(12),reason="QA correction";
const scope={actorId:actor,centerId:center,mode:"PERSON",epoch:3} as const;
const wire={eventId:event,personId:id(2),selfId:id(3),centerId:center,actorUserId:id(5),sourceType:"TIMEKEEPING_SESSION",sourceId:id(6),createdAt:at,count:1,unitCost:10,spent:10,balanceBefore:20,balanceAfter:10,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA Person",personGender:null,centerName:null,actorName:null,reversedByName:null,policyName:null,bannerName:null,outcomes:[{ordinal:1,item_id:id(10),item_revision:2,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:"QA Item",provenance:"WISH_DRAW"}]};
const parse=(extra:Record<string,unknown>={})=>parsePersonWishBoDetail({...wire,...extra},{centerId:center},event);
const original=parse(),reversal={status:"INVALIDATED",refundEventId:id(13),reversalDelta:10,reversedAt:"2026-11-30T00:01:00.000Z",reversedBy:actor,reversalReason:reason},reversed=parse(reversal);
const pending=prepareNativeWishAttempt(scope,original," "+reason+" ",id(20),undefined);
test("native attempt has independent key and exact actor/Person/source/Center identity",()=>{
 assert.equal(pending.key,"person-wish-reverse-v1:"+id(20));
 assert.equal(pending.personId,id(2));assert.equal(pending.sourceType,"TIMEKEEPING_SESSION");assert.equal(pending.sourceId,id(6));
 assert.equal(pending.reason,reason);assert.deepEqual(readNativeWishAttempt(scope,original,undefined,pending),pending);
 assert.equal(readNativeWishAttempt(scope,original,undefined,undefined),null);
 for(const legacy of [null,{},false,{key:"legacy"}]){
  assert.throws(()=>prepareNativeWishAttempt(scope,original,reason,id(20),legacy));
  assert.throws(()=>readNativeWishAttempt(scope,original,legacy,pending));
 }
 assert.throws(()=>prepareNativeWishAttempt(scope,reversed,reason,id(20),undefined));
});
test("pending recovery is exact and no cross actor or source fallback",()=>{
 assert.deepEqual(readNativeWishAttempt(scope,reversed,undefined,pending),pending);
 for(const change of [{sourceId:id(99)},{sourceType:"STUDENT_VISIT"},{personId:id(99)},{outcomes:[{...wire.outcomes[0],item_revision:3}]}]){
  assert.throws(()=>readNativeWishAttempt(scope,parse(change),undefined,pending));
 }
 for(const bad of [null,{}, {...pending,actorId:id(99)},{...pending,key:id(20)},{...pending,reason:" "+reason},{...pending,learnerId:id(2)}])assert.throws(()=>readNativeWishAttempt(scope,original,undefined,bad));
 assert.throws(()=>readNativeWishAttempt({...scope,actorId:id(99)},original,undefined,pending));
 assert.throws(()=>readNativeWishAttempt(scope,parse({...reversal,reversedBy:id(99)}),undefined,pending));
});
test("completion verifies actual signed refund and original immutable identity",()=>{
 const receipt={eventId:event,refundEventId:id(13),refund:10,reason,balanceBefore:-20,balanceAfter:-10,replayed:true},raw={receipt,readback:{...wire,...reversal}};
 assert.equal(verifyNativeWishCompletion(scope,original,pending,undefined,raw).receipt.balanceAfter,-10);
 for(const bad of [{...raw,receipt:{...receipt,refund:9}},{...raw,readback:{...raw.readback,reversedBy:id(99)}}])assert.throws(()=>verifyNativeWishCompletion(scope,original,pending,undefined,bad));
 assert.throws(()=>verifyNativeWishCompletion(scope,original,pending,{},raw));
});
test("preview pins historical revision and source, including after reversal",()=>{
 const target={itemId:id(10),revision:2},pin=nativeWishRewardPin(scope,original,1,target),raw={...target,rarity:5};
 assert.equal(verifyNativeWishRewardPin(pin,reversed,raw),raw);
 for(const t of [{...target,revision:3},{...target,itemId:id(99)}])assert.throws(()=>nativeWishRewardPin(scope,original,1,t));
 assert.throws(()=>nativeWishRewardPin(scope,original,2,target));
 assert.throws(()=>verifyNativeWishRewardPin(pin,parse({sourceId:id(99)}),raw));
 assert.throws(()=>verifyNativeWishRewardPin(pin,original,{...raw,rarity:4}));
});
