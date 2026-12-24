/** PAP-2768: independently authorized, read-only native TV snapshot.
 * The canonical host owns the verified viewer proof. This adapter does not
 * issue credentials, authorize new scopes, simulate presence or grant Items.
 * Return only the pinned learner's projection, never another QA/pilot actor.
 */
import {parsePresenceSnapshot,type PresenceActor} from "@/app/pinoria-tv/presence-contract";
import {parsePublishedTvPolicyProjection,type ViewerPublishedProjection} from "./pinoria-tv-viewer-published";
import {dressingReadUrl,parseDressingProjection,type DressingItem} from "./pinoria-tv-dressing-read";
import {STUDENT_HOUSE_STAGE_HOST,type StudentHouseStageProof} from "./pap2768-student-house-stage-contract";
import type {NativeAsyncTvScope} from "./pap2768-student-house-native-async-tv";

export type NativeAsyncTvReadAdmission=NativeAsyncTvScope&Readonly<{actorId:string;staffMemberId:string}>;
export type NativeAsyncTvReadPort=Readonly<{
 origin:string;
 verifyViewer:(signal:AbortSignal)=>Promise<StudentHouseStageProof>;
 fetch:typeof fetch;
}>;
export type NativeAsyncTvSnapshot=Readonly<{
 published:Readonly<{data:ViewerPublishedProjection}>;
 presence:Readonly<{data:Readonly<{centerId:string;cursor:number;actors:readonly PresenceActor[]}>}>;
 dressing:Readonly<{data:Readonly<{centerId:string;policyRef:string;visitId:string;items:readonly DressingItem[]}>}>|null;
 cursor:number;present:boolean;
}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const deny=():never=>{throw Error("Gift TV read not admitted");};
export async function readNativeAsyncTvSnapshot(a:NativeAsyncTvReadAdmission,port:NativeAsyncTvReadPort,signal:AbortSignal,minimumCursor:number,needsDressing:boolean):Promise<NativeAsyncTvSnapshot>{
 const sourceType=a.sourceType??"STUDENT_VISIT";
 const staff=sourceType==="TIMEKEEPING_SESSION";
 if((staff?a.studentProfileId!==null:!a.studentProfileId||!uuid.test(a.studentProfileId))||a.environment!=="staging"||a.canView!==true||a.isolatedReview!==true||port.origin!=="https://"+STUDENT_HOUSE_STAGE_HOST||
 ![a.actorId,a.staffMemberId,a.centerId,a.visitId,a.selfId].every(id=>uuid.test(id))||
 a.policyRef!=="tvp2-house-ambient-"+a.centerId||!Number.isSafeInteger(minimumCursor)||minimumCursor<0||signal.aborted)return deny();
 const check=async()=>{
  const p=await port.verifyViewer(signal);
  if(signal.aborted||p.surface!=="TV"||p.actorId!==a.actorId||p.staffMemberId!==a.staffMemberId||p.centerId!==a.centerId)return deny();
 };
 await check();
 const get=async(path:string):Promise<unknown>=>{
  signal.throwIfAborted();
  const r=await port.fetch(path,{method:"GET",cache:"no-store",credentials:"same-origin",redirect:"error",signal});
  if(r.status!==200||signal.aborted)return deny();
  const data:unknown=await r.json();signal.throwIfAborted();return data;
 };
 const q=new URLSearchParams({centerId:a.centerId,policyRef:a.policyRef});
 const policy=async()=>{
  const p=parsePublishedTvPolicyProjection(await get("/api/tos-learning/pinoria/tv-policies/published?"+q),{centerId:a.centerId,policyRef:a.policyRef,surface:"TOS"});
  return p??deny();
 };
 const presence=async(floor:number)=>{
  const raw=await get("/api/tos-learning/pinoria/tv-policies/house-ambient/snapshot?"+q);
  if(!record(raw)||!record(raw.data)||raw.data.centerId!==a.centerId)return deny();
  const snap=parsePresenceSnapshot(raw.data);
  if(!Number.isSafeInteger(snap.cursor)||snap.cursor<floor)return deny();
  const matching=snap.actors.filter(x=>x.sources.some(s=>s.sourceType===sourceType&&s.sourceId===a.visitId));
  if(matching.length>1)return deny();
  const actor=matching[0];
  if(actor&&(actor.actorType!==(staff?"STAFF":"LEARNER")||actor.pinoriaSelfId!==a.selfId||
    (!staff&&actor.experience&&actor.experience.studentProfileId!==a.studentProfileId)))return deny();
  return {cursor:snap.cursor,actor:actor??null};
 };
 const published=await policy(),first=await presence(minimumCursor);
 let items:DressingItem[]|null=null;
 if(first.actor&&needsDressing){
  const url=dressingReadUrl(a);if(!url)return deny();
  items=parseDressingProjection(await get(url),a);
  if(items===null)return deny();
 }
 // Re-read published policy and physical presence after the potentially large
 // Dressing read; reject policy drift and stale cursor, discard departed offers.
 const finalPolicy=await policy();if(JSON.stringify(finalPolicy)!==JSON.stringify(published))return deny();
 const last=await presence(first.cursor);
 await check();
 if(!first.actor&&last.actor)return deny(); // a fresh cycle must acquire offers
 if(first.actor&&last.actor){
  const source=(x:PresenceActor)=>x.sources.find(s=>s.sourceType===sourceType&&s.sourceId===a.visitId);
  if(source(first.actor)?.openedAt!==source(last.actor)?.openedAt)return deny();
 }
 return {published:{data:finalPolicy},presence:{data:{centerId:a.centerId,cursor:last.cursor,actors:last.actor?[last.actor]:[]}},dressing:last.actor&&items!==null?{data:{centerId:a.centerId,policyRef:a.policyRef,visitId:a.visitId,items}}:null,cursor:last.cursor,present:!!last.actor};
}
