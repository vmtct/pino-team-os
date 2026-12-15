"use client";
import {useEffect,useState} from "react";
import {projectNativeAsyncTv,type NativeAsyncTvView} from "@/lib/pap2768-student-house-native-async-tv";
import {readNativeAsyncTvSnapshot} from "@/lib/pap2768-student-house-native-async-tv-read";
import type {GiftTvMount} from "@/lib/pap2768-student-house-native-tv-mount";
/** This hook is inert on normal TV routes. The optional port is mounted by
 * an independently authenticated, exact QA review host, never by URL alone.
 */
export function useNativeAsyncTvReview(mount:GiftTvMount|undefined,enabled:boolean):NativeAsyncTvView|null{
 const [projection,setProjection]=useState<Readonly<{mount:GiftTvMount;view:NativeAsyncTvView}>|null>(null);
 useEffect(()=>{
  setProjection(null);if(!mount||!enabled)return;
  const lifetime=new AbortController();
  let running=false,retired=false,cursor=0,previous:NativeAsyncTvView|null=null,round=0;
  const hide=()=>{if(!lifetime.signal.aborted)setProjection(null);};
  const refresh=async()=>{
   if(running||retired||lifetime.signal.aborted||document.visibilityState==="hidden")return;
   running=true;const ownRound=++round;
   try{
    if("readLive" in mount){
     const view=await mount.readLive(lifetime.signal,cursor);
     if(lifetime.signal.aborted||ownRound!==round)return;
     if(!view){hide();return;}
     cursor=view.cursor;previous=view;setProjection({mount,view});return;
    }
    const review=await mount.readReview(lifetime.signal);
    if(!review){hide();return;}
    const native=await readNativeAsyncTvSnapshot(mount.admission,mount.port,lifetime.signal,cursor,review.read.phase!=="AMBIENT");
    if(lifetime.signal.aborted||ownRound!==round)return;
    cursor=native.cursor;
    if(!native.present){if(previous)retired=true;hide();return;}
    const view=projectNativeAsyncTv(mount.admission,native.published,native.presence,native.dressing,review.seed,review.read,cursor,new Date(),previous);
    if(!view){hide();return;}
    previous=view;setProjection({mount,view});
   }catch{hide();}finally{running=false;}
  };
  const visibility=()=>{round++;hide();if(document.visibilityState!=="hidden")void refresh();};
  const focus=()=>{round++;hide();void refresh();};
  void refresh();const timer=window.setInterval(()=>void refresh(),1500);
  window.addEventListener("focus",focus);document.addEventListener("visibilitychange",visibility);
  return()=>{lifetime.abort();window.clearInterval(timer);window.removeEventListener("focus",focus);document.removeEventListener("visibilitychange",visibility);};
 },[mount,enabled]);
 return enabled&&projection&&projection.mount===mount?projection.view:null;
}
