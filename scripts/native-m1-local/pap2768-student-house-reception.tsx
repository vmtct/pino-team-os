"use client";
/** PAP-2768 — local-only synthetic reception adapter. Native components stay
 * identical to the operational reception; fixture commands never call Core. */
import {useCallback,useEffect,useMemo,useState} from "react";
import {TosVNextFrame,TosVNextAppHeader} from "@/app/components/tos-ds";
import ReceptionV4Presentation from "@/app/components/tos-vnext/ReceptionV4Presentation";
import {ReceptionHouseCheckIn} from "@/app/components/tos-vnext/ReceptionHouseCheckIn";
import {ReceptionHandoverPanel} from "@/app/components/tos-vnext/ReceptionHandoverPanel";
import {unavailableOpsReadModel,type OpsReadModel} from "@/lib/tos-ops-v4-view-model";
import {GIFT_REVIEW_CENTER,GIFT_REVIEW_VISIT} from "@/lib/pap2768-student-house-gift-review";
import {localGiftPresence,type LocalGiftState} from "@/lib/pap2768-student-house-local-async-port";
import type {GiftReviewPhase} from "@/lib/pap2768-student-house-async-review";
import type {ReceptionLearner,ReceptionHouseCheckIn as CheckInResult,ReceptionHouseCheckOut as CheckOutResult,ReceptionHouseCheckOutInput,PickupScope,PickupOption} from "@/lib/tos-reception-house-api";

export const LOCAL_GIFT_STUDENT="00000000-0000-7000-8000-000000000086";
export const LOCAL_GIFT_PARENT="00000000-0000-7000-8000-000000000087";
export type LocalReceptionRequest=
 | {kind:"SEARCH";centerId:string;query:string}
 | {kind:"CHECK_IN";input:{centerId:string;studentProfileId:string;checkedInAt:string};key:string}
 | {kind:"PICKUP_OPTIONS";scope:PickupScope}
 | {kind:"CHECK_OUT";input:ReceptionHouseCheckOutInput;key:string};
type LocalPort=Window&{__PAP2768_QA_ASYNC_STATE__?:()=>Promise<LocalGiftState>;__PAP2768_QA_RECEPTION__?:(request:LocalReceptionRequest)=>Promise<unknown>};
const localKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("");
const localDate=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const request=async<T,>(q:LocalReceptionRequest):Promise<T>=>{
 const port=window as LocalPort;
 if(self.origin!=="null"||!port.__PAP2768_QA_RECEPTION__)throw Error("Isolated local fixture unavailable");
 return await port.__PAP2768_QA_RECEPTION__(q) as T;
};
const api={
 search:async(centerId:string,query:string,signal?:AbortSignal)=>{
  signal?.throwIfAborted();if(centerId!==GIFT_REVIEW_CENTER)throw Error("Fixture Center mismatch");
  const rows=await request<ReceptionLearner[]>({kind:"SEARCH",centerId,query});
  signal?.throwIfAborted();
  if(!Array.isArray(rows)||rows.length>1||rows.some(r=>r.studentProfileId!==LOCAL_GIFT_STUDENT||r.displayName!=="Học viên mẫu"||(r.openVisit&&r.openVisit.id!==GIFT_REVIEW_VISIT)))throw Error("Fixture learner mismatch");
  return rows;
 },
 checkIn:async(input:{centerId:string;studentProfileId:string;checkedInAt:string},key:string)=>{
  if(input.centerId!==GIFT_REVIEW_CENTER||input.studentProfileId!==LOCAL_GIFT_STUDENT)throw Error("Fixture scope mismatch");
  const x=await request<CheckInResult>({kind:"CHECK_IN",input,key});
  if(x.visit.centerId!==input.centerId||x.visit.studentProfileId!==input.studentProfileId||x.visit.id!==GIFT_REVIEW_VISIT||x.visit.checkedInAt!==input.checkedInAt||x.visit.version!==1)throw Error("Fixture check-in unverified");
  return x;
 },
 pickupOptions:async(scope:PickupScope,signal?:AbortSignal)=>{
  signal?.throwIfAborted();if(scope.centerId!==GIFT_REVIEW_CENTER||scope.studentProfileId!==LOCAL_GIFT_STUDENT||scope.expectedVisitId!==GIFT_REVIEW_VISIT||scope.expectedVersion!==1)throw Error("Fixture pickup scope mismatch");
  const rows=await request<PickupOption[]>({kind:"PICKUP_OPTIONS",scope});
  signal?.throwIfAborted();if(!Array.isArray(rows)||rows.length!==1||rows[0].parentId!==LOCAL_GIFT_PARENT)throw Error("Fixture pickup mismatch");
  return rows;
 },
 checkOut:async(input:ReceptionHouseCheckOutInput,key:string)=>{
  if(input.centerId!==GIFT_REVIEW_CENTER||input.studentProfileId!==LOCAL_GIFT_STUDENT||input.expectedVisitId!==GIFT_REVIEW_VISIT||input.expectedVersion!==1||input.pickupProof.parentId!==LOCAL_GIFT_PARENT||input.pickupProof.identityVerified!==true)throw Error("Fixture handover mismatch");
  const x=await request<CheckOutResult>({kind:"CHECK_OUT",input,key});
  if(x.visit.id!==GIFT_REVIEW_VISIT||x.visit.centerId!==GIFT_REVIEW_CENTER||x.visit.studentProfileId!==LOCAL_GIFT_STUDENT||x.visit.checkedOutAt!==input.checkedOutAt||x.visit.version!==2||x.handover.relationshipId!==input.pickupProof.relationshipId||x.handover.identityVerified!==true)throw Error("Fixture checkout unverified");
  return x;
 }
};
export function StudentHouseLocalReception({welcome}:{welcome?:React.ReactNode}={}){
 const [phase,setPhase]=useState<GiftReviewPhase>("WAITING");
 const [revision,setRevision]=useState(0);
 const refresh=useCallback(()=>setRevision(x=>x+1),[]);
 useEffect(()=>{
  let live=true,flight=false;
  const poll=async()=>{const port=window as LocalPort;if(flight||!port.__PAP2768_QA_ASYNC_STATE__)return;flight=true;try{const state=await port.__PAP2768_QA_ASYNC_STATE__();if(live)setPhase(previous=>localGiftPresence(state,previous)??previous);}catch{}finally{flight=false;}};
  void poll();const timer=window.setInterval(()=>void poll(),180);
  return()=>{live=false;window.clearInterval(timer);};
 },[]);
 const arrived=phase!=="WAITING"&&phase!=="FAREWELL"&&phase!=="DONE";
 const model=useMemo<OpsReadModel>(()=>({...unavailableOpsReadModel(),loaded:true,guests:[{id:LOCAL_GIFT_STUDENT,name:"Học viên mẫu",initials:"HV",className:"Mỹ thuật mẫu",classTime:"16:00",room:"Phòng mẫu",guardian:"Người đón mẫu"}],attendance:{[LOCAL_GIFT_STUDENT]:arrived?"ARRIVED":phase==="WAITING"?"EXPECTED":"LEFT"}}),[arrived,phase]);
 return <TosVNextFrame app="reception" mode="mobile"><TosVNextAppHeader app="reception" station="QA" onHome={()=>location.assign("/tos")}/><ReceptionV4Presentation centerName="QA" profileLabel="Staff" workDate={localDate()} shiftTime="Ca tiếp tân"
  model={model} initialReadOnly initialTab={welcome?"arrivals":"overview"} showDayList activityLoaded
  overviewScope={{EXPECTED:phase==="WAITING"?[LOCAL_GIFT_STUDENT]:[],ARRIVED:arrived?[LOCAL_GIFT_STUDENT]:[],LEFT:phase==="FAREWELL"||phase==="DONE"?[LOCAL_GIFT_STUDENT]:[]}}
  visitLookup={<>{welcome}<ReceptionHouseCheckIn centerId={GIFT_REVIEW_CENTER} houseApi={api} newCommandKey={localKey} onVisitChanged={refresh} visitRevision={revision}/></>}
  renderHandover={(_g,close)=>arrived?<ReceptionHandoverPanel scope={{centerId:GIFT_REVIEW_CENTER,studentProfileId:LOCAL_GIFT_STUDENT,expectedVisitId:GIFT_REVIEW_VISIT,expectedVersion:1}} houseApi={api} newCommandKey={localKey} onDone={()=>{refresh();close();}}/>:null}/></TosVNextFrame>;
}
