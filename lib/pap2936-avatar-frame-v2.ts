/** PAP-2936: opt-in reader candidate. No mounted route or automatic v1 upgrade.
 * Core producer must bind the opaque v2 fingerprint to the effective published
 * FACE alternate (including absence) and the existing stable frame revision.
 * The injected port is the existing authorized viewer boundary; never raw R2.
 */
import {avatarFrameUrl,composeAvatarFrame,decodeAvatarMedia,parseAvatarDescriptor,parseAvatarMedia,type AvatarDescriptor,type AvatarFrame,type AvatarScope,type DecodedAvatarMedia} from "./pap1380-tv-presence-avatar";
type Slot=AvatarDescriptor["layers"][number]["slot"];
type Variant="DEFAULT"|"CLOSE_EYE"|"HEAD_FRONT"|"HEAD_BACK";
type DescriptorV2=AvatarDescriptor&{closeEyeAvailable:boolean;headwearAvailable?:true};
export type AvatarFrameV2=Omit<AvatarFrame,"layers">&{contractVersion:2;scopeKey:string;closeEyeAvailable:boolean;layers:(AvatarFrame["layers"][number]&{closeEyeSrc?:string;rearHeadwearSrc?:string})[]};
export type AvatarReaderV2Port=Readonly<{
 readDescriptor:(scope:AvatarScope,signal:AbortSignal)=>Promise<unknown>;
 readMedia:(scope:AvatarScope,request:{fingerprint:string;slot:Slot;variant:Variant},signal:AbortSignal)=>Promise<unknown>;
}>;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function parseAvatarDescriptorV2(raw:unknown):DescriptorV2|null{
 if(!record(raw)||!record(raw.data))return null;
 const v=raw.data;
 if(!exact(v,["contractVersion","fingerprint","layers","closeEyeAvailable",...(v.headwearAvailable===true?["headwearAvailable"]:[])])||v.contractVersion!==2||typeof v.closeEyeAvailable!=="boolean")return null;
 const base=parseAvatarDescriptor({data:{fingerprint:v.fingerprint,layers:v.layers}});
 if(v.headwearAvailable===true&&!base?.layers.some(l=>l.slot==="HEADWEAR"))return null;
 return base?{...base,closeEyeAvailable:v.closeEyeAvailable,...(v.headwearAvailable===true?{headwearAvailable:true as const}:{})}:null;
}
export function parseAvatarMediaV2(raw:unknown,fingerprint:string,slot:Slot,variant:Variant):string|null{
 if((variant==="HEAD_FRONT"||variant==="HEAD_BACK")&&slot!=="HEADWEAR")return null;
 if(variant==="CLOSE_EYE"&&slot!=="FACE")return null;
 if(!record(raw)||!record(raw.data))return null;
 const v=raw.data;
 if(!exact(v,["contractVersion","fingerprint","slot","variant","image"])||v.contractVersion!==2||v.variant!==variant)return null;
 return parseAvatarMedia({data:{fingerprint:v.fingerprint,slot:v.slot,image:v.image}},fingerprint,slot);
}
/** Base remains all-or-nothing. Only an optional failed alternate is dropped.
 * No per-blink fetch; new published revision means a new fingerprint.
 * The caller must not reuse cache between authorized scope/contract versions.
 */
export async function loadAvatarFrameV2(scope:AvatarScope,signal:AbortSignal,previous:AvatarFrameV2|undefined,port:AvatarReaderV2Port,invalidate:()=>void=()=>{},decode:typeof decodeAvatarMedia=decodeAvatarMedia):Promise<AvatarFrameV2|null>{
 const scopeKey=avatarFrameUrl(scope);if(!scopeKey||signal.aborted)return null;
 try{
  const frame=parseAvatarDescriptorV2(await port.readDescriptor(scope,signal));
  if(!frame||signal.aborted){if(!signal.aborted)invalidate();return null;}
  if(previous?.contractVersion===2&&previous.scopeKey===scopeKey&&previous.fingerprint===frame.fingerprint&&previous.closeEyeAvailable===frame.closeEyeAvailable)return previous;
  if(previous)invalidate();
  const entries=await Promise.all(frame.layers.map(async l=>{
   const src=parseAvatarMediaV2(await port.readMedia(scope,{fingerprint:frame.fingerprint,slot:l.slot,variant:"DEFAULT"},signal),frame.fingerprint,l.slot,"DEFAULT");
   if(!src)throw Error("Invalid required avatar media");
   const media:DecodedAvatarMedia={src,...await decode(src,signal)};
   return [l.slot,media] as const;
  }));
  if(signal.aborted)return null;
  const map=new Map(entries),base=composeAvatarFrame(frame,map);
  if(!base)return null;
  let pair:{src:string;rearHeadwearSrc:string}|undefined;
  if(frame.headwearAvailable){
   const original=map.get("HEADWEAR");
   if(!original)throw Error("Missing HEADWEAR");
   const readPart=async(variant:"HEAD_FRONT"|"HEAD_BACK")=>{
    const part=parseAvatarMediaV2(await port.readMedia(scope,{fingerprint:frame.fingerprint,slot:"HEADWEAR",variant},signal),frame.fingerprint,"HEADWEAR",variant);
    if(!part||signal.aborted)throw Error("Incomplete headwear");
    const size=await decode(part,signal);
    if(size.width!==original.width||size.height!==original.height)throw Error("Headwear dimensions");
    return part;
   };
   const [src,rearHeadwearSrc]=await Promise.all([readPart("HEAD_FRONT"),readPart("HEAD_BACK")]);
   pair={src,rearHeadwearSrc};
  }
  let closeEyeSrc:string|undefined;
  if(frame.closeEyeAvailable){
   try{
    const alt=parseAvatarMediaV2(await port.readMedia(scope,{fingerprint:frame.fingerprint,slot:"FACE",variant:"CLOSE_EYE"},signal),frame.fingerprint,"FACE","CLOSE_EYE");
    if(alt&&!signal.aborted){
     const size=await decode(alt,signal),face=map.get("FACE");
     if(face&&size.width===face.width&&size.height===face.height)closeEyeSrc=alt;
    }
   }catch{/* Optional image unavailable: retain only the authorized Default. */}
  }
  if(signal.aborted)return null;
  return {...base,contractVersion:2,scopeKey,closeEyeAvailable:frame.closeEyeAvailable,layers:base.layers.map(l=>l.slot==="HEADWEAR"&&pair?{...l,...pair}:l.slot==="FACE"&&closeEyeSrc?{...l,closeEyeSrc}:l)};
 }catch{if(!signal.aborted)invalidate();return null;}
}

/** Explicit v2 same-origin port. No implicit negotiation or denial fallback. */
export function createAvatarReaderV2Port(fetcher:typeof fetch=fetch,display?:{displayId:string;sessionId:string}):AvatarReaderV2Port{
 async function read(scope:AvatarScope,signal:AbortSignal,media?:{fingerprint:string;slot:Slot;variant:Variant}){
  const base=avatarFrameUrl(scope,media?{fingerprint:media.fingerprint,slot:media.slot}:undefined);if(!base||signal.aborted||media?.variant==="CLOSE_EYE"&&media.slot!=="FACE")return null;
  const i=base.indexOf("?"),path=base.slice(0,i),query=new URLSearchParams(base.slice(i+1));
  if(media)query.set("variant",media.variant);
  if(display){
   const target="/api/tv/runtime/"+encodeURIComponent(display.displayId)+"/pinoria-house/avatar-frame?"+query.toString();
   const response=await fetcher(target,{signal,cache:"no-store",credentials:"same-origin",redirect:"error",headers:{"x-tv-session":display.sessionId}});
   return response.ok?await response.json():null;
  }
  const target=(media?path.slice(0,-"/media".length)+"/v2/media":path+"/v2")+"?"+query.toString();
  const r=await fetcher(target,{signal,cache:"no-store",credentials:"same-origin"});return r.ok?await r.json():null;
 }
 return {readDescriptor:(scope,signal)=>read(scope,signal),readMedia:(scope,media,signal)=>read(scope,signal,media)};
}

/** Gift projection may attach an alternate only if its own authorized
 * Default media and calibration match v2 FACE. No gift state mutation.
 */
export type GiftFaceDefault=Readonly<{src:string;positionX:number;positionY:number;scale:number;rotationDegrees:number|null}>;
export type GiftFaceBlinkCache=Readonly<{scopeKey:string;fingerprint:string;defaultFace:GiftFaceDefault;closeEyeSrc?:string}>;
const sameFace=(a:GiftFaceDefault,b:GiftFaceDefault)=>a.src===b.src&&a.positionX===b.positionX&&a.positionY===b.positionY&&a.scale===b.scale&&a.rotationDegrees===b.rotationDegrees;
export async function readGiftFaceBlink(scope:AvatarScope,face:GiftFaceDefault,signal:AbortSignal,port:AvatarReaderV2Port,previous?:GiftFaceBlinkCache,decode:typeof decodeAvatarMedia=decodeAvatarMedia):Promise<GiftFaceBlinkCache|null>{
 const scopeKey=avatarFrameUrl(scope);if(!scopeKey||signal.aborted||!/^data:image\/(png|webp);base64,/.test(face.src))return null;
 try{
  const d=parseAvatarDescriptorV2(await port.readDescriptor(scope,signal));if(!d||signal.aborted)return null;
  const f=d.layers.find(l=>l.slot==="FACE");if(!f||f.positionX!==face.positionX||f.positionY!==face.positionY||f.scale!==face.scale||f.rotationDegrees!==face.rotationDegrees)return null;
  if(previous?.scopeKey===scopeKey&&previous.fingerprint===d.fingerprint&&sameFace(previous.defaultFace,face))return previous;
  const base={scopeKey,fingerprint:d.fingerprint,defaultFace:{...face}};if(!d.closeEyeAvailable)return base;
  const src=parseAvatarMediaV2(await port.readMedia(scope,{fingerprint:d.fingerprint,slot:"FACE",variant:"DEFAULT"},signal),d.fingerprint,"FACE","DEFAULT");
  if(src!==face.src||signal.aborted)return null;
  try{const alt=parseAvatarMediaV2(await port.readMedia(scope,{fingerprint:d.fingerprint,slot:"FACE",variant:"CLOSE_EYE"},signal),d.fingerprint,"FACE","CLOSE_EYE");if(!alt)return signal.aborted?null:base;
   const [a,b]=await Promise.all([decode(src,signal),decode(alt,signal)]);if(signal.aborted)return null;return a.width===b.width&&a.height===b.height?{...base,closeEyeSrc:alt}:base;
  }catch{return signal.aborted?null:base;}
 }catch{return null;}
}
