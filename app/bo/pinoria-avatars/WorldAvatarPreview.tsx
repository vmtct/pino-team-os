"use client";
/** PAP-2186: selected-Center World consumer, not a new renderer or a write route. */
import {useCallback,useEffect,useMemo,useState} from "react";
import {SelfLoadoutAtomicPreview} from "../../components/pinoria/SelfLoadoutPreview";
import type {AtomicSelfFrame} from "../../components/pinoria/atomic-self-preview-plan";
import {loadWorldPreviewFrame,reattestWorldPreviewFrame,type WorldPreviewFrame} from "./avatar-world-preview-frame";
import type {Scope} from "./avatar-world-contract";
type Result={key:string;frame:WorldPreviewFrame|null;status:"loading"|"ready"|"unavailable"};
export function WorldAvatarPreview({scope,loadoutVersion}:{scope:Scope;loadoutVersion:number}){
 const {selfId,centerId,studentProfileId}=scope;
 const key=JSON.stringify([selfId,centerId,studentProfileId,loadoutVersion]);
 const [result,setResult]=useState<Result|null>(null);
 useEffect(()=>{
  const ctl=new AbortController();let active=true;
  void Promise.resolve().then(async()=>{
   if(!active)return;
   setResult({key,frame:null,status:"loading"});
   try{
    const frame=await loadWorldPreviewFrame({selfId,centerId,studentProfileId},loadoutVersion,fetch,ctl.signal);
    if(active&&!ctl.signal.aborted)setResult({key,frame,status:frame?"ready":"unavailable"});
   }catch{if(active&&!ctl.signal.aborted)setResult({key,frame:null,status:"unavailable"})}
  });
  return ()=>{active=false;ctl.abort()};
 },[key,selfId,centerId,studentProfileId,loadoutVersion]);
 const loaded=result?.key===key&&result.status==="ready"?result.frame:null;
 const frame=useMemo<AtomicSelfFrame|null>(()=>loaded?{
  mode:loaded.descriptor.revision.setItemId===null?"loadout":"set",renderStack:loaded.descriptor.renderStack,
  layers:loaded.media.map(({layer,blob})=>({slot:layer.target.slot,itemId:layer.target.itemId,displayName:layer.displayName,positionX:layer.positionX,positionY:layer.positionY,scale:layer.scale,rotationDegrees:layer.rotationDegrees,index:layer.target.kind==="setMember"?layer.target.index:null,blob}))
 }:null,[loaded]);
 const reattest=useCallback(async(signal:AbortSignal)=>{
  if(!loaded)throw Error("FRAME_UNAVAILABLE");
  await reattestWorldPreviewFrame({selfId,centerId,studentProfileId},loadoutVersion,loaded.descriptor,fetch,signal);
 },[loaded,selfId,centerId,studentProfileId,loadoutVersion]);
 if(result?.key===key&&result.status==="unavailable")return <p role="status">Avatar chưa khả dụng. Vui lòng tải lại World.</p>;
 if(!frame||!loaded)return <p role="status">Đang tải Avatar…</p>;
 return <SelfLoadoutAtomicPreview key={loaded.descriptor.fingerprint} frame={frame} reattest={reattest}/>;
}
