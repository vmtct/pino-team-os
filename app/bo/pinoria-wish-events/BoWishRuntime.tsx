"use client";
import {useCallback,useContext,useEffect,useMemo,useState} from "react";
import {useBoCenterSelection} from "@/app/bo/components/registration/BoCenterSelection";
import {TddHostMenu} from "@/app/components/workspace-adapters/SurfaceWorkspace";
import {BoWishEventCatalog} from "@/app/bo/pinoria-wish/BoWishEventCatalog";
import {BoWishEconomyReadOnlyCatalog} from "@/app/bo/pinoria-wish/BoWishEconomyReadOnlyCatalog";
import {parseWishEconomyMode,type WishEconomyMode,type ModeReader,type NativeRead} from "@/lib/person-pls-wish-bo-economy-consumer";
import {nativeWishFacadeUrl,wishEconomyModeUrl,nativeWishRewardFacadeRequest} from "@/lib/person-pls-wish-bo-runtime-url";
import type {WishInvalidationHost} from "@/app/bo/pinoria-wish/BoWishEventDetail";
import {scopedWishInvalidationJournal} from "@/lib/pls-wish-bo-journal-scope";
import {indexedWishInvalidationJournal} from "@/lib/pls-wish-invalidation-journal";
import type {BoWishRewardSource,BoPersonWishRewardSource} from "@/app/bo/pinoria-wish/BoWishRewardSurface";
import {loadNativeWishReward} from "@/lib/person-pls-wish-bo-reward-client";
import {loadBoWishReward} from "@/lib/bo-pls-wish-reward-client";
import {createNativeWishReversalRuntimeCandidate,nativeWishReversalNonce} from "@/lib/person-pls-wish-bo-reversal-runtime-candidate";
import {parseBoWishDetail} from "@/lib/pls-wish-bo-contract";
const root="/api/bo/pinoria/pls-wish/events";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
async function readEnvelope(path:string,init?:RequestInit){
 const r=await fetch(path,{cache:"no-store",credentials:"same-origin",...init,signal:AbortSignal.any([AbortSignal.timeout(15000),...(init?.signal?[init.signal]:[])])});
 const body:unknown=await r.json();
 return {status:r.status,ok:r.ok,body};
}
async function data(path:string,init?:RequestInit):Promise<unknown>{
 const r=await readEnvelope(path,init),raw=r.body;
 if(!r.ok)throw Error(r.status===403?"Không có quyền trong Center đang chọn.":r.status===409?"Dữ liệu đã thay đổi. Tải lại để đối soát.":"Không thể xử lý Wish ("+r.status+").");
 if(!raw||typeof raw!=="object"||!("data" in raw))throw Error("Không xác minh được dữ liệu Wish.");
 return raw.data;
}
const load=(s:{centerId:string;limit:number;before?:{createdAt:string;eventId:string}},signal:AbortSignal)=>data(root+"?"+new URLSearchParams({centerId:s.centerId,limit:String(s.limit),...(s.before?{beforeCreatedAt:s.before.createdAt,beforeEventId:s.before.eventId}:{})}),{signal});
const detail=(s:{centerId:string;eventId:string},signal:AbortSignal)=>data(root+"/"+s.eventId+"?"+new URLSearchParams({centerId:s.centerId}),{signal});
const readNative:NativeRead=(request,signal)=>readEnvelope(nativeWishFacadeUrl(request),{signal});
type Cap={actor:string;invalidate:boolean};
async function capability(centerId:string,signal:AbortSignal):Promise<Cap>{
 const raw=await data("/api/bo/context?"+new URLSearchParams({centerId}),{signal});
 if(!raw||typeof raw!=="object")throw Error("Không có quyền Wish.");
 const r=raw as Record<string,unknown>;
 if(r.surface!=="BO"||r.entitled!==true||typeof r.userId!=="string"||!uuid.test(r.userId)||!Array.isArray(r.permissionKeys)||!r.permissionKeys.includes("pinoria.wish_event.view"))throw Error("Không có quyền xem Wish trong Center này.");
 return {actor:r.userId,invalidate:r.permissionKeys.includes("pinoria.wish_event.invalidate")};
}
export function BoWishRuntime({personReversalAdmitted=false}:{personReversalAdmitted?:boolean}){
 const s=useBoCenterSelection(),menu=useContext(TddHostMenu),center=s&&!s.loading&&!s.error&&s.centers.some(c=>c.id===s.selected)?s.selected:"";
 return center?<Scope key={center} centerId={center} personReversalAdmitted={personReversalAdmitted}/>:<section>{menu("wish-center-menu")}<p role={s?.error?"alert":"status"}>{s?.error??"Chọn Center được cấp quyền."}</p></section>;
}
function Scope({centerId,personReversalAdmitted}:{centerId:string;personReversalAdmitted:boolean}){
 const menu=useContext(TddHostMenu),[cap,setCap]=useState<Cap|null>(null),[economy,setEconomy]=useState<WishEconomyMode|null>(null),[error,setError]=useState(""),[epoch,setEpoch]=useState(0);
 useEffect(()=>{const ctl=new AbortController();void (async()=>{const c=await capability(centerId,ctl.signal),state=parseWishEconomyMode(await readEnvelope(wishEconomyModeUrl(centerId),{signal:ctl.signal}),centerId);return {c,state};})().then(({c,state})=>{if(!ctl.signal.aborted){setCap(c);setEconomy(state);}}).catch(e=>{if(!ctl.signal.aborted){setCap(null);setEconomy(null);setError(e instanceof Error?e.message:"Không thể xác thực Wish.");}});return()=>ctl.abort();},[centerId,epoch]);
 const retry=()=>{setError("");setCap(null);setEconomy(null);setEpoch(x=>x+1);};
 const readMode=useCallback<ModeReader>(async(s,signal)=>{
  if(!cap||s.centerId!==centerId)throw Error("WISH_SCOPE_CHANGED");
  const current=await capability(centerId,signal);
  if(current.actor!==cap.actor)throw Error("WISH_ACTOR_CHANGED");
  return readEnvelope(wishEconomyModeUrl(centerId),{signal});
 },[cap,centerId]);
 const host=useMemo<WishInvalidationHost|undefined>(()=>{if(!cap?.invalidate||typeof indexedDB==="undefined")return undefined;
  const actor=cap.actor;
  const verify=async()=>{const current=await capability(centerId,AbortSignal.timeout(15000));if(current.actor!==actor||!current.invalidate)throw Error("Phiên hoặc quyền đã thay đổi.");};
  return {journal:scopedWishInvalidationJournal(indexedWishInvalidationJournal(actor),centerId,verify),async execute(attempt){
   if(attempt.body.centerId!==centerId)throw Error("Center đã thay đổi.");
   await verify();
   const raw=await data(root+"/"+attempt.body.eventId+"/invalidate?"+new URLSearchParams({centerId}),{method:"POST",headers:{"content-type":"application/json","idempotency-key":attempt.key,"x-pino-expected-actor":actor},body:JSON.stringify({reason:attempt.body.reason})});
   if(!raw||typeof raw!=="object"||!("receipt" in raw)||!("readback" in raw))throw Error("Chưa đối soát được Invalidate.");
   if(parseBoWishDetail(raw.readback,centerId,attempt.body.eventId).reversedBy!==actor)throw Error("Actor Invalidate không khớp.");
   return {receipt:raw.receipt,readback:raw.readback};
  }};
 },[cap,centerId]);
 const personReversal=useMemo(()=>{if(!personReversalAdmitted||!cap?.invalidate||economy?.mode!=="PERSON"||typeof indexedDB==="undefined")return undefined;
  const scope={actorId:cap.actor,centerId,mode:economy.mode,epoch:economy.epoch} as const;
  return {scopeKey:cap.actor+":"+centerId+":"+economy.epoch,host:createNativeWishReversalRuntimeCandidate(scope,(path,init)=>fetch(path,{...init,signal:AbortSignal.any([AbortSignal.timeout(15000),...(init.signal?[init.signal]:[])])})),nonce:nativeWishReversalNonce};
 },[personReversalAdmitted,cap,centerId,economy]);
 const reward=useMemo<BoWishRewardSource|undefined>(()=>cap?async(event,ordinal,target,signal)=>{const current=await capability(centerId,signal);if(current.actor!==cap.actor)throw Error("Phiên hoặc quyền đã thay đổi.");return loadBoWishReward((path,init)=>data(root+"/"+path,init),event,ordinal,target,centerId,cap.actor,signal);}:undefined,[cap,centerId]);
 const nativeReward=useMemo<BoPersonWishRewardSource|undefined>(()=>{if(!cap||economy?.mode!=="PERSON"||economy.epoch!==3)return undefined;
  const scope={actorId:cap.actor,centerId,mode:"PERSON",epoch:3} as const;
  const verify=async(signal:AbortSignal)=>{const state=parseWishEconomyMode(await readMode({centerId},signal),centerId);
   const current=await capability(centerId,signal);
   if(state.mode!=="PERSON"||state.epoch!==scope.epoch||current.actor!==scope.actorId)throw Error("WISH_SCOPE_CHANGED");
   return scope;
  };
  return (event,ordinal,target,signal)=>loadNativeWishReward(async(request,readSignal)=>{
   const {url,init}=nativeWishRewardFacadeRequest(request,scope.actorId);
   return readEnvelope(url,{...init,signal:readSignal});
  },verify,scope,event,ordinal,target,signal);
 },[cap,centerId,economy,readMode]);
 if(!cap||!economy)return <section>{menu("wish-center-menu")}{error?<p role="alert">{error} <button type="button" className="secondary-btn" onClick={retry}>Thử lại</button></p>:<p role="status">Đang xác thực Wish…</p>}</section>;
 if(economy.mode==="DRAIN")return <section>{menu("wish-center-menu")}<p role="status">{"\u0110ang chuy\u1ec3n \u0111\u1ed5i Wish."} <button type="button" className="secondary-btn" onClick={retry}>{"Th\u1eed l\u1ea1i"}</button></p></section>;
 return <BoWishEconomyReadOnlyCatalog key={cap.actor+":"+centerId+":"+economy.epoch} centerId={centerId} state={economy} readMode={readMode} read={readNative} loadNativeRewardPreview={nativeReward} personReversal={personReversal} mobileMenu={menu("wish-center-menu")} legacy={<BoWishEventCatalog key={cap.actor+":"+centerId} centerId={centerId} load={load} loadDetail={detail} invalidate={host} loadRewardPreview={reward} mobileMenu={menu("wish-center-menu")}/>}/>;
}
