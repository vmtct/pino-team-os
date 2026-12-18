/** PAP-1380: read-only Cần Thơ Staging logical TV Self composition. */
import {CANONICAL_CHAR_BASE_URL,WEARING_RENDER_STACK} from "./pap2768-student-house-wearing-projection";
import type {PresenceActor,PresenceActorType,PresenceSourceType} from "../app/pinoria-tv/presence-contract";
const CENTER="01a208c1-8909-7aee-891b-109558e986f9";
const ROOT="/api/tos-learning/pinoria/tv-policies/house-ambient/avatar-frame";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SLOT=WEARING_RENDER_STACK.filter(s=>s!=="CHAR_BASE");
type Slot=typeof SLOT[number];
export type AvatarScope={centerId:string;policyRef:string;selfId:string;actorType:PresenceActorType;sourceType:PresenceSourceType;sourceId:string};
type Layer={slot:Slot;positionX:number;positionY:number;scale:number;rotationDegrees:number|null};
export type AvatarDescriptor={fingerprint:string;layers:Layer[]};
export type AvatarMediaSize={width:number;height:number};
export type DecodedAvatarMedia=AvatarMediaSize & {src:string};
export type AvatarLayer={slot:Slot|"CHAR_BASE";src:string;x:number;y:number;scale:number;rotation:number;opacity:number;imageX:number;imageY:number;width:number;height:number};
export type AvatarFrame={fingerprint:string;layers:AvatarLayer[]};
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const number=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const hash=(x:unknown):x is string=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
export function canReadTvAvatar(centerId:string,policyRef:string|undefined,host:string):boolean{
 return host==="tos.staging.pinohouse.art"&&centerId===CENTER&&policyRef==="tvp2-house-ambient-"+CENTER;
}
export function tvAvatarKey(s:Pick<AvatarScope,"selfId"|"sourceType"|"sourceId">){return s.selfId+":"+s.sourceType+":"+s.sourceId}
export function presenceAvatarScopes(centerId:string,policyRef:string,actors:readonly PresenceActor[]):AvatarScope[]{
 const entries=actors.flatMap(a=>a.sources.map(source=>({centerId,policyRef,selfId:a.pinoriaSelfId,actorType:source.actorType,sourceType:source.sourceType,sourceId:source.sourceId,openedAt:source.openedAt})));
 return entries.sort((a,b)=>b.openedAt.localeCompare(a.openedAt)||tvAvatarKey(a).localeCompare(tvAvatarKey(b))).map(s=>({centerId:s.centerId,policyRef:s.policyRef,selfId:s.selfId,actorType:s.actorType,sourceType:s.sourceType,sourceId:s.sourceId}));
}
export function avatarFrameUrl(scope:AvatarScope,media?:{fingerprint:string;slot:Slot}):string|null{
 if(!canReadTvAvatar(scope.centerId,scope.policyRef,"tos.staging.pinohouse.art")||!uuid.test(scope.selfId)||!uuid.test(scope.sourceId)||
 !((scope.actorType==="LEARNER"&&scope.sourceType==="STUDENT_VISIT")||(scope.actorType==="STAFF"&&scope.sourceType==="TIMEKEEPING_SESSION")))return null;
 if(media&&(!hash(media.fingerprint)||!SLOT.includes(media.slot)))return null;
 return ROOT+(media?"/media":"")+"?"+new URLSearchParams({...scope,...media}).toString();
}
export function parseAvatarDescriptor(value:unknown):AvatarDescriptor|null{
 if(!record(value)||!record(value.data))return null;
 const v=value.data;if(!exact(v,["fingerprint","layers"])||!hash(v.fingerprint)||!Array.isArray(v.layers)||v.layers.length<3||v.layers.length>8)return null;
 const layers:Layer[]=[];
 for(const l of v.layers){
  if(!record(l)||!exact(l,["slot","positionX","positionY","scale","rotationDegrees"])||typeof l.slot!=="string"||!SLOT.includes(l.slot as Slot)||
   !number(l.positionX)||Math.abs(l.positionX)>1||!number(l.positionY)||Math.abs(l.positionY)>1||!number(l.scale)||l.scale<=0||l.scale>10||
   (l.rotationDegrees!==null&&(!number(l.rotationDegrees)||Math.abs(l.rotationDegrees)>360)))return null;
  layers.push({slot:l.slot as Slot,positionX:l.positionX,positionY:l.positionY,scale:l.scale,rotationDegrees:l.rotationDegrees});
 }
 if(new Set(layers.map(l=>l.slot)).size!==layers.length||!["HAIR","FACE","OUTFIT"].every(s=>layers.some(l=>l.slot===s)))return null;
 return {fingerprint:v.fingerprint,layers};
}
export function parseAvatarMedia(value:unknown,fingerprint:string,slot:Slot):string|null{
 if(!record(value)||!record(value.data))return null;const v=value.data;
 if(!exact(v,["fingerprint","slot","image"])||v.fingerprint!==fingerprint||v.slot!==slot||!record(v.image))return null;
 const i=v.image;
 if(!exact(i,["mimeType","byteSize","bytesBase64"])||(i.mimeType!=="image/png"&&i.mimeType!=="image/webp")||typeof i.bytesBase64!=="string"||
 typeof i.byteSize!=="number"||!Number.isSafeInteger(i.byteSize)||i.byteSize<1||i.byteSize>10485760||
 i.bytesBase64.length!==4*Math.ceil(i.byteSize/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(i.bytesBase64))return null;
 const padding=i.bytesBase64.endsWith("==")?2:i.bytesBase64.endsWith("=")?1:0;
 if(i.bytesBase64.length/4*3-padding!==i.byteSize)return null;
 return "data:"+i.mimeType+";base64,"+i.bytesBase64;
}
// Exact BO SelfLoadoutPreview drawCalibratedItem: 270x480 centered contain, 50%/52% origin.
export function avatarItemGeometry(l:Pick<Layer,"positionX"|"positionY">,size:AvatarMediaSize){
 if(!Number.isFinite(size.width)||!Number.isFinite(size.height)||size.width<=0||size.height<=0)return null;
 const fit=Math.min(270/size.width,480/size.height),width=size.width*fit,height=size.height*fit;
 return {x:135+l.positionX*270,y:480*.52+l.positionY*480,imageX:(270-width)/2-135,imageY:(480-height)/2-480*.52,width,height};
}
export function composeAvatarFrame(frame:AvatarDescriptor,media:ReadonlyMap<Slot,DecodedAvatarMedia>):AvatarFrame|null{
 const layers:AvatarLayer[]=[];
 for(const slot of WEARING_RENDER_STACK){
  if(slot==="CHAR_BASE"){layers.push({slot,src:CANONICAL_CHAR_BASE_URL,x:135,y:240,scale:1,rotation:0,opacity:.35,imageX:-135,imageY:-240,width:270,height:480});continue;}
  const l=frame.layers.find(x=>x.slot===slot);if(!l)continue;
  const item=media.get(slot);if(!item||!/^data:image\/(png|webp);base64,/.test(item.src))return null;
  const geometry=avatarItemGeometry(l,item);if(!geometry)return null;
  layers.push({slot,src:item.src,...geometry,scale:l.scale,rotation:l.rotationDegrees??0,opacity:1});
 }
 return {fingerprint:frame.fingerprint,layers};
}
// Decode each exact media URL before committing any sprite, including the public base.
export function decodeAvatarMedia(src:string,signal:AbortSignal):Promise<AvatarMediaSize>{
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(Error("AVATAR_DECODE_ABORTED"));return;}
  const img=new Image();img.decoding="async";let done=false;
  const finish=(error?:unknown)=>{if(done)return;done=true;clearTimeout(timer);signal.removeEventListener("abort",abort);if(error){img.src="";reject(error);}else if(img.naturalWidth>0&&img.naturalHeight>0){resolve({width:img.naturalWidth,height:img.naturalHeight});}else reject(Error("AVATAR_SIZE_INVALID"));};
  const abort=()=>finish(Error("AVATAR_DECODE_ABORTED"));const timer=setTimeout(()=>finish(Error("AVATAR_DECODE_TIMEOUT")),8000);
  signal.addEventListener("abort",abort,{once:true});img.src=src;void img.decode().then(()=>finish(),finish);
 });
}
export function shouldWaitForCanonicalArrival(scoped:boolean,gift:boolean,kind:string|undefined,phase:string|undefined,frame:AvatarFrame|undefined){return scoped&&!gift&&kind==="arrival"&&(phase==="performance"||phase==="handoff")&&!frame;}
export async function loadAvatarFrame(scope:AvatarScope,signal:AbortSignal,previous:AvatarFrame|undefined,fetcher:typeof fetch=fetch,invalidate:()=>void=()=>{},decode:typeof decodeAvatarMedia=decodeAvatarMedia):Promise<AvatarFrame|null>{
 const url=avatarFrameUrl(scope);if(!url)return null;
 const read=async(path:string)=>{const r=await fetcher(path,{signal,cache:"no-store",credentials:"same-origin"});return r.ok?await r.json():null};
 try{
  const frame=parseAvatarDescriptor(await read(url));if(!frame||signal.aborted){if(!signal.aborted)invalidate();return null;}
  if(previous?.fingerprint===frame.fingerprint)return previous;
  if(previous)invalidate();
  const entries=await Promise.all(frame.layers.map(async l=>{
   const u=avatarFrameUrl(scope,{fingerprint:frame.fingerprint,slot:l.slot});
   return [l.slot,u?parseAvatarMedia(await read(u),frame.fingerprint,l.slot):null] as const;
  }));
  if(signal.aborted||entries.some(([,v])=>v===null))return null;
  const valid=entries.filter((e):e is readonly [Slot,string]=>e[1]!==null);
  const [,decoded]=await Promise.all([decode(CANONICAL_CHAR_BASE_URL,signal),Promise.all(valid.map(async ([slot,src])=>[slot,{src,...await decode(src,signal)}] as const))]);
  if(signal.aborted)return null;
  return composeAvatarFrame(frame,new Map(decoded));
 }catch{return null}
}
