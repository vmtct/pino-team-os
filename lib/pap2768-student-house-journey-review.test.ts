import test from "node:test";
import assert from "node:assert/strict";
import {giftIntent} from "./pap2768-student-house-gift";
import {GIFT_REVIEW_CENTER} from "./pap2768-student-house-gift-review";
import {createGiftJourney,observeReviewArrival,advanceGiftPresentation,beginGiftReviewRequest,completeGiftReviewRequest,observeReviewCheckout,reviewStationTurn,reviewTvDressing} from "./pap2768-student-house-journey-review";
const scope={centerId:GIFT_REVIEW_CENTER,authorizedCenterIds:[GIFT_REVIEW_CENTER],canChoose:true};
const choice=(n=3)=>advanceGiftPresentation(observeReviewArrival(createGiftJourney(n)));
test("observed arrival starts Hello; no choice until presentation enters Choice",()=>{
 const idle=createGiftJourney();assert.equal(reviewStationTurn(idle),null);
 const hello=observeReviewArrival(idle);assert.equal(hello.phase,"HELLO");assert.equal(reviewTvDressing(hello),null);
 const open=advanceGiftPresentation(hello);assert.equal(reviewStationTurn(open)?.items.length,3);assert.equal(reviewTvDressing(open)?.giftReceipt,null);
 assert.equal(observeReviewArrival(open),open);
});
test("selection does not show a TV receipt until exact confirmation",()=>{
 const open=choice(),intent=giftIntent(open.turn,scope,"SELECT",open.turn.items[1].itemId)!;
 const pending=beginGiftReviewRequest(open,intent);assert.ok(pending.pending);assert.equal(reviewTvDressing(pending)?.giftReceipt,null);
 assert.throws(()=>beginGiftReviewRequest(pending,giftIntent(open.turn,scope,"SKIP",null)!));
 const confirmed=completeGiftReviewRequest(pending,pending.sequence,"CONFIRM");assert.equal(confirmed.phase,"CONFIRMED");
 assert.equal(reviewTvDressing(confirmed)?.giftReceipt?.itemId,intent.itemId);
 assert.equal(completeGiftReviewRequest(confirmed,pending.sequence,"CONFIRM"),confirmed);
 const ambient=advanceGiftPresentation(confirmed);assert.equal(ambient.phase,"AMBIENT");assert.equal(reviewTvDressing(ambient),null);
});
test("failed attempt remains open; stale receipt from earlier attempt cannot grant",()=>{
 const open=choice(),intent=giftIntent(open.turn,scope,"SELECT",open.turn.items[0].itemId)!;
 const pending=beginGiftReviewRequest(open,intent),failed=completeGiftReviewRequest(pending,pending.sequence,"FAIL");
 assert.equal(failed.phase,"CHOICE");assert.equal(failed.failed,true);assert.equal(reviewTvDressing(failed)?.giftReceipt,null);
 const retry=beginGiftReviewRequest(failed,intent);assert.equal(retry.failed,false);assert.equal(completeGiftReviewRequest(retry,pending.sequence,"CONFIRM"),retry);
 assert.equal(completeGiftReviewRequest(retry,retry.sequence,"CONFIRM").turn.awardedItemId,intent.itemId);
});
test("skip and zero offers resolve without item; checkout remains independent",()=>{
 for(const count of [0,1,2,3]){
  const open=choice(count);assert.equal(reviewTvDressing(open)?.items.length,count);
  const skip=beginGiftReviewRequest(open,giftIntent(open.turn,scope,"SKIP",null)!);
  const ambient=completeGiftReviewRequest(skip,skip.sequence,"CONFIRM");assert.equal(ambient.phase,"AMBIENT");assert.equal(ambient.turn.awardedItemId,null);
  const farewell=observeReviewCheckout(ambient);assert.equal(farewell.phase,"FAREWELL");assert.equal(advanceGiftPresentation(farewell).phase,"DONE");
 }
});
test("checkout during pending closes eligibility; late receipt has no effect",()=>{
 const open=choice(),pending=beginGiftReviewRequest(open,giftIntent(open.turn,scope,"SELECT",open.turn.items[0].itemId)!);
 const closed=observeReviewCheckout(pending);assert.equal(closed.phase,"FAREWELL");assert.equal(closed.turn.status,"CLOSED");
 assert.equal(reviewStationTurn(closed),null);assert.equal(reviewTvDressing(closed),null);
 assert.equal(completeGiftReviewRequest(closed,pending.sequence,"CONFIRM"),closed);
 assert.equal(advanceGiftPresentation(closed).phase,"DONE");
});
test("wrong Visit and Center intent never begins",()=>{
 const open=choice(),intent=giftIntent(open.turn,scope,"SELECT",open.turn.items[0].itemId)!;
 for(const bad of [{...intent,centerId:open.turn.visitId},{...intent,visitId:open.turn.centerId},{...intent,offerRevision:2}])assert.throws(()=>beginGiftReviewRequest(open,bad));
});
