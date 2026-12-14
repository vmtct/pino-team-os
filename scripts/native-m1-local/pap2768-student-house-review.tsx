"use client";
/** PAP-2768 / PNR-TV. Importable local fixture composition for the canonical TOS host.
 * This module has NO createRoot, route registration, listener, persistence or real API.
 * PAP-2450 and PAP-2347 must first admit the exact native host/TV paths.
 */
import {useEffect,useRef,useState} from "react";
import {TosVNextStation} from "@/app/components/tos-vnext/TosVNextStation";
import type {StationGiftAdapter} from "@/app/components/tos-vnext/StationHouseGift";
import {DressingAvatarScene} from "@/app/pinoria-tv/dressing-avatar-scene";
import {GIFT_REVIEW_CENTER} from "@/lib/pap2768-student-house-gift-review";
import {createGiftJourney,advanceGiftPresentation,beginGiftReviewRequest,completeGiftReviewRequest,observeReviewArrival,observeReviewCheckout,reviewStationTurn,reviewTvDressing,type GiftJourney} from "@/lib/pap2768-student-house-journey-review";
import type {GiftIntent} from "@/lib/pap2768-student-house-gift";
import {unavailableOpsReadModel,type OpsReadModel} from "@/lib/tos-ops-v4-view-model";
import {AmbientHouseRuntime} from "@/app/pinoria-tv/ambient-house-runtime";
import "@/app/components/tos-vnext/student-house-review.css";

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

/** Async local native host. No fallback to the retired mock gift journey. */
import {StudentHouseAsyncStation,StudentHouseAsyncTv} from "@/app/components/tos-vnext/StudentHouseAsyncReview";
import {StudentHouseWearingSprite} from "@/app/components/tos-vnext/StudentHouseWearingSprite";
import {admitLocalAsyncGift,projectLocalAsyncGift,type LocalGiftInit,type LocalGiftState,type AdmittedLocalGift} from "@/lib/pap2768-student-house-local-async-port";
import {GIFT_REVIEW_VISIT} from "@/lib/pap2768-student-house-gift-review";
import type {AsyncGiftReview} from "@/lib/pap2768-student-house-async-review";
type AsyncLocalPort=Window&{
 __PAP2768_QA_ASYNC_INIT__?:()=>Promise<LocalGiftInit>;
 __PAP2768_QA_ASYNC_STATE__?:()=>Promise<LocalGiftState>;
 __PAP2768_QA_ASYNC_SUBMIT__?:(intent:GiftIntent)=>Promise<void>;
};
export function StudentHouseNativeFixturePresentation({surface,onHome}:{surface:"STATION"|"TV";onHome:()=>void}){
 const [view,setView]=useState<{review:AsyncGiftReview;admission:AdmittedLocalGift}|null>(null);
 const [desktop,setDesktop]=useState(false);
 const port=window as AsyncLocalPort;
 useEffect(()=>{
  let alive=true,flight=false,admission:AdmittedLocalGift|null=null,previous:AsyncGiftReview|null=null;
  const refresh=async()=>{
   if(!alive||flight||self.origin!=="null"||!port.__PAP2768_QA_ASYNC_INIT__||!port.__PAP2768_QA_ASYNC_STATE__)return;
   flight=true;
   try{
    admission??=admitLocalAsyncGift(await port.__PAP2768_QA_ASYNC_INIT__());
    const review=admission?projectLocalAsyncGift(admission,await port.__PAP2768_QA_ASYNC_STATE__(),previous):null;
    if(review)previous=review;
    if(alive)setView(review&&admission?{review,admission}:null);
   }catch{if(alive)setView(null);}finally{flight=false;}
  };
  const resize=()=>setDesktop(innerWidth>=900);resize();window.addEventListener("resize",resize);
  void refresh();const timer=window.setInterval(()=>void refresh(),250);
  return()=>{alive=false;window.clearInterval(timer);window.removeEventListener("resize",resize);};
 },[port]);
 const submit=async(intent:GiftIntent)=>{
  if(surface!=="STATION"||self.origin!=="null"||!port.__PAP2768_QA_ASYNC_SUBMIT__)throw Error("Local fixture unavailable");
  await port.__PAP2768_QA_ASYNC_SUBMIT__(intent);
 };
 const phase=view?.review.phase??"WAITING";
 const model:OpsReadModel={...unavailableOpsReadModel(),loaded:true,guests:[{id:"PAP2768-STUDENT-MOCK",name:"Học viên mẫu",initials:"HV",className:"Mỹ thuật mẫu",classTime:"16:00",room:"Phòng mẫu",guardian:"Người đón mẫu"}],attendance:{"PAP2768-STUDENT-MOCK":phase==="WAITING"?"EXPECTED":phase==="FAREWELL"||phase==="DONE"?"LEFT":"ARRIVED"}};
 const host={onHome,desktop,centerName:"QA",centerId:GIFT_REVIEW_CENTER,authorizedCenterIds:[GIFT_REVIEW_CENTER],model,initialTab:"overview" as const,localReview:true};
 if(surface==="STATION")return view?<StudentHouseAsyncStation host={host} review={view.review} operatorAllowed submit={submit}/>:<TosVNextStation {...host}/>;
 return <main data-tos-system className="pap2768-tv-only" aria-label="TV House Ambient">
 {view?<StudentHouseAsyncTv review={view.review} viewer={{canView:true,centerId:GIFT_REVIEW_CENTER,visitId:GIFT_REVIEW_VISIT}}
 renderAmbient={wearing=><AmbientHouseRuntime actors={wearing?[{id:wearing.selfId,actorType:"LEARNER",name:view.review.fixture.learnerName,config:null}]:[]} showText={false}
 renderCharacter={(_actor,className)=><StudentHouseWearingSprite wearing={wearing} media={view.admission.media} className={className}/>}/>}
 renderPresence={phase=><><AmbientHouseRuntime actors={[]} showText={false}/><div className="pap2768-phase" data-gift-local-phase={phase}>{phase==="HELLO"?"Chào học viên mẫu!":"Hẹn gặp lại học viên mẫu!"}</div></>}/>
 :<AmbientHouseRuntime actors={[]} showText={false}/>}
 </main>;
}
