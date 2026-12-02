// PAP-2032: unmounted browser runtime adapter. No route admission or automatic replay.
// Core remains authoritative; both explicit actions use the exact durable command.
import {composeNativeWishReversal,type NativeWishReversalCompositionOptions} from "./person-pls-wish-bo-reversal-composition";
import {indexedNativeWishReversalJournal} from "./person-pls-wish-bo-journal";
import type {NativeWishAttempt} from "./person-pls-wish-bo-action-contract";
import {parseWishEconomyMode} from "./person-pls-wish-bo-economy-consumer";
import {expectedWishActorAllowed} from "./person-pls-wish-bo-facade";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const key=/^person-wish-reverse-v1:[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const fail=():never=>{throw Error("PERSON_WISH_RUNTIME_UNAVAILABLE");};
type Scope=NativeWishReversalCompositionOptions["scope"];
type Fetch=(path:string,init:RequestInit)=>Promise<{status:number;json:()=>Promise<unknown>}>;
type Journal=NativeWishReversalCompositionOptions["journal"];
export function createNativeWishReversalRuntimeCandidate(input:Scope,fetcher:Fetch,makeJournal:(scope:Scope,verify:()=>Promise<void>)=>Journal=indexedNativeWishReversalJournal){
 const scope=Object.freeze({...input});
 if(scope.mode!=="PERSON"||scope.epoch!==3||!uuid.test(scope.actorId)||!uuid.test(scope.centerId))return fail();
 const q="?"+new URLSearchParams({centerId:scope.centerId});
 const get=async(path:string,signal:AbortSignal)=>{
  signal.throwIfAborted();
  const response=await fetcher(path+q,{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
  const body=await response.json();signal.throwIfAborted();
  if(response.status!==200)return fail();
  return {status:response.status,body};
 };
 const verify=async(signal:AbortSignal=AbortSignal.timeout(15000))=>{
  const state=parseWishEconomyMode(await get("/api/bo/pinoria/pls-wish/economy-mode",signal),scope.centerId);
  if(state.mode!=="PERSON"||state.epoch!==scope.epoch)return fail();
  const ctx=await get("/api/bo/context",signal);
  if(!expectedWishActorAllowed(ctx.body,scope.actorId,true))return fail();
 };
 const transport=async(a:NativeWishAttempt,signal:AbortSignal)=>{
  if(a.domain!=="PERSON_WISH_REVERSE_V1"||a.actorId!==scope.actorId||a.centerId!==scope.centerId||!uuid.test(a.eventId)||!key.test(a.key)||!a.reason.trim()||a.reason.trim()!==a.reason||a.reason.length>1000)return fail();
  await verify(signal);
  signal.throwIfAborted();
  const response=await fetcher("/api/bo/pinoria/person-pls-wish/events/"+a.eventId+"/invalidate"+q,{method:"POST",credentials:"same-origin",cache:"no-store",redirect:"error",signal,headers:{"content-type":"application/json","idempotency-key":a.key,"x-pino-expected-actor":scope.actorId},body:JSON.stringify({reason:a.reason})});
  const body=await response.json();signal.throwIfAborted();
  if(response.status!==200||!body||typeof body!=="object"||Array.isArray(body)||!("data" in body))return fail();
  await verify(signal);
  return body.data;
 };
 const journal=makeJournal(scope,()=>verify());
 return composeNativeWishReversal({scope,journal,verify:()=>verify(),send:transport,recover:transport});
}
