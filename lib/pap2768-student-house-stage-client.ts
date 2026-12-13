/** Presentation recheck only; server remains authoritative. No business command. */
import {studentHouseStageRoute,STUDENT_HOUSE_STAGE_HOST,type StudentHouseStageProof} from "./pap2768-student-house-stage-contract";
import {STUDENT_HOUSE_PROOF_PATH as proofPath} from "./pap2768-student-house-stage-ingress";
const fail=():never=>{throw Error("Student House review admission denied");};
export async function verifyStudentHouseStageClient(url:URL,proof:StudentHouseStageProof,signal:AbortSignal,fetcher:typeof fetch=fetch){
 const route=studentHouseStageRoute(url,{actorId:proof.actorId,centerId:proof.centerId});
 if(!route||route!==proof.surface||!proof.staffMemberId||(typeof window!=="undefined"&&window.location.origin!==url.origin))return fail();
 signal.throwIfAborted();
 const req=new URL(proofPath,"https://"+STUDENT_HOUSE_STAGE_HOST);
 req.searchParams.set("surface",route);
 const response=await fetcher(req.toString(),{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
 if(response.status!==200)return fail();
 const body=await response.json();signal.throwIfAborted();
 const d=body?.data;
 if(!d||typeof d!=="object"||Array.isArray(d)||Object.keys(d).sort().join(",")!=="actorId,centerId,staffMemberId,surface"||d.actorId!==proof.actorId||d.centerId!==proof.centerId||d.staffMemberId!==proof.staffMemberId||d.surface!==route)return fail();
 return Object.freeze({...proof});
}
