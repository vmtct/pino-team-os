/** PAP-2768 — native Station review input, read-only. The host admits the exact
 * QA fixture and real Staff scope; this adapter cannot create a Visit or grant.
 * The existing TV display read and ArrivalDesk remain authoritative. */
import {projectReceptionDay,type ReceptionDaySnapshot,type ReceptionDayVisit} from "./tos-reception-day-api";
import {dressingReadUrl,parseDressingProjection} from "./pinoria-tv-dressing-read";
import type {GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import {STUDENT_HOUSE_STAGE_HOST,type StudentHouseStageProof} from "./pap2768-student-house-stage-contract";

export type RuntimeGiftRead=Readonly<{visit:ReceptionDayVisit;projection:unknown}>;
export type RuntimeGiftReadPort=Readonly<{
 origin:string;
 verifyStation:(signal:AbortSignal)=>Promise<StudentHouseStageProof>;
 fetch:typeof fetch;
}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const deny=()=>{throw Error("Gift review read not admitted");};
export async function readRuntimeGiftSnapshot(
 admission:GiftRuntimeReviewAdmission,localDate:string,port:RuntimeGiftReadPort,signal:AbortSignal,
):Promise<RuntimeGiftRead|null>{
 if(port.origin!=="https://"+STUDENT_HOUSE_STAGE_HOST||admission.environment!=="staging"||
  admission.canChoose!==true||!admission.authorizedCenterIds.includes(admission.centerId)||
  ![admission.actorId,admission.centerId,admission.fixtureStudentProfileId,admission.visitId].every(id=>uuid.test(id))||
  !/^\d{4}-\d{2}-\d{2}$/.test(localDate)||signal.aborted)return deny();
 const check=async()=>{
  const proof=await port.verifyStation(signal);
  if(signal.aborted||proof.surface!=="STATION"||proof.actorId!==admission.actorId||
   proof.centerId!==admission.centerId||!uuid.test(proof.staffMemberId))return deny();
  return proof.staffMemberId;
 };
 const staff=await check();
 const get=async(path:string)=>{
  const response=await port.fetch(path,{method:"GET",cache:"no-store",credentials:"same-origin",signal});
  if(!response.ok||signal.aborted)return deny();
  return response.json();
 };
 const raw=await get("/api/tos-learning/arrival-desk?"+new URLSearchParams({centerId:admission.centerId,localDate})) as {data?:ReceptionDaySnapshot};
 if(!raw?.data)return deny();
 // Validate the complete Center-day snapshot before inspecting its exact fixture.
 projectReceptionDay(raw.data,admission.centerId,localDate);
 const matches=raw.data.dayVisits.filter(v=>v.id===admission.visitId&&v.studentProfileId===admission.fixtureStudentProfileId);
 if(matches.length!==1){if(await check()!==staff)return deny();return null;}
 const visit=matches[0];
 // Physical checkout is explicit evidence; never infer it from a missing Visit or offer.
 if(visit.checkedOutAt!==null){if(await check()!==staff)return deny();return {visit,projection:null};}
 const scope={centerId:admission.centerId,visitId:admission.visitId,policyRef:"tvp2-house-ambient-"+admission.centerId};
 const url=dressingReadUrl(scope);if(!url)return deny();
 const projection=await get(url);
 if(parseDressingProjection(projection,scope)===null||await check()!==staff)return deny();
 return {visit,projection};
}
