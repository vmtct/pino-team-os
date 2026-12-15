"use client";
import {useEffect,useMemo,useState} from "react";
import type {NativeGiftStageProof} from "@/lib/pap2768-student-house-native-stage";
import {verifyNativeGiftStageClient} from "@/lib/pap2768-student-house-native-stage-client";
import {createLiveGiftStationPort} from "@/lib/pap2768-student-house-live-station-port";
import {createLiveGiftTvPort} from "@/lib/pap2768-student-house-live-tv-port";
import type {NativeLiveGiftTvMount} from "@/lib/pap2768-student-house-native-tv-mount";
import type {NativeAsyncTvReadAdmission} from "@/lib/pap2768-student-house-native-async-tv-read";
import type {StationGiftAdapter} from "./StationHouseGift";
import type {PresenceActor} from "@/app/pinoria-tv/presence-contract";
import {STUDENT_HOUSE_STAGE_HOST} from "@/lib/pap2768-student-house-stage-contract";

const origin="https://"+STUDENT_HOUSE_STAGE_HOST;
const liveFetch:typeof fetch=(input,init)=>fetch(input,init);
const verifier=(proof:NativeGiftStageProof)=>(signal:AbortSignal)=>verifyNativeGiftStageClient(new URL(window.location.href),proof,signal);
export function useNativeGiftStageStation(proof:NativeGiftStageProof|undefined,enabled:boolean,localDate:string):StationGiftAdapter|undefined{
 const [current,setCurrent]=useState<Readonly<{proof:NativeGiftStageProof;date:string;adapter:StationGiftAdapter}>|null>(null);
 useEffect(()=>{
  setCurrent(null);
  if(!enabled||!proof||proof.surface!=="STATION")return;
  const life=new AbortController(),port=createLiveGiftStationPort({origin,proof,verify:verifier(proof),fetch:liveFetch},localDate);
  let refreshing=false,submitting=false,epoch=0;
  const resolved=new Set<string>();
  const hide=()=>{if(!life.signal.aborted)setCurrent(null);};
  const refresh=async()=>{
   if(life.signal.aborted||refreshing||submitting||document.visibilityState==="hidden")return;
   refreshing=true;const cycle=++epoch;
   try{
    const snapshot=await port.read(life.signal);
    if(life.signal.aborted||cycle!==epoch)return;
    if(!snapshot?.turn||resolved.has(snapshot.scope.visitId)){hide();return;}
    setCurrent({proof,date:localDate,adapter:{turn:snapshot.turn,canChoose:true,presentation:"ASYNC_WEARING",submit:async intent=>{
     if(life.signal.aborted||submitting||document.visibilityState==="hidden"||resolved.has(intent.visitId))throw Error("Gift review no longer current");
     submitting=true;epoch++;
     try{const visit=await port.submit(intent,life.signal);resolved.add(visit);hide();}
     catch(e){if(!life.signal.aborted)void refresh();throw e;}
     finally{submitting=false;}
    }}});
   }catch{hide();}finally{refreshing=false;}
  };
  const visible=()=>{epoch++;hide();if(document.visibilityState!=="hidden")void refresh();};
  void refresh();const timer=window.setInterval(()=>void refresh(),1800);
  document.addEventListener("visibilitychange",visible);window.addEventListener("focus",visible);
  return()=>{life.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",visible);window.removeEventListener("focus",visible);};
 },[proof,enabled,localDate]);
 return enabled&&current?.proof===proof&&current?.date===localDate?current.adapter:undefined;
}
/** The native TV host has independently read Presence. Discover only its
 * exact configured Self and the single real STUDENT_VISIT source. */
export function useNativeGiftStageTv(proof:NativeGiftStageProof|undefined,centerId:string,policyRef:string|undefined,inside:readonly PresenceActor[],enabled:boolean):NativeLiveGiftTvMount|undefined{
 const candidates=proof&&enabled&&proof.surface==="TV"&&centerId===proof.centerId&&policyRef==="tvp2-house-ambient-"+centerId?inside.filter(a=>a.pinoriaSelfId===proof.selfId&&a.actorType==="LEARNER"&&(!a.experience||a.experience.studentProfileId===proof.studentProfileId)):[];
 const sources=candidates.length===1?candidates[0].sources.filter(s=>s.sourceType==="STUDENT_VISIT"&&s.actorType==="LEARNER"):[];
 const visitId=sources.length===1?sources[0].sourceId:null,checkedInAt=sources.length===1?sources[0].openedAt:null;
 return useMemo(()=>{
  if(!proof||!enabled||!visitId||!checkedInAt||!policyRef)return undefined;
  try{
   const admission:NativeAsyncTvReadAdmission={environment:"staging",canView:true,isolatedReview:true,actorId:proof.actorId,staffMemberId:proof.staffMemberId,centerId,policyRef,studentProfileId:proof.studentProfileId,selfId:proof.selfId,visitId};
   const live=createLiveGiftTvPort(admission,{origin,verifyViewer:verifier(proof),fetch:liveFetch});
   return {admission,readLive:live.read};
  }catch{return undefined;}
 },[proof,enabled,centerId,policyRef,visitId,checkedInAt]);
}
