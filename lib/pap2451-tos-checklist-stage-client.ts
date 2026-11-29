/** PAP-2451: exact protected review URL and minimal proof validation; no permission grant. */
import {CHECKLIST_STAGE_HOST} from "./pap2451-checklist-stage-route";
import {resolveTosClassroomOpeningPath} from "./tos-vnext-pathnames";
export type TosChecklistStageProof=Readonly<{surface:"TOS";actorId:string;centerId:string;runningClassId:string;localDate:string}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function checklistTosStageLocation(url:URL,proof:TosChecklistStageProof){
 const route=resolveTosClassroomOpeningPath(url.pathname);
 return url.origin==="https://"+CHECKLIST_STAGE_HOST.TOS&&!url.hash&&!url.username&&!url.password&&proof.surface==="TOS"&&uuid.test(proof.actorId)&&uuid.test(proof.centerId)&&uuid.test(proof.runningClassId)&&route?.runningClassId===proof.runningClassId&&route.localDate===proof.localDate&&url.searchParams.size===1&&url.searchParams.get("centerId")===proof.centerId;
}
export function checklistTosProofRequest(url:URL){
 if(url.origin!=="https://"+CHECKLIST_STAGE_HOST.TOS||url.pathname!=="/api/workforce/checklist-review-admission"||url.hash||url.username||url.password||url.searchParams.size!==3)return null;
 const centerId=url.searchParams.get("centerId"),runningClassId=url.searchParams.get("runningClassId"),localDate=url.searchParams.get("localDate");
 if(!centerId||!runningClassId||!localDate||!uuid.test(centerId)||!uuid.test(runningClassId)||!resolveTosClassroomOpeningPath("/tos/classroom/"+runningClassId+"/"+localDate+"/opening"))return null;
 return {centerId,runningClassId,localDate};
}
export async function verifyTosChecklistStageClient(url:URL,proof:TosChecklistStageProof,signal:AbortSignal,fetcher:typeof fetch=fetch){
 if(!checklistTosStageLocation(url,proof))throw Error("Review route denied");
 const query=new URLSearchParams({centerId:proof.centerId,runningClassId:proof.runningClassId,localDate:proof.localDate});
 const response=await fetcher("/api/workforce/checklist-review-admission?"+query,{method:"GET",cache:"no-store",credentials:"same-origin",signal});
 if(!response.ok)throw Error("Review admission denied");
 const data=(await response.json())?.data;
 if(!data||Object.keys(data).length!==5||Object.entries(proof).some(([k,v])=>data[k]!==v))throw Error("Review proof changed");
 signal.throwIfAborted();
}
