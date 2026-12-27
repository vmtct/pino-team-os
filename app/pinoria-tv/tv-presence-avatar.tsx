"use client";
import {SharedAvatarSprite} from "@/app/components/pinoria/SharedAvatarSprite";
import {useEffect,useRef,useState} from "react";
import {canReadTvAvatar,presenceAvatarScopes,tvAvatarKey,loadAvatarFrame,type AvatarFrame,type AvatarScope} from "@/lib/pap1380-tv-presence-avatar";
import {createAvatarReaderV2Port,loadAvatarFrameV2,type AvatarFrameV2} from "@/lib/pap2936-avatar-frame-v2";
import type {PresenceActor} from "./presence-contract";
export function useTvPresenceAvatar(centerId:string,policyRef:string|undefined,actors:readonly PresenceActor[],enabled:boolean,contractVersion:1|2=1,display?:{displayId:string;sessionId:string}){
 const on=enabled&&typeof window!=="undefined"&&canReadTvAvatar(centerId,policyRef,window.location.host);
 const scopes=on&&policyRef?presenceAvatarScopes(centerId,policyRef,actors):[];
 const displayKey=JSON.stringify([centerId,display?.displayId,display?.sessionId,policyRef,contractVersion,on]);
 const binding=useRef(displayKey);
 const scopeJson=JSON.stringify(scopes);
 const cache=useRef(new Map<string,AvatarFrame|AvatarFrameV2>());
 const [frames,setFrames]=useState<ReadonlyMap<string,AvatarFrame|AvatarFrameV2>>(new Map());
 const isV2=(f:AvatarFrame|AvatarFrameV2|undefined):f is AvatarFrameV2=>!!f&&"contractVersion" in f&&f.contractVersion===2;
 useEffect(()=>{
  if(binding.current!==displayKey){cache.current.clear();binding.current=displayKey;}
  const list=JSON.parse(scopeJson) as AvatarScope[],active=new Set(list.map(tvAvatarKey));
  for(const key of cache.current.keys())if(!active.has(key)||isV2(cache.current.get(key))!==(contractVersion===2))cache.current.delete(key);
  setFrames(new Map(cache.current));
  if(!list.length)return;
  const controller=new AbortController();
  let running=false;const portV2=contractVersion===2?createAvatarReaderV2Port(fetch,display):null;
  async function refresh(){
   if(running||controller.signal.aborted)return;running=true;
   // At most two actors in flight; layers within each actor use bounded parallel media reads.
   let cursor=0;
   async function worker(){while(cursor<list.length&&!controller.signal.aborted){const s=list[cursor++]!,key=tvAvatarKey(s);
    const prior=cache.current.get(key),invalidate=()=>{if(!controller.signal.aborted){cache.current.delete(key);setFrames(new Map(cache.current));}};
    const frame=portV2?await loadAvatarFrameV2(s,controller.signal,isV2(prior)?prior:undefined,portV2,invalidate):await loadAvatarFrame(s,controller.signal,isV2(prior)?undefined:prior,fetch,invalidate);
    if(controller.signal.aborted)return;
    // Unchanged projections retain identity; avoid repainting the entire
    // roster once per actor on every periodic fingerprint check.
    if((frame??undefined)===cache.current.get(key))continue;
    if(frame)cache.current.set(key,frame);else cache.current.delete(key);
    setFrames(new Map(cache.current));
   }}
   try{await Promise.all([worker(),worker()]);}finally{running=false}
  }
  void refresh();const timer=window.setInterval(()=>void refresh(),15000);
  return()=>{controller.abort();window.clearInterval(timer)};
 },[scopeJson,contractVersion,displayKey]);
 const allowed=new Set(scopes.map(tvAvatarKey));
 return {enabled:on,frame:(s:Pick<AvatarScope,"selfId"|"sourceType"|"sourceId">)=>{const k=tvAvatarKey(s);const frame=frames.get(k);return binding.current===displayKey&&allowed.has(k)&&isV2(frame)===(contractVersion===2)?frame:undefined}};
}
export function TvPresenceAvatarSprite({frame,className,houseSquare=false}:{frame:AvatarFrame;className?:string;houseSquare?:boolean}){
 const layers=frame.layers.filter(l=>l.slot!=="CHAR_BASE").map(l=>({...l,key:l.slot,preserveAspectRatio:"xMidYMid meet" as const}));
 return <SharedAvatarSprite layers={layers} mode="aura" revisionKey={frame.fingerprint} className={className} houseSquare={houseSquare} identity={{characterState:"canonical-self"}}/>;
}
