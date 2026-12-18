"use client";
import {markTvWing} from "@/lib/pap2926-tv-wing";
import {useEffect,useRef,useState} from "react";
import {canReadTvAvatar,presenceAvatarScopes,tvAvatarKey,loadAvatarFrame,type AvatarFrame,type AvatarScope} from "@/lib/pap1380-tv-presence-avatar";
import {tvAvatarViewport} from "@/lib/pap1380-house-avatar-viewport";
import type {PresenceActor} from "./presence-contract";
export function useTvPresenceAvatar(centerId:string,policyRef:string|undefined,actors:readonly PresenceActor[],enabled:boolean){
 const on=enabled&&typeof window!=="undefined"&&canReadTvAvatar(centerId,policyRef,window.location.host);
 const scopes=on&&policyRef?presenceAvatarScopes(centerId,policyRef,actors):[];
 const scopeJson=JSON.stringify(scopes);
 const cache=useRef(new Map<string,AvatarFrame>());
 const [frames,setFrames]=useState<ReadonlyMap<string,AvatarFrame>>(new Map());
 useEffect(()=>{
  const list=JSON.parse(scopeJson) as AvatarScope[],active=new Set(list.map(tvAvatarKey));
  for(const key of cache.current.keys())if(!active.has(key))cache.current.delete(key);
  setFrames(new Map(cache.current));
  if(!list.length)return;
  const controller=new AbortController();
  let running=false;
  async function refresh(){
   if(running||controller.signal.aborted)return;running=true;
   // At most two actors in flight; layers within each actor use bounded parallel media reads.
   let cursor=0;
   async function worker(){while(cursor<list.length&&!controller.signal.aborted){const s=list[cursor++]!,key=tvAvatarKey(s);
    const frame=await loadAvatarFrame(s,controller.signal,cache.current.get(key),fetch,()=>{if(!controller.signal.aborted){cache.current.delete(key);setFrames(new Map(cache.current));}});
    if(controller.signal.aborted)return;
    if(frame)cache.current.set(key,frame);else cache.current.delete(key);
    setFrames(new Map(cache.current));
   }}
   try{await Promise.all([worker(),worker()]);}finally{running=false}
  }
  void refresh();const timer=window.setInterval(()=>void refresh(),15000);
  return()=>{controller.abort();window.clearInterval(timer)};
 },[scopeJson]);
 const allowed=new Set(scopes.map(tvAvatarKey));
 return {enabled:on,frame:(s:Pick<AvatarScope,"selfId"|"sourceType"|"sourceId">)=>{const k=tvAvatarKey(s);return allowed.has(k)?frames.get(k):undefined}};
}
export function TvPresenceAvatarSprite({frame,className,houseSquare=false}:{frame:AvatarFrame;className?:string;houseSquare?:boolean}){
 return <svg {...tvAvatarViewport(houseSquare)} data-house-square={houseSquare?"true":undefined} preserveAspectRatio="xMidYMid meet" className={className} role="img" aria-label="Avatar" data-character-state="canonical-self">
  {frame.layers.map(l=><g key={l.slot} data-wearing-slot={l.slot} opacity={l.opacity} transform={`translate(${l.x} ${l.y}) rotate(${l.rotation}) scale(${l.scale})`}>
   <image href={l.src} onLoad={l.slot==="BACK" || l.slot==="AURA_BACK" ? event=>{void markTvWing(event.currentTarget)} : undefined} x={l.imageX} y={l.imageY} width={l.width} height={l.height} preserveAspectRatio={l.slot==="CHAR_BASE"?"none":"xMidYMid meet"} aria-hidden="true"/>
  </g>)}
 </svg>;
}
