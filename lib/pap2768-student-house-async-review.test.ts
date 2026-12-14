import test from "node:test";
import assert from "node:assert/strict";
import {GIFT_WEAR_SLOTS,createAsyncGiftReview,observeAsyncGiftArrival,advanceAsyncGiftScene,asyncGiftStationTurn,asyncGiftTvOffers,beginAsyncGiftRequest,settleAsyncGiftAdmission,settleAsyncGiftWorker,observeAsyncGiftCheckout,asyncGiftAmbientWearing,type AsyncGiftFixture,type PublishedGiftItem,type GiftWearSlot} from "./pap2768-student-house-async-review";
import {giftIntent} from "./pap2768-student-house-gift";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
// Unit-test values only. Never used as Published inventory in a review build.
const item:PublishedGiftItem={itemId:id(5),displayName:"Unit test headwear",image:{mimeType:"image/png",bytesBase64:"AAAA"},revision:2,status:"PUBLISHED",checkInItem:true,type:"ACCESSORY",slot:"HEADWEAR",positionX:0,positionY:0,scale:1,rotationDegrees:null};
const slots=Object.fromEntries(GIFT_WEAR_SLOTS.map(s=>[s,s==="HEADWEAR"?id(6):s==="HAIR"?id(7):null])) as Record<GiftWearSlot,string|null>;
const f:AsyncGiftFixture={centerId:id(1),visitId:id(2),learnerName:"QA unit learner",offerRevision:4,catalog:[item],owned:[id(6),id(7)],wearing:{selfId:id(3),version:9,slots}};
const scope={centerId:f.centerId,authorizedCenterIds:[f.centerId],canChoose:true};
const choice=()=>advanceAsyncGiftScene(observeAsyncGiftArrival(createAsyncGiftReview(f)));
const request=(action:"SELECT"|"SKIP"="SELECT")=>{const s=choice();return beginAsyncGiftRequest(s,giftIntent(asyncGiftStationTurn(s),scope,action,action==="SELECT"?item.itemId:null)!);};
const admitted=()=>{const p=request();return settleAsyncGiftAdmission(p,p.sequence,true);};
test("published offers, exact scope and real item identity; zero offers bypass Dressing",()=>{
 const s=choice();assert.equal(s.phase,"CHOICE");assert.deepEqual(asyncGiftTvOffers(s).map(x=>x.itemId),[item.itemId]);
 const empty=advanceAsyncGiftScene(observeAsyncGiftArrival(createAsyncGiftReview({...f,catalog:[]})));
 assert.equal(empty.phase,"AMBIENT");assert.equal(asyncGiftStationTurn(empty),null);
});
test("accepted async gift closes both selection surfaces before worker completion",()=>{
 const s=admitted();assert.equal(s.phase,"AMBIENT");assert.equal(s.job?.status,"ACCEPTED");
 assert.equal(asyncGiftStationTurn(s),null);assert.deepEqual(asyncGiftTvOffers(s),[]);
 assert.deepEqual(s.owned,f.owned);assert.deepEqual(asyncGiftAmbientWearing(s),f.wearing);
});
test("worker commits ownership and only the target Wearing slot together",()=>{
 const s=admitted(),n=settleAsyncGiftWorker(s,s.sequence,true);
 assert.equal(n.phase,"AMBIENT");assert.equal(n.job?.status,"COMMITTED");assert.deepEqual(n.owned,[...f.owned,item.itemId]);
 assert.equal(n.wearing.version,10);assert.deepEqual(n.wearing.slots,{...slots,HEADWEAR:item.itemId});assert.equal(n.wearing.slots.HAIR,id(7));
 assert.equal(settleAsyncGiftWorker(n,n.sequence,true),n);
});
test("failed acceptance can retry; accepted job failure never reopens choice or partly grants",()=>{
 const p=request(),denied=settleAsyncGiftAdmission(p,p.sequence,false);
 assert.equal(denied.phase,"CHOICE");assert.equal(denied.pending,null);assert.ok(asyncGiftStationTurn(denied));
 const s=admitted(),failed=settleAsyncGiftWorker(s,s.sequence,false);
 assert.equal(failed.job?.status,"RETRY_REQUIRED");assert.equal(failed.phase,"AMBIENT");assert.equal(asyncGiftStationTurn(failed),null);
 assert.deepEqual(failed.owned,f.owned);assert.deepEqual(failed.wearing,f.wearing);
 assert.equal(settleAsyncGiftWorker(failed,s.sequence,true).job?.status,"COMMITTED");
});
test("accepted before checkout may finish after checkout without TV resurrection",()=>{
 const s=admitted(),closed=advanceAsyncGiftScene(observeAsyncGiftCheckout(s));
 const result=settleAsyncGiftWorker(closed,s.sequence,true);
 assert.equal(result.phase,"DONE");assert.equal(result.wearing.slots.HEADWEAR,item.itemId);assert.equal(asyncGiftAmbientWearing(result),null);assert.deepEqual(asyncGiftTvOffers(result),[]);
});
test("unaccepted request closed by checkout cannot be admitted after checkout",()=>{
 const p=request(),closed=observeAsyncGiftCheckout(p);
 assert.equal(settleAsyncGiftAdmission(closed,p.sequence,true),closed);assert.equal(closed.job,null);
});
test("skip ends choice without ownership or Wearing change",()=>{
 const p=request("SKIP"),s=settleAsyncGiftAdmission(p,p.sequence,true);
 assert.equal(s.phase,"AMBIENT");assert.equal(s.skipped,true);assert.equal(s.job,null);assert.deepEqual(s.owned,f.owned);assert.deepEqual(s.wearing,f.wearing);
});
test("reject stale intent, second choice and stale worker sequence",()=>{
 const p=request(),s=admitted();assert.equal(beginAsyncGiftRequest(p,p.pending!.intent),p);assert.equal(beginAsyncGiftRequest(s,p.pending!.intent),s);
 const open=choice();assert.equal(beginAsyncGiftRequest(open,{...p.pending!.intent,offerRevision:3}),open);assert.equal(beginAsyncGiftRequest(open,{...p.pending!.intent,centerId:id(10)}),open);
 assert.equal(settleAsyncGiftWorker(s,s.sequence+1,true),s);
});
test("bad published flag, owned item, unknown slot, duplicates and incomplete snapshots fail closed",()=>{
 for(const catalog of [[{...item,status:"DRAFT"}],[{...item,checkInItem:false}],[{...item,slot:"LEGACY"}],[{...item,itemId:id(6)}],[item,item],[{...item,scale:0}]])assert.throws(()=>createAsyncGiftReview({...f,catalog:catalog as PublishedGiftItem[]}));
 assert.throws(()=>createAsyncGiftReview({...f,wearing:{...f.wearing,slots:{...slots,HEADWEAR:id(99)}}}));
});
test("Wearing CAS drift cannot overwrite newer slot state",()=>{
 const s=admitted(),drift={...s,wearing:{...s.wearing,version:10}};
 const n=settleAsyncGiftWorker(drift,s.sequence,true);
 assert.equal(n.job?.status,"RETRY_REQUIRED");assert.deepEqual(n.owned,f.owned);assert.equal(n.wearing.version,10);
});
