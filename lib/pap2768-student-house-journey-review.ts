/** PAP-2768 local synthetic journey only. No transport, clock, persistence or runtime admission. */
import {giftIntent,giftTvReceipt,type GiftIntent,type GiftTurn} from "./pap2768-student-house-gift";
import {createGiftReview,settleGiftReview,closeGiftReview,GIFT_REVIEW_CENTER} from "./pap2768-student-house-gift-review";

export type GiftReviewPhase="WAITING"|"HELLO"|"CHOICE"|"CONFIRMED"|"AMBIENT"|"FAREWELL"|"DONE";
export type GiftReviewRequest=Readonly<{sequence:number;intent:GiftIntent}>;
export type GiftJourney=Readonly<{phase:GiftReviewPhase;turn:GiftTurn;sequence:number;pending:GiftReviewRequest|null;failed:boolean}>;
const scope={centerId:GIFT_REVIEW_CENTER,authorizedCenterIds:[GIFT_REVIEW_CENTER],canChoose:true} as const;
export function createGiftJourney(count=3):GiftJourney{
 return {phase:"WAITING",turn:createGiftReview(count),sequence:0,pending:null,failed:false};
}
/** Only represents an observed check-in of the designated fixture; never starts a real Visit. */
export function observeReviewArrival(s:GiftJourney):GiftJourney{
 if(s.phase!=="WAITING")return s;
 return {...s,phase:"HELLO"};
}
export function advanceGiftPresentation(s:GiftJourney):GiftJourney{
 switch(s.phase){
  case "HELLO":return {...s,phase:"CHOICE"};
  case "CONFIRMED":return {...s,phase:"AMBIENT"};
  case "FAREWELL":return {...s,phase:"DONE"};
  default:return s;
 }
}
export function beginGiftReviewRequest(s:GiftJourney,intent:GiftIntent):GiftJourney{
 if(s.phase!=="CHOICE"||s.pending)throw Error("No open synthetic choice");
 const exact=giftIntent(s.turn,scope,intent.action,intent.itemId);
 if(!exact||exact.centerId!==intent.centerId||exact.visitId!==intent.visitId||exact.offerRevision!==intent.offerRevision)throw Error("Stale synthetic choice");
 return {...s,sequence:s.sequence+1,pending:{sequence:s.sequence+1,intent:exact},failed:false};
}
export function completeGiftReviewRequest(s:GiftJourney,sequence:number,outcome:"CONFIRM"|"FAIL"):GiftJourney{
 // A late receipt after checkout, or after a different attempt, must have no effect.
 if(s.phase!=="CHOICE"||!s.pending||s.pending.sequence!==sequence)return s;
 if(outcome==="FAIL")return {...s,pending:null,failed:true};
 const turn=settleGiftReview(s.turn,s.pending.intent);
 return {...s,turn,pending:null,failed:false,phase:turn.status==="GRANTED"?"CONFIRMED":"AMBIENT"};
}
/** Only represents an observed canonical checkout of the fixture, irrespective of gift state. */
export function observeReviewCheckout(s:GiftJourney):GiftJourney{
 if(s.phase==="WAITING"||s.phase==="FAREWELL"||s.phase==="DONE")return s;
 return {...s,phase:"FAREWELL",turn:closeGiftReview(s.turn),pending:null,failed:false};
}
export function reviewStationTurn(s:GiftJourney):GiftTurn|null{
 return s.phase==="CHOICE"||s.phase==="CONFIRMED"?s.turn:null;
}
export function reviewTvDressing(s:GiftJourney){
 if(s.phase!=="CHOICE"&&s.phase!=="CONFIRMED")return null;
 const t=s.turn;
 return {name:t.learnerName,items:t.items,giftReceipt:giftTvReceipt(t,{canView:true,centerId:t.centerId,visitId:t.visitId,offerRevision:t.offerRevision})};
}
