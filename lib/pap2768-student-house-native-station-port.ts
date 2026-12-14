/** PAP-2768 native Station reads. The actual ArrivalDesk identifies the
 * active fixture Visit; neither the mock port nor the URL chooses a learner. */
import {projectReceptionDay,type ReceptionDaySnapshot} from "./tos-reception-day-api";
import {readRuntimeGiftSnapshot,type RuntimeGiftReadPort} from "./pap2768-student-house-runtime-read";
import {bindRuntimeAsyncGift} from "./pap2768-student-house-runtime-async";
import {asyncGiftStationTurn,advanceAsyncGiftScene,observeAsyncGiftArrival} from "./pap2768-student-house-async-review";
import {giftIntent,type GiftIntent,type GiftTurn} from "./pap2768-student-house-gift";
import {simulationScope,createNativeGiftSimulationPort,type NativeGiftSimulationScope} from "./pap2768-student-house-native-simulation";
import type {NativeGiftStageProof} from "./pap2768-student-house-native-stage";
import type {GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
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
 const read=async(signal:AbortSignal):Promise<NativeGiftStationSnapshot|null>=>{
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
  return {scope,turn:mock.read.phase==="CHOICE"?asyncGiftStationTurn(advanceAsyncGiftScene(observeAsyncGiftArrival(binding.review))):null};
 };
 const submit=async(intent:GiftIntent,signal:AbortSignal)=>{
  const fresh=await read(signal);
  if(!fresh?.turn)return deny();
  const next=giftIntent(fresh.turn,{centerId:p.centerId,authorizedCenterIds:[p.centerId],canChoose:true},intent.action,intent.itemId);
  if(!next||Object.keys(next).some(k=>next[k as keyof GiftIntent]!==intent[k as keyof GiftIntent]))return deny();
  await simulated.submit(fresh.scope,next,signal);
  return fresh.scope.visitId;
 };
 return {read,submit};
}
