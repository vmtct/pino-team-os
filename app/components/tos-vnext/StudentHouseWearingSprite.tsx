"use client";
/** PAP-2768: presentation-only calibrated Wearing sprite, no command or receipt. */
import {AVATAR_CONTAIN_BOX,AVATAR_REFERENCE_BOX} from "@/lib/pinoria-avatar-calibration";
import {SharedAvatarSprite} from "@/app/components/pinoria/SharedAvatarSprite";
import {projectGiftWearing,type WearingRenderMedia,type WearingRenderLayer} from "@/lib/pap2768-student-house-wearing-projection";
import type {GiftWearing} from "@/lib/pap2768-student-house-async-review";
export function StudentHouseWearingSprite({wearing,media,className}:{wearing:GiftWearing|null;media:WearingRenderMedia;className?:string}){
 const layers=projectGiftWearing(wearing,media);
 if(!layers||!wearing)return null;
 return <StudentHouseProjectedWearingSprite wearing={wearing} layers={layers} className={className} includeCalibrationReference/>;
}
/** Only the typed, validated read projection supplies the layers. */
export function StudentHouseProjectedWearingSprite({wearing,layers,className,houseSquare=false,includeCalibrationReference=false}:{wearing:GiftWearing;layers:readonly WearingRenderLayer[];className?:string;houseSquare?:boolean;includeCalibrationReference?:boolean}){
 const projected=layers.filter(l=>includeCalibrationReference||l.slot!=="CHAR_BASE").map(l=>({...l,...(l.slot==="CHAR_BASE"?AVATAR_REFERENCE_BOX:AVATAR_CONTAIN_BOX)}));
 return <SharedAvatarSprite layers={projected} mode="aura" revisionKey={wearing.selfId+":"+wearing.version} className={className} houseSquare={houseSquare} markAuraRing={false} identity={{selfId:wearing.selfId,wearingVersion:wearing.version}}/>;
}
