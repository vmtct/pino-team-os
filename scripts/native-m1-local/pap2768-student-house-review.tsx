"use client";
/** PAP-2768 / PNR-TV. Importable local fixture composition for the canonical TOS host.
 * This module has NO createRoot, route registration, listener, persistence or real API.
 * PAP-2450 and PAP-2347 must first admit the exact native host/TV paths.
 */
import {useRef,useState} from "react";
import {TosVNextStation} from "@/app/components/tos-vnext/TosVNextStation";
import type {StationGiftAdapter} from "@/app/components/tos-vnext/StationHouseGift";
import {DressingAvatarScene} from "@/app/pinoria-tv/dressing-avatar-scene";
import {GIFT_REVIEW_CENTER} from "@/lib/pap2768-student-house-gift-review";
import {createGiftJourney,advanceGiftPresentation,beginGiftReviewRequest,completeGiftReviewRequest,observeReviewArrival,observeReviewCheckout,reviewStationTurn,reviewTvDressing,type GiftJourney} from "@/lib/pap2768-student-house-journey-review";
import type {GiftIntent} from "@/lib/pap2768-student-house-gift";
import type {OpsReadModel} from "@/lib/tos-ops-v4-view-model";

export type StudentHouseReview=ReturnType<typeof useStudentHouseReview>;
export function useStudentHouseReview(count=3){
 const [state,setState]=useState(()=>createGiftJourney(count));
 const current=useRef(state);
 function apply(next:GiftJourney){current.current=next;setState(next);}
 // Fixture-only mechanism to allow pending/error/success visual states on the exact host.
 const resolvePending=useRef<{sequence:number;resolve:()=>void;reject:(e:Error)=>void}|null>(null);
 const submit=async(intent:GiftIntent)=>{
  const pending=beginGiftReviewRequest(current.current,intent);apply(pending);
  return new Promise<void>((resolve,reject)=>{resolvePending.current={sequence:pending.sequence,resolve,reject};});
 };
 const complete=(outcome:"CONFIRM"|"FAIL")=>{
  const request=resolvePending.current;
  if(!request)return;
  resolvePending.current=null;
  const next=completeGiftReviewRequest(current.current,request.sequence,outcome);apply(next);
  if(outcome==="FAIL"||next.phase==="FAREWELL"||next.phase==="DONE")request.reject(Error("Synthetic receipt not confirmed"));
  else request.resolve();
 };
 const checkout=()=>{
  apply(observeReviewCheckout(current.current));
  const request=resolvePending.current;resolvePending.current=null;
  request?.reject(Error("Synthetic Visit closed"));
 };
 return {state,submit,arrival:()=>apply(observeReviewArrival(current.current)),advance:()=>apply(advanceGiftPresentation(current.current)),checkout,complete};
}
type StationProps=Parameters<typeof TosVNextStation>[0];
/** Native Station frame and native card; only supplied a synthetic adapter in local admission. */
export function StudentHouseStationReview({review,host,operatorAllowed}:{review:StudentHouseReview;host:Omit<StationProps,"giftAdapter"|"model"> & {model:OpsReadModel};operatorAllowed:boolean}){
 const giftTurn=reviewStationTurn(review.state);
 const isFixture=operatorAllowed&&host.centerId===GIFT_REVIEW_CENTER&&host.authorizedCenterIds.includes(GIFT_REVIEW_CENTER);
 const giftAdapter:StationGiftAdapter|undefined=isFixture&&giftTurn?{turn:giftTurn,canChoose:true,submit:review.submit}:undefined;
 return <TosVNextStation {...host} giftAdapter={giftAdapter}/>;
}
/** Existing read-only native scene. All other phases stay with the admitted canonical TV host. */
export function StudentHouseDressingReview({state,viewerAllowed}:{state:GiftJourney;viewerAllowed:boolean}){
 const dressing=reviewTvDressing(state);
 return viewerAllowed&&dressing?<DressingAvatarScene {...dressing}/>:null;
}
