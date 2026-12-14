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

/** Revised M1A: external QA fixture input only, no simulation controls in native UI.
 * This port is installed by the isolated local QA harness, not by Staging or a query.
 * Unavailable or invalid fixture input leaves Station empty and TV Ambient. */
type LocalFixtureWindow=Window&{
 __PAP2768_QA_READ__?:()=>Promise<GiftJourney>;
 __PAP2768_QA_SUBMIT__?:(intent:GiftIntent)=>Promise<void>;
};
function validLocalFixture(raw:GiftJourney):boolean{
 const expected=createGiftJourney(raw?.turn?.items?.length??-1).turn;
 if(!raw||!raw.turn||!["WAITING","HELLO","CHOICE","CONFIRMED","AMBIENT","FAREWELL","DONE"].includes(raw.phase))return false;
 const t=raw.turn;
 if(t.centerId!==expected.centerId||t.visitId!==expected.visitId||t.learnerName!==expected.learnerName||
  t.offerRevision!==expected.offerRevision||JSON.stringify(t.items)!==JSON.stringify(expected.items))return false;
 if(t.status==="GRANTED"&&!t.items.some(i=>i.itemId===t.awardedItemId))return false;
 if(t.status!=="GRANTED"&&t.awardedItemId!==null)return false;
 if(raw.phase==="CONFIRMED")return t.status==="GRANTED";
 if(raw.phase==="AMBIENT")return t.status==="GRANTED"||t.status==="SKIPPED";
 if(raw.phase==="FAREWELL"||raw.phase==="DONE")return t.status==="CLOSED";
 return t.status==="OPEN";
}
export function StudentHouseNativeFixturePresentation({surface,onHome}:{surface:"STATION"|"TV";onHome:()=>void}){
 const [state,setState]=useState<GiftJourney>(()=>createGiftJourney(0));
 const [desktop,setDesktop]=useState(false);
 const port=window as LocalFixtureWindow;
 useEffect(()=>{
  let alive=true,flight=false;
  const refresh=async()=>{
   if(!alive||flight||!port.__PAP2768_QA_READ__)return;
   flight=true;
   try{const next=await port.__PAP2768_QA_READ__();if(alive)setState(validLocalFixture(next)?next:createGiftJourney(0));}
   catch{if(alive)setState(createGiftJourney(0));}
   finally{flight=false;}
  };
  const resize=()=>setDesktop(innerWidth>=900);resize();
  window.addEventListener("resize",resize);
  void refresh();const timer=window.setInterval(()=>void refresh(),180);
  return()=>{alive=false;window.clearInterval(timer);window.removeEventListener("resize",resize);};
 },[port]);
 const submit=async(intent:GiftIntent)=>{
  if(surface!=="STATION"||!port.__PAP2768_QA_SUBMIT__)throw Error("Local fixture unavailable");
  await port.__PAP2768_QA_SUBMIT__(intent);
 };
 const phase=state.phase;
 const turn=reviewStationTurn(state);
 const model:OpsReadModel={...unavailableOpsReadModel(),loaded:true,guests:[{id:"PAP2768-STUDENT-MOCK",name:"Học viên mẫu",initials:"HV",className:"Mỹ thuật mẫu",classTime:"16:00",room:"Phòng mẫu",guardian:"Người giám hộ mẫu"}],attendance:{"PAP2768-STUDENT-MOCK":phase==="WAITING"?"EXPECTED":phase==="FAREWELL"||phase==="DONE"?"LEFT":"ARRIVED"}};
 if(surface==="STATION")return <TosVNextStation onHome={onHome} desktop={desktop} centerName="Cần Thơ · Mẫu" centerId={GIFT_REVIEW_CENTER}
  authorizedCenterIds={[GIFT_REVIEW_CENTER]} model={model} initialTab="overview" localReview
  giftAdapter={turn?{turn,canChoose:true,submit}:undefined}/>;
 return <main data-tos-system className="pap2768-tv-only" aria-label="TV House Ambient">
  {phase==="CHOICE"||phase==="CONFIRMED"?<StudentHouseDressingReview state={state} viewerAllowed/>:<>
   <AmbientHouseRuntime actors={[]} showText={false}/>
   {(phase==="HELLO"||phase==="FAREWELL")&&<div className="pap2768-phase" data-gift-local-phase={phase}>{phase==="HELLO"?"Chào học viên mẫu!":"Hẹn gặp lại học viên mẫu!"}</div>}
  </>}
 </main>;
}
