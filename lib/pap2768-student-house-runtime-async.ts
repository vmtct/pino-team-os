/** PAP-2768 — hosted M1B read binding (pre-integration).
 * The native host must independently authenticate the actual Staff, Center,
 * published TV policy and isolated QA learner. The external seed must come
 * from authorized, exact Staging catalog/ownership/loadout readback.
 * This module is neither an ACL proof nor a durable command or transport.
 * Never substitute a seed for a denied/missing native Visit/Dressing read.
 */
import {createAsyncGiftReview,beginAsyncGiftRequest,type AsyncGiftReview,type AsyncGiftFixture,type PublishedGiftItem,type GiftWearing} from "./pap2768-student-house-async-review";
import {runtimeGiftReviewTurn,type GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import type {RuntimeGiftRead} from "./pap2768-student-house-runtime-read";
import type {GiftIntent} from "./pap2768-student-house-gift";
import {projectGiftWearing,type WearingRenderMedia,type WearingRenderLayer} from "./pap2768-student-house-wearing-projection";

export type RuntimeAsyncGiftSeed=Readonly<{
 centerId:string;visitId:string;studentProfileId:string;actorId:string;
 catalog:readonly PublishedGiftItem[];owned:readonly string[];wearing:GiftWearing;
 media:WearingRenderMedia;
}>;
export type RuntimeAsyncGiftBinding=Readonly<{
 actorId:string;centerId:string;visitId:string;studentProfileId:string;
 visitVersion:number;checkedInAt:string;baselineLayers:readonly WearingRenderLayer[];review:AsyncGiftReview;
}>;
const sameMedia=(a:PublishedGiftItem,b:PublishedGiftItem)=>a.itemId===b.itemId&&a.displayName===b.displayName&&a.image.mimeType===b.image.mimeType&&a.image.bytesBase64===b.image.bytesBase64&&a.revision===b.revision&&a.slot===b.slot&&a.type===b.type&&a.status===b.status&&a.checkInItem===b.checkInItem&&a.positionX===b.positionX&&a.positionY===b.positionY&&a.scale===b.scale&&a.rotationDegrees===b.rotationDegrees;
function sameFixture(a:AsyncGiftFixture,b:AsyncGiftFixture){
 return a.centerId===b.centerId&&a.visitId===b.visitId&&a.learnerName===b.learnerName&&a.offerRevision===b.offerRevision&&a.catalog.length===b.catalog.length&&a.catalog.every((i,n)=>sameMedia(i,b.catalog[n]))&&a.owned.length===b.owned.length&&a.owned.every(i=>b.owned.includes(i))&&a.wearing.selfId===b.wearing.selfId&&a.wearing.version===b.wearing.version&&Object.keys(a.wearing.slots).every(k=>a.wearing.slots[k as keyof GiftWearing["slots"]]===b.wearing.slots[k as keyof GiftWearing["slots"]]);
}
/** Use exactly the native Visit/offer list. Only enrich matching offers with
 * independently verified fixture metadata. No extra or substitute Item. */
export function bindRuntimeAsyncGift(admission:GiftRuntimeReviewAdmission,read:RuntimeGiftRead|null,seed:RuntimeAsyncGiftSeed,offerRevision:number):RuntimeAsyncGiftBinding|null{
 try{
  if(!read||!seed||seed.actorId!==admission.actorId||seed.centerId!==admission.centerId||seed.visitId!==admission.visitId||seed.studentProfileId!==admission.fixtureStudentProfileId||!Number.isFinite(Date.parse(read.visit.checkedInAt)))return null;
  const turn=runtimeGiftReviewTurn(admission,read.visit,read.projection,offerRevision);if(!turn)return null;
  if(!Array.isArray(seed.catalog)||seed.catalog.length>32||new Set(seed.catalog.map(i=>i.itemId)).size!==seed.catalog.length)return null;
  const catalog:PublishedGiftItem[]=[];
  for(const i of turn.items){
   const p=seed.catalog.find(x=>x.itemId===i.itemId);
   if(!p||p.displayName!==i.displayName||p.image.mimeType!==i.image.mimeType||p.image.bytesBase64!==i.image.bytesBase64)return null;
   const m=seed.media?.items?.find(x=>x.itemId===i.itemId);
   if(!m||m.revision!==p.revision||m.slot!==p.slot||m.status!==p.status||m.positionX!==p.positionX||m.positionY!==p.positionY||m.scale!==p.scale||m.rotationDegrees!==p.rotationDegrees||m.image.mimeType!==i.image.mimeType||m.image.bytesBase64!==i.image.bytesBase64)return null;
   catalog.push({...p,image:{...i.image}});
  }
  const baselineLayers=projectGiftWearing(seed.wearing,seed.media);if(!baselineLayers)return null;
  const review=createAsyncGiftReview({centerId:turn.centerId,visitId:turn.visitId,learnerName:turn.learnerName,offerRevision:turn.offerRevision,catalog,owned:seed.owned,wearing:seed.wearing});
  // Require a complete calibrated projection for every possible selected slot.
  for(const p of catalog)if(!projectGiftWearing({...review.wearing,slots:{...review.wearing.slots,[p.slot]:p.itemId}},seed.media))return null;
  return {actorId:admission.actorId,centerId:turn.centerId,visitId:turn.visitId,studentProfileId:read.visit.studentProfileId,visitVersion:read.visit.version,checkedInAt:read.visit.checkedInAt,baselineLayers,review};
 }catch{return null;}
}
/** Pure pre-admission guard. Fresh read/metadata parity is required at the
 * command boundary. The host alone handles scene timing and mock processing.
 * A successful result is a pending local review, not a grant or an enqueue. */
export function beginBoundRuntimeAsyncGift(current:RuntimeAsyncGiftBinding,admission:GiftRuntimeReviewAdmission,freshRead:RuntimeGiftRead|null,freshSeed:RuntimeAsyncGiftSeed,intent:GiftIntent):RuntimeAsyncGiftBinding|null{
 const fresh=bindRuntimeAsyncGift(admission,freshRead,freshSeed,current.review.fixture.offerRevision);
 if(!fresh||current.actorId!==fresh.actorId||current.centerId!==fresh.centerId||current.visitId!==fresh.visitId||current.studentProfileId!==fresh.studentProfileId||current.visitVersion!==fresh.visitVersion||current.checkedInAt!==fresh.checkedInAt||!sameFixture(current.review.fixture,fresh.review.fixture)||JSON.stringify(current.baselineLayers)!==JSON.stringify(fresh.baselineLayers))return null;
 const next=beginAsyncGiftRequest(current.review,intent);
 return next===current.review?null:{...current,review:next};
}
