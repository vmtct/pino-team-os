/** PAP-2768 / PAP-650 — M3 candidate, isolated contract preparation.
 * No review credential, mock endpoint, synthetic media, or frontend grant.
 * Native hosts must bind exact open Visit and real viewer/Staff authority.
 * Core independently re-admits every request. Not mounted until M2 admission.
 */
import {parseDressingProjection,type DressingItem} from "./pinoria-tv-dressing-read";
import {GIFT_WEAR_SLOTS,type GiftWearing,type GiftWearSlot} from "./pap2768-student-house-async-review";
import {WEARING_RENDER_STACK,type WearingMedia} from "./pap2768-student-house-wearing-projection";
export const GIFT_STATION="pinoria/student-house/gift";
export const GIFT_TV_WEARING="pinoria/tv-policies/house-ambient/gift-wearing";
export const GIFT_TV_MEDIA=GIFT_TV_WEARING+"/media";
export const GIFT_CORE_PATHS=[GIFT_STATION,GIFT_TV_WEARING,GIFT_TV_MEDIA] as const;
type Scope=Readonly<{centerId:string;visitId:string;visitVersion:number;policyRef:string;selfId:string}>;
export type GiftLiveScope=Scope;
export type GiftTvDiscoveryScope=Omit<Scope,"visitVersion">;
type Receipt=Readonly<{visitId:string;state:"PENDING"|"SKIPPED"|"COMMITTED"|"FAILED";itemId:string|null;failureCode:string|null}>;
export type GiftLiveChoice=Readonly<{scope:Scope;phase:"CHOICE";offerToken:string;items:readonly DressingItem[]}>;
type StationRead=GiftLiveChoice|Readonly<{scope:Scope;phase:"RESOLVED";receipt:Receipt}>;
type Layer=Readonly<{slot:GiftWearSlot;itemId:string;revision:number;positionX:number;positionY:number;scale:number;rotationDegrees:number|null;mediaSha256:string}>;
export type GiftLiveWearing=Readonly<{scope:Scope;phase:"UNRESOLVED"|"AMBIENT";wearing:GiftWearing;layers:readonly Layer[]}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const hash=/^[0-9a-f]{64}$/;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const keys=(v:unknown,ks:readonly string[]):v is Record<string,unknown>=>record(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const id=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v);
const version=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0;
const sha=(v:unknown):v is string=>typeof v==="string"&&hash.test(v);
const number=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const slot=(v:unknown):v is GiftWearSlot=>GIFT_WEAR_SLOTS.some(k=>v===k);
const scopeKeys=["centerId","visitId","visitVersion","policyRef"] as const;
const wireScope=(s:Scope)=>({centerId:s.centerId,visitId:s.visitId,visitVersion:s.visitVersion,policyRef:s.policyRef});
const scopeValid=(s:Scope)=>id(s.centerId)&&id(s.visitId)&&id(s.selfId)&&version(s.visitVersion)&&s.policyRef==="tvp2-house-ambient-"+s.centerId;
const scopeEqual=(s:Scope,v:unknown)=>record(v)&&scopeKeys.every(k=>v[k]===s[k]);
const invalid=():never=>{throw Error("Gift native contract rejected");};
/** Candidate BFF query boundary. Reject duplicate/extra/malformed parameters
 * rather than silently merging them; keep all unrelated routes untouched. */
export function giftCoreGetQuery(path:string,query:URLSearchParams):{matched:false}|{matched:true;ok:false}|{matched:true;ok:true;body:Record<string,unknown>}{
 if(!GIFT_CORE_PATHS.some(p=>p===path))return {matched:false};
 const expected=path===GIFT_TV_MEDIA?[...scopeKeys,"wearingVersion","itemId","itemRevision"]:path===GIFT_TV_WEARING&&!query.has("visitVersion")?scopeKeys.filter(k=>k!=="visitVersion"):scopeKeys;
 if([...query].length!==expected.length||expected.some(k=>query.getAll(k).length!==1))return {matched:true,ok:false};
 const body:Record<string,unknown>={};
 for(const k of expected){
  const v=query.get(k);
  if(k==="visitVersion"||k==="wearingVersion"||k==="itemRevision"){
   if(v===null||!(/^[1-9][0-9]*$/).test(v)||!version(Number(v)))return {matched:true,ok:false};
   body[k]=Number(v);
  }else body[k]=v;
 }
 if(!id(body.centerId)||!id(body.visitId)||body.policyRef!=="tvp2-house-ambient-"+body.centerId||
  (path===GIFT_TV_MEDIA&&!id(body.itemId)))return {matched:true,ok:false};
 return {matched:true,ok:true,body};
}
function receipt(v:unknown,s:Scope):Receipt|null{
 if(!keys(v,["visitId","state","itemId","failureCode"])||v.visitId!==s.visitId)return null;
 const state=v.state;
 if(state!=="PENDING"&&state!=="SKIPPED"&&state!=="COMMITTED"&&state!=="FAILED")return null;
 if(state==="SKIPPED"?v.itemId!==null:!id(v.itemId))return null;
 if(state==="FAILED"?typeof v.failureCode!=="string"||!["CLOSED","STALE","AUTHORITY_LOST","MEDIA_UNAVAILABLE","NOT_READY"].includes(v.failureCode):v.failureCode!==null)return null;
 return {visitId:s.visitId,state,itemId:v.itemId as string|null,failureCode:v.failureCode as string|null};
}
export function parseGiftStation(raw:unknown,s:Scope):StationRead|null{
 if(!scopeValid(s)||!keys(raw,["data"])||!record(raw.data))return null;
 const v=raw.data;
 if(!keys(v.scope,[...scopeKeys,"selfId"])||!scopeEqual(s,v.scope)||v.scope.selfId!==s.selfId)return null;
 if(v.phase==="RESOLVED"){
  if(!keys(v,["scope","phase","receipt"]))return null;
  const r=receipt(v.receipt,s);return r?{scope:s,phase:"RESOLVED",receipt:r}:null;
 }
 if(!keys(v,["scope","phase","offerToken","items"])||v.phase!=="CHOICE"||!sha(v.offerToken))return null;
 const items=parseDressingProjection({data:{centerId:s.centerId,visitId:s.visitId,policyRef:s.policyRef,items:v.items}},s);
 return items?{scope:s,phase:"CHOICE",offerToken:v.offerToken,items}:null;
}
export function parseGiftWearing(raw:unknown,s:Scope,previous?:GiftLiveWearing|null):GiftLiveWearing|null{
 if(!scopeValid(s)||!keys(raw,["data"]))return null;
 const v=raw.data;
 if(!keys(v,[...scopeKeys,"phase","wearing","renderStack","layers"])||!scopeEqual(s,v)||
  (v.phase!=="UNRESOLVED"&&v.phase!=="AMBIENT")||JSON.stringify(v.renderStack)!==JSON.stringify(WEARING_RENDER_STACK)||
  !keys(v.wearing,["selfId","version","slots"])||v.wearing.selfId!==s.selfId||!version(v.wearing.version)||
  !keys(v.wearing.slots,GIFT_WEAR_SLOTS)||!Array.isArray(v.layers)||v.layers.length>GIFT_WEAR_SLOTS.length)return null;
 const w=v.wearing,slots=w.slots as Record<GiftWearSlot,unknown>;
 if(!GIFT_WEAR_SLOTS.every(k=>slots[k]===null||id(slots[k]))||!["HAIR","FACE","OUTFIT"].every(k=>id(slots[k as GiftWearSlot])))return null;
 const layers:Layer[]=[],usedSlots=new Set<string>(),usedItems=new Set<string>();
 for(const x of v.layers){
  if(!keys(x,["slot","itemId","revision","positionX","positionY","scale","rotationDegrees","mediaSha256"])||
   !slot(x.slot)||!id(x.itemId)||slots[x.slot]!==x.itemId||usedSlots.has(x.slot)||usedItems.has(x.itemId)||!version(x.revision)||!sha(x.mediaSha256)||
   !number(x.positionX)||Math.abs(x.positionX)>1||!number(x.positionY)||Math.abs(x.positionY)>1||!number(x.scale)||x.scale<=0||x.scale>10||
   (x.rotationDegrees!==null&&(!number(x.rotationDegrees)||Math.abs(x.rotationDegrees)>360)))return null;
  usedSlots.add(x.slot);usedItems.add(x.itemId);
  layers.push({slot:x.slot,itemId:x.itemId,revision:x.revision,positionX:x.positionX,positionY:x.positionY,scale:x.scale,rotationDegrees:x.rotationDegrees,mediaSha256:x.mediaSha256});
 }
 if(GIFT_WEAR_SLOTS.some(k=>(slots[k]!==null)!==usedSlots.has(k)))return null;
 const wearing:GiftWearing={selfId:s.selfId,version:w.version as number,slots:Object.fromEntries(GIFT_WEAR_SLOTS.map(k=>[k,slots[k]])) as GiftWearing["slots"]};
 if(previous&&(!scopeEqual(s,previous.scope)||previous.scope.selfId!==s.selfId||wearing.version<previous.wearing.version||
  (previous.phase==="AMBIENT"&&v.phase!=="AMBIENT")||
  (wearing.version===previous.wearing.version&&(JSON.stringify(wearing.slots)!==JSON.stringify(previous.wearing.slots)||JSON.stringify(layers)!==JSON.stringify(previous.layers)))))return null;
 return {scope:s,phase:v.phase,wearing,layers};
}
const image=(v:unknown):v is DressingItem["image"]=>keys(v,["mimeType","bytesBase64"])&&
 (v.mimeType==="image/png"||v.mimeType==="image/webp")&&typeof v.bytesBase64==="string"&&v.bytesBase64.length>0&&v.bytesBase64.length<=13981016&&v.bytesBase64.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(v.bytesBase64);
export async function parseGiftMedia(raw:unknown,p:GiftLiveWearing,layer:Layer):Promise<WearingMedia|null>{
 if(!keys(raw,["data"])||!p.layers.some(l=>JSON.stringify(l)===JSON.stringify(layer)))return null;
 const v=raw.data,s=p.scope;
 if(!keys(v,["centerId","visitId","visitVersion","wearingVersion","itemId","itemRevision","sha256","image",...(record(v)&&Object.hasOwn(v,"parts")?["parts"]:[])])||
  v.centerId!==s.centerId||v.visitId!==s.visitId||v.visitVersion!==s.visitVersion||v.wearingVersion!==p.wearing.version||
  v.itemId!==layer.itemId||v.itemRevision!==layer.revision||v.sha256!==layer.mediaSha256||!image(v.image))return null;
 try{
  const bytes=Uint8Array.from(atob(v.image.bytesBase64),c=>c.charCodeAt(0));
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
  if(digest!==layer.mediaSha256)return null;
  let parts;
  if(Object.hasOwn(v,"parts")){
   if(layer.slot!=="HEADWEAR"||!keys(v.parts,["front","back"]))return null;
   const read=async(a:unknown)=>{
    if(!keys(a,["sha256","image"])||!image(a.image)||a.image.mimeType!=="image/png")return null;
    const data=Uint8Array.from(atob(a.image.bytesBase64),c=>c.charCodeAt(0));
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),b=>b.toString(16).padStart(2,"0")).join("");
    return hash===a.sha256?a.image:null;
   };
   const [front,back]=await Promise.all([read(v.parts.front),read(v.parts.back)]);
   if(!front||!back)return null;
   parts={front,back};
  }
  return {...(parts?{parts}:{}),itemId:layer.itemId,slot:layer.slot,revision:layer.revision,status:"PUBLISHED",image:v.image,positionX:layer.positionX,positionY:layer.positionY,scale:layer.scale,rotationDegrees:layer.rotationDegrees};
 }catch{return null;}
}
/** Discover the version from the exact authorized open Visit. The caller must
 * independently pin the current native TV Presence source and Self, never
 * synthesize a version or use Station permissions. */
export async function discoverGiftWearing(s:GiftTvDiscoveryScope,port:{fetch:typeof fetch;verify:(signal:AbortSignal)=>Promise<GiftTvDiscoveryScope>},signal:AbortSignal,previous?:GiftLiveWearing|null){
 const check=async()=>{signal.throwIfAborted();const q=await port.verify(signal);signal.throwIfAborted();if(q.centerId!==s.centerId||q.visitId!==s.visitId||q.selfId!==s.selfId||q.policyRef!==s.policyRef)return invalid();};
 if(!id(s.centerId)||!id(s.visitId)||!id(s.selfId)||s.policyRef!=="tvp2-house-ambient-"+s.centerId)return invalid();
 await check();const q=new URLSearchParams({centerId:s.centerId,visitId:s.visitId,policyRef:s.policyRef});
 const r=await port.fetch("/api/tos-learning/"+GIFT_TV_WEARING+"?"+q,{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
 if(r.status!==200)return invalid();const raw:unknown=await r.json();await check();
 if(!keys(raw,["data"])||!record(raw.data)||!version(raw.data.visitVersion))return invalid();
 // A new version on the same open Visit must not re-arm an already resolved
 // Choice. The exact returned revision remains required for all media reads.
 const v=raw.data.visitVersion;
 if(previous&&v<previous.scope.visitVersion)return invalid();
 const last=previous?{...previous,scope:{...previous.scope,visitVersion:v}}:previous;
 return parseGiftWearing(raw,{...s,visitVersion:v},last)??invalid();
}
type Port={fetch:typeof fetch;verify:(signal:AbortSignal)=>Promise<Scope>};
export function createGiftCoreClient(s:Scope,port:Port){
 if(!scopeValid(s))return invalid();
 const base="/api/tos-learning/";
 const check=async(signal:AbortSignal)=>{
  signal.throwIfAborted();const current=await port.verify(signal);signal.throwIfAborted();
  if(!scopeEqual(s,current)||current.selfId!==s.selfId)return invalid();
 };
 const get=async(path:string,extra:Record<string,string>,signal:AbortSignal)=>{
  await check(signal);
  const q=new URLSearchParams({...wireScope(s),visitVersion:String(s.visitVersion),...extra});
  const r=await port.fetch(base+path+"?"+q,{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
  if(r.status!==200)return invalid();const raw:unknown=await r.json();await check(signal);return raw;
 };
 return{
  async station(signal:AbortSignal){return parseGiftStation(await get(GIFT_STATION,{},signal),s)??invalid();},
  async submit(choice:GiftLiveChoice,action:"SELECT"|"SKIP",itemId:string|null,key:string,signal:AbortSignal){
   if(!scopeEqual(s,choice.scope)||choice.scope.selfId!==s.selfId||choice.phase!=="CHOICE"||!sha(choice.offerToken)||
    (action==="SELECT"?!id(itemId)||!choice.items.some(i=>i.itemId===itemId):action!=="SKIP"||itemId!==null)||
    typeof key!=="string"||key.length<8||key.length>160||key.trim()!==key)return invalid();
   await check(signal);
   const r=await port.fetch(base+GIFT_STATION,{method:"POST",credentials:"same-origin",cache:"no-store",redirect:"error",signal,
    headers:{"content-type":"application/json","idempotency-key":key},body:JSON.stringify({...wireScope(s),action,itemId,offerToken:choice.offerToken})});
   if(r.status!==202)return invalid();const raw:unknown=await r.json();await check(signal);
   const accepted=keys(raw,["data"])?receipt(raw.data,s):null;
   if(!accepted||accepted.itemId!==itemId||(action==="SKIP"?accepted.state!=="SKIPPED":accepted.state==="SKIPPED"))return invalid();
   return accepted;
  },
  async wearing(signal:AbortSignal,previous?:GiftLiveWearing|null){return parseGiftWearing(await get(GIFT_TV_WEARING,{},signal),s,previous)??invalid();},
  async media(p:GiftLiveWearing,layer:Layer,signal:AbortSignal){
   if(!scopeEqual(s,p.scope)||p.scope.selfId!==s.selfId)return invalid();
   const result=await parseGiftMedia(await get(GIFT_TV_MEDIA,{wearingVersion:String(p.wearing.version),itemId:layer.itemId,itemRevision:String(layer.revision)},signal),p,layer);
   await check(signal);return result??invalid();
  }
 };
}
