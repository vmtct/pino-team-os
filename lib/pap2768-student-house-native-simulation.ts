/** PAP-2768 native M1B, missing-contract review port only.
 * An external isolated QA harness supplies this transport. Without the
 * harness the endpoint is deliberately inert. Never intercept Core reads.
 * The protected native proof, not this simulated response, admits each call.
 */
import {createAsyncGiftReview,type GiftWearing,GIFT_WEAR_SLOTS} from "./pap2768-student-house-async-review";
import {projectGiftWearing} from "./pap2768-student-house-wearing-projection";
import type {RuntimeAsyncGiftSeed} from "./pap2768-student-house-runtime-async";
import type {NativeAsyncTvRead} from "./pap2768-student-house-native-async-tv";
import type {NativeGiftStageProof} from "./pap2768-student-house-native-stage";
import type {GiftIntent} from "./pap2768-student-house-gift";
import {STUDENT_HOUSE_STAGE_HOST} from "./pap2768-student-house-stage-contract";

export const NATIVE_GIFT_SIMULATION_PATH="/api/workforce/student-house-review-simulation";
export type NativeGiftSimulationScope=Readonly<{actorId:string;staffMemberId:string;centerId:string;studentProfileId:string;selfId:string;visitId:string;checkedInAt:string}>;
export type NativeGiftSimulationRead=Readonly<{seed:RuntimeAsyncGiftSeed;read:NativeAsyncTvRead}>;
type Port=Readonly<{origin:string;proof:NativeGiftStageProof;verify:(signal:AbortSignal)=>Promise<NativeGiftStageProof>;fetch:typeof fetch}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const keys=["actorId","staffMemberId","centerId","studentProfileId","selfId","visitId","checkedInAt"] as const;
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const deny=():never=>{throw Error("Native Gift simulation not admitted");};
function exactScope(p:NativeGiftStageProof,s:NativeGiftSimulationScope){
 return keys.slice(0,5).every(k=>p[k as keyof NativeGiftStageProof]===s[k])&&keys.slice(0,6).every(k=>uuid.test(s[k]))&&Number.isFinite(Date.parse(s.checkedInAt));
}
export function simulationScope(p:NativeGiftStageProof,visitId:string,checkedInAt:string):NativeGiftSimulationScope{
 const s={actorId:p.actorId,staffMemberId:p.staffMemberId,centerId:p.centerId,studentProfileId:p.studentProfileId,selfId:p.selfId,visitId,checkedInAt};
 if(!exactScope(p,s))return deny();return s;
}
export function parseNativeGiftSimulationRead(raw:unknown,s:NativeGiftSimulationScope):NativeGiftSimulationRead|null{
 try{
  if(!rec(raw)||raw.kind!=="STAGING_SIMULATED_REVIEW"||!rec(raw.scope)||Object.keys(raw.scope).length!==keys.length||keys.some(k=>(raw.scope as Record<string,unknown>)[k]!==s[k])||!rec(raw.seed)||!rec(raw.read))return null;
  const seed=raw.seed as unknown as RuntimeAsyncGiftSeed,read=raw.read as unknown as NativeAsyncTvRead;
  if(seed.actorId!==s.actorId||seed.centerId!==s.centerId||seed.studentProfileId!==s.studentProfileId||seed.visitId!==s.visitId||seed.wearing.selfId!==s.selfId||
   read.centerId!==s.centerId||read.visitId!==s.visitId||read.wearing.selfId!==s.selfId||!["HELLO","CHOICE","AMBIENT"].includes(read.phase))return null;
  const initial=createAsyncGiftReview({centerId:s.centerId,visitId:s.visitId,learnerName:"QA fixture",offerRevision:1,catalog:seed.catalog,owned:seed.owned,wearing:seed.wearing});
  if(!projectGiftWearing(initial.wearing,seed.media)||!projectGiftWearing(read.wearing,seed.media))return null;
  const changed=GIFT_WEAR_SLOTS.filter(k=>read.wearing.slots[k]!==initial.wearing.slots[k]);
  if(changed.length===0?read.wearing.version!==initial.wearing.version:changed.length!==1||read.phase!=="AMBIENT"||read.wearing.version!==initial.wearing.version+1||!initial.fixture.catalog.some(i=>i.slot===changed[0]&&i.itemId===read.wearing.slots[changed[0]]))return null;
  return {seed,read};
 }catch{return null;}
}
export function createNativeGiftSimulationPort(port:Port){
 const verify=async(s:NativeGiftSimulationScope,signal:AbortSignal)=>{
  if(port.origin!=="https://"+STUDENT_HOUSE_STAGE_HOST||!exactScope(port.proof,s)||signal.aborted)return deny();
  const p=await port.verify(signal);
  if(signal.aborted||!exactScope(p,s)||p.surface!==port.proof.surface)return deny();
 };
 const request=async(s:NativeGiftSimulationScope,signal:AbortSignal,intent?:GiftIntent)=>{
  await verify(s,signal);
  if(intent&&(port.proof.surface!=="STATION"||intent.centerId!==s.centerId||intent.visitId!==s.visitId||!Number.isSafeInteger(intent.offerRevision)||intent.offerRevision<1||
    (intent.action==="SELECT"?!intent.itemId||!uuid.test(intent.itemId):intent.action!=="SKIP"||intent.itemId!==null)))return deny();
  const url=NATIVE_GIFT_SIMULATION_PATH+"?"+new URLSearchParams({...s,surface:port.proof.surface});
  const r=await port.fetch(url,{method:intent?"POST":"GET",cache:"no-store",credentials:"same-origin",redirect:"error",signal,...(intent?{headers:{"content-type":"application/json"},body:JSON.stringify({kind:"STAGING_SIMULATED_REVIEW",intent})}:{})});
  if(r.status!==(intent?202:200)||signal.aborted)return deny();
  const raw:unknown=await r.json();await verify(s,signal);return raw;
 };
 return {
  read:async(s:NativeGiftSimulationScope,signal:AbortSignal)=>parseNativeGiftSimulationRead(await request(s,signal),s)??deny(),
  submit:async(s:NativeGiftSimulationScope,intent:GiftIntent,signal:AbortSignal)=>{
   const raw=await request(s,signal,intent);
   if(!rec(raw)||raw.kind!=="STAGING_SIMULATED_REVIEW"||raw.accepted!==true||raw.visitId!==s.visitId||raw.offerRevision!==intent.offerRevision||raw.action!==intent.action||raw.itemId!==intent.itemId)return deny();
  }
 };
}
