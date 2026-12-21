import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {confirmedGiftItem,giftIntent,giftTvReceipt,visibleGiftTurn} from "./pap2768-student-house-gift";
import {createGiftReview,settleGiftReview,closeGiftReview,GIFT_REVIEW_CENTER} from "./pap2768-student-house-gift-review";
const scope={centerId:GIFT_REVIEW_CENTER,authorizedCenterIds:[GIFT_REVIEW_CENTER],canChoose:true};
test("zero through three distinct display-only offers",()=>{
 for(let i=0;i<=3;i++){const turn=createGiftReview(i);assert.equal(visibleGiftTurn(turn,scope)?.items.length,i);assert.ok(giftIntent(turn,scope,"SKIP",null));}
});
test("deny unauthorized or foreign Center",()=>{
 const t=createGiftReview();for(const s of [{...scope,canChoose:false},{...scope,authorizedCenterIds:[]},{...scope,centerId:null},{...scope,centerId:t.visitId}])assert.equal(visibleGiftTurn(t,s),null);
});
test("malformed, private fields, duplicate, overlimit or invalid image fail closed",()=>{
 const t=createGiftReview();for(const v of [null,{...t,offerRevision:0},{...t,visitId:"bad"},{...t,items:[...t.items,t.items[0]]},{...t,items:[t.items[0],t.items[0]]},{...t,balance:0},{...t,items:[{...t.items[0],price:0}]},{...t,items:[{...t.items[0],image:{mimeType:"image/svg+xml",bytesBase64:"AA=="}}]},{...t,awardedItemId:t.items[0].itemId}])assert.equal(visibleGiftTurn(v,scope),null);
});
test("select and skip only exact open offer and explicit action",()=>{
 const t=createGiftReview(), id=t.items[0].itemId;
 const selected=giftIntent(t,scope,"SELECT",id);assert.deepEqual(selected,{centerId:t.centerId,visitId:t.visitId,offerRevision:1,action:"SELECT",itemId:id});
 assert.equal(giftIntent(t,scope,"SELECT",null),null);assert.equal(giftIntent(t,scope,"SELECT",t.visitId),null);
 assert.equal(giftIntent(t,scope,"SKIP",id),null);assert.equal(giftIntent(createGiftReview(0),scope,"SELECT",id),null);
});
test("synthetic receipt only after confirmation; duplicate and competing skip denied",()=>{
 const t=createGiftReview(), id=t.items[0].itemId, intent=giftIntent(t,scope,"SELECT",id)!;
 const skip=giftIntent(t,scope,"SKIP",null)!;assert.equal(confirmedGiftItem(t),null);
 const result=settleGiftReview(t,intent);assert.equal(confirmedGiftItem(result)?.itemId,id);
 assert.throws(()=>settleGiftReview(result,intent));assert.throws(()=>settleGiftReview(result,skip));
 const skipped=settleGiftReview(t,skip);assert.equal(confirmedGiftItem(skipped),null);assert.throws(()=>settleGiftReview(skipped,intent));
});
test("stale, foreign or closed visit rejected; checkout independent of offer",()=>{
 const t=createGiftReview(), intent=giftIntent(t,scope,"SELECT",t.items[0].itemId)!;
 assert.throws(()=>settleGiftReview({...t,offerRevision:2},intent));
 assert.throws(()=>settleGiftReview(t,{...intent,centerId:t.visitId}));
 assert.throws(()=>settleGiftReview(t,{...intent,visitId:t.centerId}));
 assert.equal(giftIntent(closeGiftReview(t),scope,"SELECT",intent.itemId),null);
 assert.equal(closeGiftReview(createGiftReview(0)).status,"CLOSED");
});
test("Station native presentation is opt-in and never calls an API or persists data",()=>{
 const station=readFileSync("app/components/tos-vnext/TosVNextStation.tsx","utf8");
 const panel=readFileSync("app/components/tos-vnext/StationHouseGift.tsx","utf8");
 assert.match(station,/giftAdapter&&<StationHouseGift/);
 assert.doesNotMatch(panel,/fetch\(|localStorage|sessionStorage|\/api\//);
 assert.match(panel,/pending\.current/);
 assert.match(panel,/confirmedGiftItem\(turn\)/);
});

test("TV receipt only for exact confirmed Visit and authorized viewer, no controls",()=>{
 const t=createGiftReview(),intent=giftIntent(t,scope,"SELECT",t.items[1].itemId)!;
 const view={canView:true,centerId:t.centerId,visitId:t.visitId,offerRevision:t.offerRevision};
 assert.equal(giftTvReceipt(t,view),null);
 const received=settleGiftReview(t,intent);
 assert.equal(giftTvReceipt(received,view)?.itemId,intent.itemId);
 for(const v of [{...view,canView:false},{...view,visitId:t.centerId},{...view,centerId:t.visitId},{...view,offerRevision:2}])assert.equal(giftTvReceipt(received,v),null);
 assert.equal(giftTvReceipt(settleGiftReview(t,giftIntent(t,scope,"SKIP",null)!),view),null);
 const scene=readFileSync("app/pinoria-tv/dressing-avatar-scene.tsx","utf8");
 const css=readFileSync("app/pinoria-tv/dressing-avatar-scene.module.css","utf8");
 assert.ok(scene.includes('data-gift-received={received?"true":"false"}'));
 assert.match(css,/\[data-gift-received="false"\]\[data-item-count="3"\] \.card\{animation:giftFocus/);
 assert.doesNotMatch(scene,/fetch\(|onClick|<button|localStorage|sessionStorage/i);
});