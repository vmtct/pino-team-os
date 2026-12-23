/** PAP-2768: local review projection of canonical eight-slot Wearing.
 * Only authorized, pinned media bytes supplied by the fixture harness are used.
 * No catalog URL, legacy Character Variant, ownership writer or request receipt.
 */
import {GIFT_WEAR_SLOTS,type GiftWearSlot,type GiftWearing} from "./pap2768-student-house-async-review";
import {AVATAR_CANVAS,avatarItemGeometry} from "./pinoria-avatar-calibration";
import type {DressingItem} from "./pinoria-tv-dressing-read";
// Same public base as app/components/pinoria/SelfLoadoutPreview.tsx.
export const CANONICAL_CHAR_BASE_URL="https://assets.pinohouse.art/pinoria/char-base.png";
export const WEARING_CANVAS=AVATAR_CANVAS;
export const WEARING_RENDER_STACK=["AURA_GROUND","AURA_BACK","BACK","CHAR_BASE","OUTFIT","HAIR","FACE","HEADWEAR","PATH_MARK"] as const;
type ImageBytes=DressingItem["image"];
export type WearingMedia=Readonly<{
 itemId:string;slot:GiftWearSlot;revision:number;status:"PUBLISHED";
 parts?:Readonly<{front:ImageBytes;back:ImageBytes}>;image:ImageBytes;positionX:number;positionY:number;scale:number;rotationDegrees:number|null;
}>;
export type WearingRenderMedia=Readonly<{base:ImageBytes;items:readonly WearingMedia[]}>;
export type WearingRenderLayer=Readonly<{
 key:string;slot:GiftWearSlot|"CHAR_BASE";itemId:string|null;src:string;rearHeadwearSrc?:string;opacity:number;
 x:number;y:number;scale:number;rotation:number;
}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const validImage=(i:ImageBytes)=>!!i&&["image/png","image/webp"].includes(i.mimeType)&&typeof i.bytesBase64==="string"&&i.bytesBase64.length>0&&i.bytesBase64.length<=13981016&&i.bytesBase64.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(i.bytesBase64);
const src=(i:ImageBytes)=>"data:"+i.mimeType+";base64,"+i.bytesBase64;
const validMedia=(i:WearingMedia)=>!!i&&uuid.test(i.itemId)&&i.status==="PUBLISHED"&&Number.isSafeInteger(i.revision)&&i.revision>0&&GIFT_WEAR_SLOTS.includes(i.slot)&&validImage(i.image)&&
 Number.isFinite(i.positionX)&&Math.abs(i.positionX)<=1&&Number.isFinite(i.positionY)&&Math.abs(i.positionY)<=1&&Number.isFinite(i.scale)&&i.scale>0&&i.scale<=10&&
 (i.rotationDegrees===null||Number.isFinite(i.rotationDegrees)&&Math.abs(i.rotationDegrees)<=360);
/** Same normalized 270x480 composition and immutable z-order as BO Self Loadout.
 * Missing or contradictory media fails closed for the whole sprite, not a partial equip.
 * This consumes Wearing read state only; neither selected nor queued items are projected.
 */
export function projectGiftWearing(wearing:GiftWearing|null,media:WearingRenderMedia):readonly WearingRenderLayer[]|null{
 if(!media||!validImage(media.base))return null;
 return projectWithBase(wearing,media.items,src(media.base));
}
/** Actual TV uses the existing public CHAR_BASE, never a synthetic base image. */
export function projectLiveGiftWearing(wearing:GiftWearing|null,items:readonly WearingMedia[]):readonly WearingRenderLayer[]|null{
 return projectWithBase(wearing,items,CANONICAL_CHAR_BASE_URL);
}
function projectWithBase(wearing:GiftWearing|null,items:readonly WearingMedia[],base:string):readonly WearingRenderLayer[]|null{
 if(!wearing||!uuid.test(wearing.selfId)||!Number.isSafeInteger(wearing.version)||wearing.version<0||
  !wearing.slots||Object.keys(wearing.slots).length!==GIFT_WEAR_SLOTS.length||
  !GIFT_WEAR_SLOTS.every(s=>Object.hasOwn(wearing.slots,s)&&(wearing.slots[s]===null||uuid.test(wearing.slots[s]!)))||
  !["HAIR","FACE","OUTFIT"].every(s=>wearing.slots[s as GiftWearSlot]!==null)||
  !Array.isArray(items)||items.length>32||!items.every(validMedia)||
  new Set(items.map(i=>i.itemId)).size!==items.length)return null;
 const map=new Map(items.map(i=>[i.itemId,i]));
 const out:WearingRenderLayer[]=[];
 for(const slot of WEARING_RENDER_STACK){
  if(slot==="CHAR_BASE"){out.push({key:"CHAR_BASE",slot,itemId:null,src:base,opacity:.35,x:135,y:240,scale:1,rotation:0});continue;}
  const itemId=wearing.slots[slot];if(itemId===null)continue;
  const i=map.get(itemId);if(!i||i.slot!==slot)return null;
  if(i.parts&&(slot!=="HEADWEAR"||!validImage(i.parts.front)||!validImage(i.parts.back)))return null;
  out.push({key:slot+":"+i.itemId+":"+i.revision,slot,itemId,src:src(i.parts?.front??i.image),...(i.parts?{rearHeadwearSrc:src(i.parts.back)}:{}),opacity:1,...avatarItemGeometry(i)!,scale:i.scale,rotation:i.rotationDegrees??0});
 }
 return out;
}
