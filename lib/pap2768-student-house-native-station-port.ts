/** PAP-2768 native Station reads. The actual ArrivalDesk identifies the
 * active fixture Visit; neither the mock port nor the URL chooses a learner. */
import {projectReceptionDay,type ReceptionDaySnapshot} from "./tos-reception-day-api";
import {readRuntimeGiftSnapshot,type RuntimeGiftReadPort} from "./pap2768-student-house-runtime-read";
import {bindRuntimeAsyncGift} from "./pap2768-student-house-runtime-async";
import {asyncGiftStationTurn,advanceAsyncGiftScene,observeAsyncGiftArrival} from "./pap2768-student-house-async-review";
import {giftIntent,type GiftIntent,type GiftTurn} from "./pap2768-student-house-gift";
import {simulationScope,createNativeGiftSimulationPort,type NativeGiftSimulationScope} from "./pap2768-student-house-native-simulation";
import type {NativeGiftStageProof} from "./pap2768-student-house-native-stage";
import {simulateRuntimeGiftReviewCommand,type GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import {STUDENT_HOUSE_STAGE_HOST} from "./pap2768-student-house-stage-contract";
type StationPort=Readonly<{origin:string;proof:NativeGiftStageProof;verify:(signal:AbortSignal)=>Promise<NativeGiftStageProof>;fetch:typeof fetch}>;
export type NativeGiftStationSnapshot=Readonly<{scope:NativeGiftSimulationScope;turn:GiftTurn|null}>;
const deny=():never=>{throw Error("Native Gift Station unavailable");};
export function createNativeGiftStationPort(port:StationPort,localDate:string){
 const p=port.proof;
 const check=async(signal:AbortSignal)=>{
  if(p.surface!=="STATION"||port.origin!=="https://"+STUDENT_HOUSE_STAGE_HOST||signal.aborted||!/^\d{4}-\d{2}-\d{2}$/.test(localDate))return deny();
  const q=await port.verify(signal);
  if(signal.aborted||q.actorId!==p.actorId||q.staffMemberId!==p.staffMemberId||q.centerId!==p.centerId||q.studentProfileId!==p.studentProfileId||q.selfId!==p.selfId||q.surface!=="STATION")return deny();
  return q;
 };
 const native:RuntimeGiftReadPort={origin:port.origin,fetch:port.fetch,verifyStation:check};
 const simulated=createNativeGiftSimulationPort({...port,verify:check});
 const readNative=async(signal:AbortSignal):Promise<Readonly<{snapshot:NativeGiftStationSnapshot;version:number}>|null>=>{
  await check(signal);
  const r=await port.fetch("/api/tos-learning/arrival-desk?"+new URLSearchParams({centerId:p.centerId,localDate}),{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
  if(r.status!==200||signal.aborted)return deny();
  const body=await r.json() as {data:ReceptionDaySnapshot};
  const model=projectReceptionDay(body.data,p.centerId,localDate);
  const visit=model.activeVisits[p.studentProfileId];
  if(!visit||visit.checkedOutAt!==null){await check(signal);return null;}
  const a:GiftRuntimeReviewAdmission={environment:"staging",actorId:p.actorId,centerId:p.centerId,fixtureStudentProfileId:p.studentProfileId,visitId:visit.id,authorizedCenterIds:[p.centerId],canChoose:true};
  const exact=await readRuntimeGiftSnapshot(a,localDate,native,signal);
  if(!exact||exact.visit.checkedOutAt!==null||exact.visit.checkedInAt!==visit.checkedInAt||exact.visit.version!==visit.version)return null;
  const scope=simulationScope(p,visit.id,visit.checkedInAt);
  const mock=await simulated.read(scope,signal);
  const binding=bindRuntimeAsyncGift(a,exact,mock.seed,1);
  if(!binding)return deny();
  await check(signal);
  return {snapshot:{scope,turn:mock.read.phase==="CHOICE"?asyncGiftStationTurn(advanceAsyncGiftScene(observeAsyncGiftArrival(binding.review))):null},version:exact.visit.version};
 };
 // Display snapshot is only an intent comparison baseline, never authorization.
 // Each command re-reads exact Visit/Dressing under fresh native proof. The
 // simulated POST independently re-admits the exact published catalog/Visit
 // and atomically rejects resolved/duplicate requests; no mock GET is needed.
 let reviewed:Readonly<{snapshot:NativeGiftStationSnapshot;version:number}>|null=null;
 let generation=0,submitting=false;
 const read=async(signal:AbortSignal):Promise<NativeGiftStationSnapshot|null>=>{
  const cycle=++generation;
  try{
   const value=await readNative(signal);
   if(cycle===generation&&!submitting)reviewed=value?.snapshot.turn?value:null;
   return value?.snapshot??null;
  }catch(e){if(cycle===generation&&!submitting)reviewed=null;throw e;}
 };
 const submit=async(intent:GiftIntent,signal:AbortSignal)=>{
  const baseline=reviewed;
  if(submitting||signal.aborted||!baseline?.snapshot.turn)return deny();
  const prior=baseline.snapshot.turn,scope=baseline.snapshot.scope;
  const next=giftIntent(prior,{centerId:p.centerId,authorizedCenterIds:[p.centerId],canChoose:true},intent.action,intent.itemId);
  if(!next||Object.keys(next).some(k=>next[k as keyof GiftIntent]!==intent[k as keyof GiftIntent]))return deny();
  submitting=true;generation++;reviewed=null;
  try{
   const a:GiftRuntimeReviewAdmission={environment:"staging",actorId:p.actorId,centerId:p.centerId,fixtureStudentProfileId:p.studentProfileId,visitId:scope.visitId,authorizedCenterIds:[p.centerId],canChoose:true};
   const exact=await readRuntimeGiftSnapshot(a,localDate,native,signal);
   if(!exact||exact.visit.checkedOutAt!==null||exact.visit.checkedInAt!==scope.checkedInAt||exact.visit.version!==baseline.version)return deny();
   if(!simulateRuntimeGiftReviewCommand(a,exact.visit,exact.projection,prior,next))return deny();
   await simulated.submit(scope,next,signal);
   return scope.visitId;
  }finally{generation++;reviewed=null;submitting=false;}
 };
 return {read,submit};
}
