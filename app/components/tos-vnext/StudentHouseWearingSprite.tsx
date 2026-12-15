"use client";
/** PAP-2768: presentation-only calibrated Wearing sprite, no command or receipt. */
import {projectGiftWearing,type WearingRenderMedia,type WearingRenderLayer} from "@/lib/pap2768-student-house-wearing-projection";
import type {GiftWearing} from "@/lib/pap2768-student-house-async-review";
export function StudentHouseWearingSprite({wearing,media,className}:{wearing:GiftWearing|null;media:WearingRenderMedia;className?:string}){
 const layers=projectGiftWearing(wearing,media);
 if(!layers||!wearing)return null;
 return <StudentHouseProjectedWearingSprite wearing={wearing} layers={layers} className={className}/>;
}
/** Only the typed, validated read projection supplies the layers. */
export function StudentHouseProjectedWearingSprite({wearing,layers,className}:{wearing:GiftWearing;layers:readonly WearingRenderLayer[];className?:string}){
 return <svg viewBox="0 0 270 480" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" className={className}
  role="img" aria-label="Avatar" data-canonical-wearing={wearing.selfId} data-wearing-version={wearing.version}>
  {layers.map(l=><g key={l.key} data-wearing-slot={l.slot} data-wearing-item={l.itemId??undefined} opacity={l.opacity} transform={`translate(${l.x} ${l.y}) rotate(${l.rotation}) scale(${l.scale})`}>
   <image href={l.src} x="-135" y="-240" width="270" height="480" preserveAspectRatio="none" aria-hidden="true"/>
  </g>)}
 </svg>;
}
