/** PAP-2768 native proof recheck, exact canonical host. No simulation authority. */
import {nativeGiftStageSurface,type NativeGiftStageProof} from "./pap2768-student-house-native-stage";
import {STUDENT_HOUSE_STAGE_HOST} from "./pap2768-student-house-stage-contract";
import {STUDENT_HOUSE_PROOF_PATH} from "./pap2768-student-house-stage-ingress";
const deny=():never=>{throw Error("Native Gift review not admitted");};
export async function verifyNativeGiftStageClient(url:URL,proof:NativeGiftStageProof,signal:AbortSignal,fetcher:typeof fetch=fetch):Promise<NativeGiftStageProof>{
 const surface=nativeGiftStageSurface(url,proof);
 if(!surface||surface!==proof.surface||!proof.staffMemberId||signal.aborted||(typeof window!=="undefined"&&window.location.origin!==url.origin))return deny();
 const req=new URL(STUDENT_HOUSE_PROOF_PATH,"https://"+STUDENT_HOUSE_STAGE_HOST);req.searchParams.set("surface",surface);
 const r=await fetcher(req.toString(),{method:"GET",cache:"no-store",credentials:"same-origin",redirect:"error",signal});if(r.status!==200)return deny();
 const b=await r.json();signal.throwIfAborted();const d=b?.data;
 const keys=["actorId","centerId","selfId","staffMemberId","studentProfileId","surface"] as const;
 if(!d||typeof d!=="object"||Array.isArray(d)||Object.keys(d).sort().join(",")!==keys.join(",")||keys.some(k=>d[k]!==proof[k]))return deny();
 return Object.freeze({...proof});
}
