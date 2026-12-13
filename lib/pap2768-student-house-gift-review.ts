/** Synthetic M1 fixture only. Not an API, not a durable grant, not a runtime authority. */
import {giftIntent,type GiftIntent,type GiftTurn} from "./pap2768-student-house-gift";
import {GIFT_MOCK_PNG} from "./pap2768-student-house-review-art";
export const GIFT_REVIEW_CENTER="00000000-0000-7000-8000-000000000081";
export const GIFT_REVIEW_VISIT="00000000-0000-7000-8000-000000000082";
const items=[{id:"83",name:"Mũ sao"},{id:"84",name:"Nơ xanh"},{id:"85",name:"Áo choàng"}].map((x,index)=>({
 itemId:"00000000-0000-7000-8000-0000000000"+x.id,displayName:x.name,
 // Synthetic illustration only; not a catalog asset.
 image:{mimeType:"image/png" as const,bytesBase64:GIFT_MOCK_PNG[index]},
}));
export function createGiftReview(count=3):GiftTurn{
 return {centerId:GIFT_REVIEW_CENTER,visitId:GIFT_REVIEW_VISIT,learnerName:"Học viên mẫu",offerRevision:1,
 items:items.slice(0,Math.max(0,Math.min(3,count))),status:"OPEN",awardedItemId:null};
}
export function settleGiftReview(turn:GiftTurn,intent:GiftIntent):GiftTurn{
 const expected=giftIntent(turn,{centerId:GIFT_REVIEW_CENTER,authorizedCenterIds:[GIFT_REVIEW_CENTER],canChoose:true},intent.action,intent.itemId);
 if(!expected||intent.centerId!==expected.centerId||intent.visitId!==expected.visitId||intent.offerRevision!==expected.offerRevision)throw Error("Synthetic gift conflict");
 return {...turn,status:intent.action==="SELECT"?"GRANTED":"SKIPPED",awardedItemId:intent.action==="SELECT"?intent.itemId:null};
}
export function closeGiftReview(turn:GiftTurn):GiftTurn{return {...turn,status:"CLOSED",awardedItemId:null};}
