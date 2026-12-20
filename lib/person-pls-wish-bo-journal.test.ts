import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parsePersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {prepareNativeWishAttempt} from "./person-pls-wish-bo-action-contract";
import {nativeReversalJournalKey,readNativeReversalSlot,reserveNativeReversalSlot,completeNativeReversalSlot} from "./person-pls-wish-bo-journal";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(4),event=id(1),actor=id(12),reason="QA correction",scope={actorId:actor,centerId:center,mode:"PERSON",epoch:3} as const;
const wire={eventId:event,personId:id(2),selfId:id(3),centerId:center,actorUserId:id(5),sourceType:"TIMEKEEPING_SESSION",sourceId:id(6),createdAt:"2026-11-30T00:00:00.000Z",count:1,unitCost:10,spent:10,balanceBefore:20,balanceAfter:10,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA Person",personGender:null,centerName:null,actorName:null,reversedByName:null,policyName:null,bannerName:null,outcomes:[{ordinal:1,item_id:id(10),item_revision:2,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:"QA Item",provenance:"WISH_DRAW"}]};
const parse=(extra:Record<string,unknown>={})=>parsePersonWishBoDetail({...wire,...extra},{centerId:center},event);
const original=parse(),reversal={status:"INVALIDATED",refundEventId:id(13),reversalDelta:10,reversedAt:"2026-11-30T00:01:00.000Z",reversedBy:actor,reversalReason:reason},reversed=parse(reversal);
const pending=prepareNativeWishAttempt(scope,original,reason,id(20),undefined),receipt={eventId:event,refundEventId:id(13),refund:10,reason,balanceBefore:-20,balanceAfter:-10,replayed:true},raw={receipt,readback:{...wire,...reversal}};
test("legacy and native occupy one actor slot, never parallel reservations",()=>{
 assert.equal(nativeReversalJournalKey(actor),"reverse:"+actor);
 const legacy=readFileSync(new URL("./pls-wish-invalidation-journal.ts",import.meta.url),"utf8");
 assert.ok(legacy.includes('key="reverse:"+actorId'));
 for(const old of [null,{}, {key:"legacy",body:{eventId:event}}, {...pending,domain:"OTHER"}]){
  assert.throws(()=>readNativeReversalSlot(scope,original,old));
  assert.throws(()=>reserveNativeReversalSlot(scope,original,old,pending));
  assert.throws(()=>completeNativeReversalSlot(scope,original,old,pending,raw));
 }
});
test("reserve is exact and idempotent; foreign pending is not overwritten",()=>{
 assert.equal(readNativeReversalSlot(scope,original,undefined),null);
 assert.deepEqual(reserveNativeReversalSlot(scope,original,undefined,pending),{write:true,attempt:pending});
 assert.deepEqual(reserveNativeReversalSlot(scope,original,pending,pending),{write:false,attempt:pending});
 const other=prepareNativeWishAttempt(scope,original,reason,id(21),undefined);
 assert.throws(()=>reserveNativeReversalSlot(scope,original,pending,other));
 assert.throws(()=>reserveNativeReversalSlot(scope,reversed,pending,pending));
 assert.throws(()=>readNativeReversalSlot(scope,parse({sourceId:id(99)}),pending));
});
test("completion cannot clear before an exact verified signed refund receipt",()=>{
 assert.equal(completeNativeReversalSlot(scope,original,pending,pending,raw).receipt.balanceAfter,-10);
 for(const r of [null,{...raw,receipt:{...receipt,refund:9}},{...raw,readback:{...raw.readback,refundEventId:id(99)}}])assert.throws(()=>completeNativeReversalSlot(scope,original,pending,pending,r));
 assert.throws(()=>completeNativeReversalSlot(scope,original,undefined,pending,raw));
});
test("recovered INVALIDATED event needs the exact replay receipt and fresh immutable readback",()=>{
 assert.deepEqual(readNativeReversalSlot(scope,reversed,pending),pending);
 assert.equal(completeNativeReversalSlot(scope,reversed,pending,pending,raw).readback.refundEventId,id(13));
 assert.throws(()=>completeNativeReversalSlot(scope,reversed,pending,pending,{...raw,receipt:{...receipt,replayed:false}}));
 assert.throws(()=>completeNativeReversalSlot(scope,parse({...reversal,refundEventId:id(99)}),pending,pending,raw));
 assert.throws(()=>completeNativeReversalSlot(scope,parse({...reversal,reversedBy:id(99)}),pending,pending,raw));
});
