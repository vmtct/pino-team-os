/** PAP-2768: exact native Visit read drives the isolated M1B async review lifecycle.
 * This is a pure state adapter, not an endpoint, durable command, or TV transport.
 * The host supplies a freshly authenticated read (including denial as null).
 * No authority is inferred from an event, cached seed, or missing Visit.
 */
import {bindRuntimeAsyncGift,beginBoundRuntimeAsyncGift,type RuntimeAsyncGiftBinding,type RuntimeAsyncGiftSeed} from "./pap2768-student-house-runtime-async";
import type {GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import type {RuntimeGiftRead} from "./pap2768-student-house-runtime-read";
import {observeAsyncGiftArrival,advanceAsyncGiftScene,observeAsyncGiftCheckout,settleAsyncGiftAdmission,settleAsyncGiftWorker,asyncGiftStationTurn,type AsyncGiftReview} from "./pap2768-student-house-async-review";
import type {GiftIntent} from "./pap2768-student-house-gift";

export type NativeAsyncGiftState=Readonly<{
 scope:GiftRuntimeReviewAdmission;
 binding:RuntimeAsyncGiftBinding|null;
 readable:boolean;closed:boolean;closure:Readonly<{version:number;checkedInAt:string;checkedOutAt:string}>|null;
}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function exactScope(a:GiftRuntimeReviewAdmission,b:GiftRuntimeReviewAdmission){
 return a.environment==="staging"&&b.environment==="staging"&&a.canChoose===true&&b.canChoose===true&&
  [a.actorId,a.centerId,a.fixtureStudentProfileId,a.visitId].every(x=>uuid.test(x))&&
  a.actorId===b.actorId&&a.centerId===b.centerId&&a.fixtureStudentProfileId===b.fixtureStudentProfileId&&a.visitId===b.visitId&&
  a.authorizedCenterIds.includes(a.centerId)&&b.authorizedCenterIds.includes(b.centerId);
}
export function createNativeAsyncGiftState(scope:GiftRuntimeReviewAdmission):NativeAsyncGiftState{
 return {scope:{...scope,authorizedCenterIds:[...scope.authorizedCenterIds]},binding:null,readable:false,closed:false,closure:null};
}
function update(s:NativeAsyncGiftState,review:AsyncGiftReview):NativeAsyncGiftState{
 return s.binding&&review!==s.binding.review?{...s,binding:{...s.binding,review}}:s;
}
function unavailable(s:NativeAsyncGiftState):NativeAsyncGiftState{
 // Cancel unaccepted local intent on read loss. A previously admitted job
 // remains in the isolated adapter; unavailable does NOT prove checkout.
 const r=s.binding?.review;
 return {...(r?.pending?update(s,{...r,pending:null}):s),readable:false};
}
const sameSnapshot=(a:RuntimeAsyncGiftBinding,b:RuntimeAsyncGiftBinding)=>
 a.actorId===b.actorId&&a.centerId===b.centerId&&a.visitId===b.visitId&&a.studentProfileId===b.studentProfileId&&a.checkedInAt===b.checkedInAt&&
 a.visitVersion===b.visitVersion&&JSON.stringify(a.review.fixture)===JSON.stringify(b.review.fixture)&&JSON.stringify(a.baselineLayers)===JSON.stringify(b.baselineLayers);
export function observeNativeAsyncGiftRead(s:NativeAsyncGiftState,admission:GiftRuntimeReviewAdmission,read:RuntimeGiftRead|null,seed:RuntimeAsyncGiftSeed|null):NativeAsyncGiftState{
 if(!exactScope(s.scope,admission)||!read)return unavailable(s);
 const v=read.visit;
 if(!v||v.id!==s.scope.visitId||v.studentProfileId!==s.scope.fixtureStudentProfileId||!Number.isSafeInteger(v.version)||v.version<1||!Number.isFinite(Date.parse(v.checkedInAt)))return unavailable(s);
 const prior=s.binding;
 if(prior&&(v.version<prior.visitVersion||v.checkedInAt!==prior.checkedInAt))return unavailable(s);
 // Physical checkout is authoritative; Dressing may no longer be available.
 if(v.checkedOutAt!==null){
  const valid=typeof v.checkedOutAt==="string"&&Number.isFinite(Date.parse(v.checkedOutAt))&&Date.parse(v.checkedOutAt)>=Date.parse(v.checkedInAt)&&v.version>(prior?.visitVersion??1);
  if(!valid)return unavailable(s);
  if(s.closed)return s.closure?.version===v.version&&s.closure?.checkedInAt===v.checkedInAt&&s.closure?.checkedOutAt===v.checkedOutAt?{...s,readable:!!prior}:unavailable(s);
  return {...(prior?update(s,observeAsyncGiftCheckout(prior.review)):s),closed:true,readable:!!prior,closure:{version:v.version,checkedInAt:v.checkedInAt!,checkedOutAt:v.checkedOutAt!}};
 }
 if(s.closed)return unavailable(s);
 if(!seed)return unavailable(s);
 const fresh=bindRuntimeAsyncGift(admission,read,seed,prior?.review.fixture.offerRevision??1);
 if(!fresh)return unavailable(s);
 if(prior){
  // A normal refresh never creates a second Gift or resets a resolved Visit.
  // Changed native data must be reconciled rather than silently replacing the offer.
  return sameSnapshot(prior,fresh)?{...s,readable:true}:unavailable(s);
 }
 return {...s,readable:true,binding:{...fresh,review:observeAsyncGiftArrival(fresh.review)}};
}
export function advanceNativeAsyncGiftScene(s:NativeAsyncGiftState):NativeAsyncGiftState{
 if(!s.binding||!s.readable)return s;
 return update(s,advanceAsyncGiftScene(s.binding.review));
}
export function beginNativeAsyncGift(s:NativeAsyncGiftState,admission:GiftRuntimeReviewAdmission,fresh:RuntimeGiftRead|null,seed:RuntimeAsyncGiftSeed,intent:GiftIntent):NativeAsyncGiftState{
 const checked=observeNativeAsyncGiftRead(s,admission,fresh,seed);
 if(!checked.readable||checked.closed||!checked.binding)return checked;
 const b=beginBoundRuntimeAsyncGift(checked.binding,admission,fresh,seed,intent);
 return b?{...checked,binding:b}:checked;
}
/** Only external simulated admission may resolve a current local request. */
export function settleNativeAsyncGiftAdmission(s:NativeAsyncGiftState,sequence:number,accepted:boolean):NativeAsyncGiftState{
 if(!s.readable||s.closed||!s.binding)return s;
 return update(s,settleAsyncGiftAdmission(s.binding.review,sequence,accepted));
}
/** Existing admitted job may finish after checkout, never changing presence. */
export function settleNativeAsyncGiftWorker(s:NativeAsyncGiftState,sequence:number,committed:boolean):NativeAsyncGiftState{
 return s.binding?update(s,settleAsyncGiftWorker(s.binding.review,sequence,committed)):s;
}
export function nativeAsyncGiftStationTurn(s:NativeAsyncGiftState){
 return s.readable&&!s.closed&&s.binding?asyncGiftStationTurn(s.binding.review):null;
}
