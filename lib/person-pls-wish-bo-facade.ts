// PAP-2032: native read-only facade, existing BO provider remains authoritative.
import type {BoAccessRequest,BoAccessResponse} from "./bo-core";
import {planPersonWishRead,decodePersonWishRead,type PersonWishReadPlan} from "./person-pls-wish-bo-read-contract";
import {parseWishEconomyMode} from "./person-pls-wish-bo-economy-consumer";
import {boPlsWishHostDecision} from "./bo-pls-wish-host-contract";
import {parsePersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {nativeWishRewardPin,verifyNativeWishRewardPin} from "./person-pls-wish-bo-action-contract";
import {loadPublishedWishPreview} from "../app/ho/pinoria/wish-policies/wish-published-item-client";
const origin="https://bo.staging.pinohouse.art",modePath="/api/bo/pinoria/pls-wish/economy-mode",nativePath="/api/bo/pinoria/person-pls-wish/events";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const invalid=():never=>{throw Error("PERSON_WISH_FACADE_INVALID");};
export const isPersonWishReadPath=(path:string)=>path===modePath||path===nativePath||path.startsWith(nativePath+"/");
export type NativeFacadePlan=Readonly<{kind:"mode";centerId:string}|{kind:"event";centerId:string;plan:PersonWishReadPlan}|{kind:"media";centerId:string;eventId:string;ordinal:number;actorId:string}>;
export function planNativeWishFacade(r:Request,environment:string|undefined):NativeFacadePlan{
 const u=new URL(r.url);
 if(environment!=="staging"||r.method!=="GET"||r.body!==null||r.headers.has("idempotency-key")||u.origin!==origin||u.username||u.password||u.hash||boPlsWishHostDecision(u.hostname,u.pathname,r.method)!=="next")return invalid();
 if(u.pathname===modePath){
  const centerId=u.searchParams.get("centerId");
  if(!centerId||!uuid.test(centerId)||[...u.searchParams.keys()].length!==1)return invalid();
  return Object.freeze({kind:"mode",centerId});
 }
 const parts=u.pathname.startsWith(nativePath+"/")?u.pathname.slice(nativePath.length+1).split("/"):[];
 if(parts.length===3&&parts[1]==="reward-media"){
  const centerId=u.searchParams.get("centerId"),actorId=r.headers.get("x-pino-expected-actor");
  if(!centerId||!uuid.test(centerId)||!actorId||!uuid.test(actorId)||[...u.searchParams.keys()].length!==1||!uuid.test(parts[0]!)||!/^(?:[1-9]|10)$/.test(parts[2]!))return invalid();
  return Object.freeze({kind:"media",centerId,eventId:parts[0]!,ordinal:Number(parts[2]),actorId});
 }
 const plan=planPersonWishRead({url:r.url,method:"GET",environment:"staging",mode:"PERSON"});
 return Object.freeze({kind:"event",centerId:plan.scope.centerId,plan});
}
type CoreRead=(request:BoAccessRequest)=>Promise<BoAccessResponse>;
export function expectedWishActorAllowed(body:unknown,actorId:string|null,invalidate:boolean){
 const value=(body as {data?:{userId?:unknown;surface?:unknown;entitled?:unknown;permissionKeys?:unknown}}|null)?.data;
 return !!value&&value.userId===actorId&&value.surface==="BO"&&value.entitled===true&&Array.isArray(value.permissionKeys)&&value.permissionKeys.includes("pinoria.wish_event.view")&&(!invalidate||value.permissionKeys.includes("pinoria.wish_event.invalidate"));
}
function rawData(result:BoAccessResponse){
 if(result.status!==200||!result.body||typeof result.body!=="object"||Array.isArray(result.body)||!("data" in result.body))return invalid();
 return result.body.data;
}
export async function executeNativeWishFacade(plan:NativeFacadePlan,read:CoreRead,signal:AbortSignal=new AbortController().signal):Promise<BoAccessResponse>{
 signal.throwIfAborted();
 const modeRequest:BoAccessRequest={method:"GET",path:"pinoria/pls-wish/economy-mode",resource:{centerId:plan.centerId}};
 const first=await read(modeRequest);
 if(first.status!==200)return first;
 const state=parseWishEconomyMode(first,plan.centerId);
 if(plan.kind==="mode")return first;
 const changed=():BoAccessResponse=>({status:409,body:{error:{code:"WISH_ECONOMY_MODE_UNAVAILABLE"}},requestId:first.requestId});
 if(state.mode!=="PERSON")return changed();
 if(plan.kind==="media"){
  const contextRequest:BoAccessRequest={method:"GET",path:"context",resource:{centerId:plan.centerId}};
  const actorCheck=async()=>{
   signal.throwIfAborted();
   const ctx=await read(contextRequest);
   signal.throwIfAborted();
   if(ctx.status!==200||!expectedWishActorAllowed(ctx.body,plan.actorId,false))return {status:ctx.status===200?403:ctx.status,body:{error:{code:"ACCESS_PERMISSION_DENIED"}},requestId:ctx.requestId};
   return null;
  };
  const denied=await actorCheck();if(denied)return denied;
  const base="pinoria/person-pls-wish/events/"+plan.eventId;
  const descriptor=(path:string):BoAccessRequest=>({method:"GET",path,resource:{centerId:plan.centerId}});
  const original=await read(descriptor(base));if(original.status!==200)return original;
  const detail=parsePersonWishBoDetail(rawData(original),{centerId:plan.centerId},plan.eventId),outcome=detail.outcomes.find(o=>o.ordinal===plan.ordinal);
  if(!outcome)return {status:404,body:{error:{code:"NOT_FOUND"}},requestId:original.requestId};
  const target={itemId:outcome.itemId,revision:outcome.itemRevision};
  const pin=nativeWishRewardPin({actorId:plan.actorId,centerId:plan.centerId,mode:"PERSON",epoch:3},detail,plan.ordinal,target);
  const media=await read(descriptor(base+"/reward-media/"+plan.ordinal));if(media.status!==200)return media;
  const refreshed=await read(descriptor(base));if(refreshed.status!==200)return refreshed;
  const fresh=parsePersonWishBoDetail(rawData(refreshed),{centerId:plan.centerId,personId:pin.personId},plan.eventId);
  const raw=verifyNativeWishRewardPin(pin,fresh,rawData(media));
  await loadPublishedWishPreview(async()=>raw,target,signal);
  const last=await read(modeRequest);if(last.status!==200)return last;
  const current=parseWishEconomyMode(last,plan.centerId);
  if(current.mode!==state.mode||current.epoch!==state.epoch)return changed();
  const finalDenied=await actorCheck();if(finalDenied)return finalDenied;
  signal.throwIfAborted();
  return media;
 }
 const result=await read(plan.plan.request);
 if(result.status!==200)return result;
 decodePersonWishRead(plan.plan,result);
 const last=await read(modeRequest);
 if(last.status!==200)return last;
 const current=parseWishEconomyMode(last,plan.centerId);
 if(current.mode!==state.mode||current.epoch!==state.epoch)return changed();
 return result;
}
