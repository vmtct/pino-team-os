"use client";
import {useEffect,useState} from "react";
import type {PresenceActor} from "@/app/pinoria-tv/presence-contract";
import type {WorkforceContext} from "@/lib/workforce-api";
import {giftChannel,giftSubject,resolveStickyGiftHint,type StickyGiftHint} from "@/lib/pap2768-center-gift";
import {readReceptionDay} from "@/lib/tos-reception-day-api";
import {STUDENT_HOUSE_STAGE_HOST} from "@/lib/pap2768-student-house-stage-contract";
import {createLiveGiftTvPort} from "@/lib/pap2768-student-house-live-tv-port";
import type {NativeLiveGiftTvMount,NativeTvSceneScope} from "@/lib/pap2768-student-house-native-tv-mount";

async function viewer(centerId:string,signal:AbortSignal){
 const response=await fetch("/api/workforce/context",{signal,cache:"no-store",credentials:"same-origin",redirect:"error"});
 if(!response.ok)throw Error();
 const ctx:WorkforceContext=(await response.json()).data;
 const centers=ctx.centers.filter(c=>c.id===centerId);
 if(ctx.founderMode!==false||!ctx.userId||!ctx.staffMemberId||centers.length!==1)throw Error();
 return {actorId:ctx.userId,staffMemberId:ctx.staffMemberId,zone:centers[0].timeZone};
}

export function useCenterGiftTv(centerId:string,policyRef:string|undefined,inside:readonly PresenceActor[],scene:NativeTvSceneScope|null,enabled:boolean){
 const [hint,setHint]=useState<{center:string;visit:string}|null>(null);
 const [sticky,setSticky]=useState<StickyGiftHint|null>(null);
 const [live,setLive]=useState<{key:string;signal:AbortSignal;mount:NativeLiveGiftTvMount}|null>(null);
 const active=enabled&&!!centerId&&policyRef==="tvp2-house-ambient-"+centerId&&
  typeof window!=="undefined"&&window.location.origin==="https://"+STUDENT_HOUSE_STAGE_HOST;
 useEffect(()=>{
  if(!active){setSticky(null);return;}
  setSticky(current=>resolveStickyGiftHint(current,centerId,inside,scene,Date.now()));
 },[active,centerId,inside,scene]);
 useEffect(()=>{
  if(!active||!sticky)return;
  const remaining=Math.max(0,sticky.expiresAt-Date.now());
  const timer=setTimeout(()=>setSticky(current=>current?.visit===sticky.visit&&current.expiresAt===sticky.expiresAt?null:current),remaining);
  return ()=>clearTimeout(timer);
 },[active,sticky]);
 useEffect(()=>{
  if(!active||typeof BroadcastChannel==="undefined")return;
  const channel=new BroadcastChannel(giftChannel(centerId));
  let timer:ReturnType<typeof setTimeout>;
  channel.onmessage=({data})=>{
   clearTimeout(timer);
   setHint(typeof data==="string"&&data.length===36?{center:centerId,visit:data}:null);
   timer=setTimeout(()=>setHint(null),30000);
  };
  return ()=>{clearTimeout(timer);channel.close();};
 },[active,centerId]);
 const effectiveHint=(hint?.center===centerId?hint.visit:null)??(sticky?.center===centerId?sticky.visit:null);
 const subject=active?giftSubject(inside,scene,effectiveHint):null;
 const {selfId,visitId,openedAt,studentProfileId,sourceType}=subject??{};
 const key=subject?JSON.stringify([centerId,policyRef,selfId,visitId,openedAt,studentProfileId,sourceType]):"";
 useEffect(()=>{
  if(!key||!visitId||!selfId||!policyRef||!openedAt)return;
  const life=new AbortController(),signal=life.signal;
  async function mount(visit:string,self:string,policy:string){
   const actor=await viewer(centerId,signal);
   let profile=studentProfileId;
   if(!profile&&sourceType!=="TIMEKEEPING_SESSION"){
    const day=new Intl.DateTimeFormat("en-CA",{timeZone:actor.zone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    const roster=await readReceptionDay(centerId,day,signal);
    const matching=Object.values(roster.activeVisits).filter(v=>v.id===visit&&v.checkedInAt===openedAt);
    if(matching.length!==1){console.warn("[PinoriaTV:Gift] arrival-desk match count",matching.length);return;}
    profile=matching[0].studentProfileId;
   }
   signal.throwIfAborted();
   const admission={environment:"staging",isolatedReview:true,canView:true,centerId,policyRef:policy,
    actorId:actor.actorId,staffMemberId:actor.staffMemberId,selfId:self,visitId:visit,sourceType,studentProfileId:sourceType==="TIMEKEEPING_SESSION"?null:profile!} as const;
   // The existing read port independently validates published policy, current
   // presence and Core Wearing before displaying any item. No command path.
   const port=createLiveGiftTvPort(admission,{origin:window.location.origin,fetch:(input,init)=>window.fetch(input,init),
    verifyViewer:async s=>{
     signal.throwIfAborted();
     const current=await viewer(centerId,s);
     signal.throwIfAborted();
     if(current.actorId!==actor.actorId||current.staffMemberId!==actor.staffMemberId)throw Error();
     return {...admission,surface:"TV" as const};
    }});
   setLive({key,signal,mount:{admission,readLive:port.read}});
  }
  void mount(visitId,selfId,policyRef).catch((error)=>{
    if(!signal.aborted){
      console.warn("[PinoriaTV:Gift] mount skipped",error instanceof Error?error.message:"unknown");
      setLive(null);
    }
  });
  return ()=>life.abort();
 },[key,centerId,policyRef,visitId,selfId,openedAt,studentProfileId,sourceType]);
 return key&&live?.key===key&&!live.signal.aborted?live.mount:undefined;
}
