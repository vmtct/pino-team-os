/** PAP-2768/PAP-650 — M3 native Station adapter for the admitted QA scope.
 * Actual ArrivalDesk discovers the Visit; Core owns choice, resolution and Wearing.
 * No simulation transport, local grant, worker control or extra success scene.
 * Not mounted in Staging while M2 is awaiting its protected release.
 */
import {projectReceptionDay,type ReceptionDaySnapshot,type ReceptionDayVisit} from "./tos-reception-day-api";
import {createGiftCoreClient,type GiftLiveChoice,type GiftLiveScope} from "./pap2768-student-house-core-client";
import {giftIntent,type GiftIntent,type GiftTurn} from "./pap2768-student-house-gift";
import type {NativeGiftStageProof} from "./pap2768-student-house-native-stage";
import {STUDENT_HOUSE_STAGE_HOST} from "./pap2768-student-house-stage-contract";

type Port=Readonly<{origin:string;proof:NativeGiftStageProof;verify:(signal:AbortSignal)=>Promise<NativeGiftStageProof>;fetch:typeof fetch}>;
type Snapshot=Readonly<{scope:GiftLiveScope&{checkedInAt:string};turn:GiftTurn|null}>;
type Reviewed=Readonly<{snapshot:Snapshot;choice:GiftLiveChoice}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const deny=():never=>{throw Error("Native Gift Station unavailable");};
export function createLiveGiftStationPort(port:Port,localDate:string){
 const p=port.proof;
 if(p.surface!=="STATION"||port.origin!=="https://"+STUDENT_HOUSE_STAGE_HOST||! /^\d{4}-\d{2}-\d{2}$/.test(localDate)||
  ![p.actorId,p.staffMemberId,p.centerId,p.studentProfileId,p.selfId].every(v=>uuid.test(v)))return deny();
 const check=async(signal:AbortSignal)=>{
  signal.throwIfAborted();const fresh=await port.verify(signal);signal.throwIfAborted();
  if(fresh.surface!=="STATION"||fresh.actorId!==p.actorId||fresh.staffMemberId!==p.staffMemberId||fresh.centerId!==p.centerId||
   fresh.studentProfileId!==p.studentProfileId||fresh.selfId!==p.selfId)return deny();
 };
 const visit=async(signal:AbortSignal):Promise<ReceptionDayVisit|null>=>{
  await check(signal);
  const r=await port.fetch("/api/tos-learning/arrival-desk?"+new URLSearchParams({centerId:p.centerId,localDate}),{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
  if(r.status!==200)return deny();
  const body=await r.json() as {data:ReceptionDaySnapshot};await check(signal);
  const model=projectReceptionDay(body.data,p.centerId,localDate),v=model.activeVisits[p.studentProfileId];
  if(!v||v.checkedOutAt!==null)return null;
  if(!uuid.test(v.id)||v.studentProfileId!==p.studentProfileId||!Number.isSafeInteger(v.version)||v.version<1||
    !Number.isFinite(Date.parse(v.checkedInAt))||typeof v.displayName!=="string"||!v.displayName.trim()||v.displayName.length>160)return deny();
  return v;
 };
 const bind=(v:ReceptionDayVisit):Snapshot["scope"]=>({centerId:p.centerId,visitId:v.id,visitVersion:v.version,policyRef:"tvp2-house-ambient-"+p.centerId,selfId:p.selfId,checkedInAt:v.checkedInAt});
 const client=(scope:GiftLiveScope)=>createGiftCoreClient(scope,{fetch:port.fetch,verify:async signal=>{await check(signal);return scope;}});
 const sameVisit=(a:Snapshot["scope"],b:Snapshot["scope"])=>a.visitId===b.visitId&&a.visitVersion===b.visitVersion&&a.checkedInAt===b.checkedInAt;
 const consumed=new Set<string>();
 let generation=0,revision=0,submitting=false,reviewed:Reviewed|null=null;
 let presented:{visitId:string;offerToken:string;revision:number}|null=null;
 const read=async(signal:AbortSignal):Promise<Snapshot|null>=>{
  if(submitting)return null;
  const cycle=++generation;
  try{
   const v=await visit(signal);
   if(!v||cycle!==generation||submitting){if(cycle===generation)reviewed=null;return null;}
   const scope=bind(v);
   if(consumed.has(scope.visitId)){reviewed=null;return{scope,turn:null};}
   const result=await client(scope).station(signal);
   if(cycle!==generation||submitting)return null;
   if(result.phase==="RESOLVED"){reviewed=null;consumed.add(scope.visitId);return{scope,turn:null};}
   if(!presented||presented.visitId!==scope.visitId||presented.offerToken!==result.offerToken){
    presented={visitId:scope.visitId,offerToken:result.offerToken,revision:++revision};
   }
   const turn:GiftTurn={centerId:p.centerId,visitId:scope.visitId,learnerName:v.displayName,offerRevision:presented.revision,items:result.items,status:"OPEN",awardedItemId:null};
   const snapshot={scope,turn};reviewed={snapshot,choice:result};return snapshot;
  }catch(e){if(cycle===generation)reviewed=null;throw e;}
 };
 const submit=async(intent:GiftIntent,signal:AbortSignal)=>{
  const b=reviewed;
  if(submitting||signal.aborted||!b?.snapshot.turn||consumed.has(intent.visitId))return deny();
  const next=giftIntent(b.snapshot.turn,{centerId:p.centerId,authorizedCenterIds:[p.centerId],canChoose:true},intent.action,intent.itemId);
  if(!next||Object.keys(next).some(k=>next[k as keyof GiftIntent]!==intent[k as keyof GiftIntent]))return deny();
  submitting=true;generation++;reviewed=null;
  try{
   // Exactly one fresh ArrivalDesk proof. Core re-verifies the displayed token,
   // catalog, ACL and Visit at admission, without a duplicate large offer GET.
   const current=await visit(signal);
   if(!current||!sameVisit(b.snapshot.scope,bind(current)))return deny();
   // Deterministic bounded idempotency: exact intent survives network uncertainty
   // and reload, while different item/token/action cannot impersonate a retry.
   const key=["gift",next.visitId,b.choice.offerToken,next.action,next.itemId??"skip"].join(":");
   const receipt=await client(b.snapshot.scope).submit(b.choice,next.action,next.itemId,key,signal);
   if(receipt.visitId!==next.visitId)return deny();
   consumed.add(next.visitId);
   return next.visitId;
  }finally{generation++;reviewed=null;submitting=false;}
 };
 return {read,submit};
}
