"use client";
import type {ReactEventHandler} from "react";
import {tvAvatarViewport} from "@/lib/pap1380-house-avatar-viewport";
import {avatarLayerSource,selectAvatarLayers,type AvatarImageLayer,type AvatarRenderMode} from "@/lib/pap2936-avatar-presentation";
import {useAvatarBlink} from "./useAvatarBlink";
import {markTvWing} from "@/lib/pap2926-tv-wing";
// Keep SVG styling with the shared renderer, including standalone consumers.
const wingCss=".pinoria-shared-avatar [data-tv-wing]{transform-box:fill-box;transform-origin:center}@media(prefers-reduced-motion:no-preference){.pinoria-shared-avatar [data-tv-wing]{animation:pinoriaSharedWingFlap 1.8s ease-in-out infinite}.pinoria-shared-avatar[data-house-square=\"true\"] [data-tv-wing]{animation-duration:2.88s}}@keyframes pinoriaSharedWingFlap{0%,75%,100%{scale:1 1}38%{scale:.68 1}}";

export type SharedAvatarLayer = AvatarImageLayer & Readonly<{
  key:string;rearHeadwearSrc?:string;itemId?:string|null;opacity:number;x:number;y:number;scale:number;rotation:number;
  imageX:number;imageY:number;width:number;height:number;preserveAspectRatio:"none"|"xMidYMid meet";
}>;

/** The surface supplies an authorized, ordered projection and retains its motion/anchor. */
export function SharedAvatarSprite({layers,mode,revisionKey,className,houseSquare=false,onLayerLoad,identity,markAuraRing=true}:{
  layers:readonly SharedAvatarLayer[];
  mode:AvatarRenderMode;
  revisionKey:string;
  className?:string;
  houseSquare?:boolean;
  markAuraRing?:boolean;
  onLayerLoad?:(layer:SharedAvatarLayer,event:Parameters<ReactEventHandler<SVGImageElement>>[0])=>void;
  identity?:Readonly<{selfId?:string;wearingVersion?:number|string;characterState?:string}>;
}){
  const face=layers.find(layer=>layer.slot==="FACE");
  const selected=selectAvatarLayers(layers,mode);
  const hat=selected.find(l=>l.slot==="HEADWEAR"&&l.rearHeadwearSrc);
  const ordered=[...selected];
  if(hat?.rearHeadwearSrc){
    const first=ordered.findIndex(l=>!["BACK","AURA_GROUND","AURA_BACK"].includes(l.slot));
    ordered.splice(first,0,{...hat,key:hat.key+"-behind",slot:"HEADWEAR_REAR",src:hat.rearHeadwearSrc});
  }
  const blink=useAvatarBlink(face?.closeEyeSrc,true,revisionKey);
  return <svg {...tvAvatarViewport(houseSquare)} data-house-square={houseSquare?"true":undefined}
    preserveAspectRatio="xMidYMid meet" className={["pinoria-shared-avatar",className].filter(Boolean).join(" ")} role="img" aria-label="Avatar"
    data-canonical-wearing={identity?.selfId} data-wearing-version={identity?.wearingVersion} data-character-state={identity?.characterState}>
    {layers.some(layer=>layer.slot==="BACK")&&<style>{wingCss}</style>}
    {ordered.map(layer=><g key={layer.key} data-wearing-slot={layer.slot}
      data-wearing-item={layer.itemId??undefined} opacity={layer.opacity}
      transform={`translate(${layer.x} ${layer.y}) rotate(${layer.rotation}) scale(${layer.scale})`}>
      <image href={avatarLayerSource(layer,blink.closed,blink.decodedCloseEye)}
        onLoad={event=>{if(layer.slot==="BACK"||(markAuraRing&&layer.slot==="AURA_BACK"))void markTvWing(event.currentTarget);onLayerLoad?.(layer,event)}}
        x={layer.imageX} y={layer.imageY} width={layer.width} height={layer.height}
        preserveAspectRatio={layer.preserveAspectRatio} aria-hidden="true"/>
    </g>)}
  </svg>;
}
