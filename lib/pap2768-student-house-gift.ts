/** PAP-2768 / PNR-TV: presentation contract only. Core remains the grant authority. */
import {parseDressingProjection,type DressingItem} from "./pinoria-tv-dressing-read";

export type GiftTurn = Readonly<{
 centerId:string; visitId:string; learnerName:string; offerRevision:number;
 items:readonly DressingItem[]; status:"OPEN"|"GRANTED"|"SKIPPED"|"CLOSED";
 awardedItemId:string|null;
}>;
export type GiftIntent = Readonly<{
 centerId:string;visitId:string;offerRevision:number;
 action:"SELECT"|"SKIP";itemId:string|null;
}>;
export type GiftScope = Readonly<{
 centerId:string|null;authorizedCenterIds:readonly string[];canChoose:boolean;
}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const keys=["centerId","visitId","learnerName","offerRevision","items","status","awardedItemId"];
function parseGiftTurn(value:unknown,expectedCenterId:string):GiftTurn|null{
 if(!record(value)||Object.keys(value).length!==keys.length||!keys.every(k=>Object.hasOwn(value,k)))return null;
 const {centerId,visitId,learnerName,offerRevision,items,status,awardedItemId}=value;
 if(centerId!==expectedCenterId||typeof visitId!=="string"||!uuid.test(visitId)||
 typeof learnerName!=="string"||!learnerName.trim()||learnerName.length>160||
 typeof offerRevision!=="number"||!Number.isSafeInteger(offerRevision)||offerRevision<1||
 (status!=="OPEN"&&status!=="GRANTED"&&status!=="SKIPPED"&&status!=="CLOSED"))return null;
 const policyRef="tvp2-house-ambient-"+centerId;
 const parsed=parseDressingProjection({data:{centerId,visitId,policyRef,items}},{centerId,visitId,policyRef});
 if(!parsed)return null;
 if(status==="GRANTED"){
  if(typeof awardedItemId!=="string"||!parsed.some(i=>i.itemId===awardedItemId))return null;
 }else if(awardedItemId!==null)return null;
 return {centerId,visitId,learnerName,offerRevision,items:parsed,status,awardedItemId};
}
export function visibleGiftTurn(value:unknown,scope:GiftScope):GiftTurn|null{
 if(!scope.canChoose||!scope.centerId||!uuid.test(scope.centerId)||!scope.authorizedCenterIds.includes(scope.centerId))return null;
 return parseGiftTurn(value,scope.centerId);
}
/** Display-only projection; no operator capability inferred from viewer authority. */
export function giftTvReceipt(value:unknown,scope:Readonly<{canView:boolean;centerId:string;visitId:string;offerRevision:number}>):DressingItem|null{
 if(!scope.canView||!uuid.test(scope.centerId)||!uuid.test(scope.visitId))return null;
 const t=parseGiftTurn(value,scope.centerId);
 if(!t||t.visitId!==scope.visitId||t.offerRevision!==scope.offerRevision)return null;
 return confirmedGiftItem(t);
}
/** No Avatar id, amount, price, loadout or permission override in the intent. */
export function giftIntent(value:unknown,scope:GiftScope,action:"SELECT"|"SKIP",itemId:string|null):GiftIntent|null{
 const t=visibleGiftTurn(value,scope);
 if(!t||t.status!=="OPEN")return null;
 if(action==="SELECT"?(typeof itemId!=="string"||!t.items.some(i=>i.itemId===itemId)):action!=="SKIP"||itemId!==null)return null;
 return {centerId:t.centerId,visitId:t.visitId,offerRevision:t.offerRevision,action,itemId};
}
export function confirmedGiftItem(turn:GiftTurn):DressingItem|null{
 return turn.status==="GRANTED"?turn.items.find(i=>i.itemId===turn.awardedItemId)??null:null;
}
