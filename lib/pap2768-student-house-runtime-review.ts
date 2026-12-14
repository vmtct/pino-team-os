/** PAP-2768 — M1B presentation adapter, not runtime authorization or a grant service.
 * Host must independently admit the authenticated Staff actor, Center and isolated QA learner.
 * Consume the existing authorized Visit and Dressing read projections; only the missing gift
 * command outcome is simulated. Never call a writer, persist ownership, or create a Visit here.
 */
import {giftIntent,visibleGiftTurn,type GiftIntent,type GiftScope,type GiftTurn} from "./pap2768-student-house-gift";
import {parseDressingProjection} from "./pinoria-tv-dressing-read";
import type {ReceptionDayVisit} from "./tos-reception-day-api";

export type GiftRuntimeReviewAdmission = Readonly<{
 environment:"staging"; actorId:string; centerId:string;
 fixtureStudentProfileId:string; visitId:string;
 authorizedCenterIds:readonly string[]; canChoose:boolean;
}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function scopeOf(a:GiftRuntimeReviewAdmission):GiftScope{
 return {centerId:a.centerId,authorizedCenterIds:a.authorizedCenterIds,canChoose:a.canChoose};
}
function admitted(a:GiftRuntimeReviewAdmission,visit:ReceptionDayVisit):boolean{
 return a.environment==="staging"&&a.canChoose===true&&
  [a.actorId,a.centerId,a.fixtureStudentProfileId,a.visitId].every(id=>typeof id==="string"&&uuid.test(id))&&
  a.authorizedCenterIds.includes(a.centerId)&&visit.id===a.visitId&&
  visit.studentProfileId===a.fixtureStudentProfileId&&visit.checkedOutAt===null&&
  Number.isSafeInteger(visit.version)&&visit.version>0;
}
/** No synthetic learner, item or image fallback on a failed authorized read. */
export function runtimeGiftReviewTurn(a:GiftRuntimeReviewAdmission,visit:ReceptionDayVisit,projection:unknown,offerRevision:number):GiftTurn|null{
 if(!admitted(a,visit))return null;
 const items=parseDressingProjection(projection,{centerId:a.centerId,visitId:a.visitId,policyRef:"tvp2-house-ambient-"+a.centerId});
 if(items===null)return null;
 return visibleGiftTurn({centerId:a.centerId,visitId:a.visitId,learnerName:visit.displayName,offerRevision,items,status:"OPEN",awardedItemId:null},scopeOf(a));
}
export type SimulatedGiftReviewResult=Readonly<{kind:"SIMULATED_REVIEW";turn:GiftTurn}>;
/** Consume a fresh authorized read at the command boundary. This result is for review
 * presentation only, not a durable receipt or proof of item ownership. */
export function simulateRuntimeGiftReviewCommand(
 a:GiftRuntimeReviewAdmission,visit:ReceptionDayVisit,projection:unknown,current:GiftTurn,intent:GiftIntent,
):SimulatedGiftReviewResult|null{
 const accepted=visibleGiftTurn(current,scopeOf(a));
 if(!accepted||accepted.status!=="OPEN"||accepted.visitId!==a.visitId)return null;
 const fresh=runtimeGiftReviewTurn(a,visit,projection,accepted.offerRevision);
 if(!fresh||fresh.learnerName!==accepted.learnerName||fresh.items.length!==accepted.items.length||
  fresh.items.some((item,index)=>{const prior=accepted.items[index];return item.itemId!==prior.itemId||item.displayName!==prior.displayName||
   item.image.mimeType!==prior.image.mimeType||item.image.bytesBase64!==prior.image.bytesBase64;}))return null;
 const exact=giftIntent(fresh,scopeOf(a),intent.action,intent.itemId);
 if(!exact||intent.centerId!==exact.centerId||intent.visitId!==exact.visitId||intent.offerRevision!==exact.offerRevision)return null;
 return {kind:"SIMULATED_REVIEW",turn:{...fresh,status:exact.action==="SELECT"?"GRANTED":"SKIPPED",awardedItemId:exact.itemId}};
}
