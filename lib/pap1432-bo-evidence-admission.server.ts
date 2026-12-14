import {authorizeBoShell,type BoShellGateEnv} from "./bo-shell-gate";
import {teamCredentialFromHeaders} from "./team-auth";
import {callBoAccessCoreWithCredential} from "./bo-core";
import {decodeEvidenceList} from "./bo-timekeeping-evidence-runtime";
import {isoToLocalInput} from "./bo-timekeeping-local-time";
import {CAMERA_STAGE_HOST,CAMERA_STAGE_PATH,type CameraStageEnv} from "./pap1612-camera-stage-route";
import {selectCameraRuntimeCenter} from "./pap1431-camera-runtime-centers";
export type BoEvidenceRuntimeEnv=BoShellGateEnv&CameraStageEnv&{BO_TIMEKEEPING_EVIDENCE_RUNTIME?:string;CAMERA_RUNTIME_ADDITIONAL_CENTER_ID?:string};
export type BoEvidenceRuntimeProof=Readonly<{actorId:string;centerId:string;workDate:string}>;
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function fail():never{throw Error("Evidence runtime admission denied");}
export async function authorizeBoEvidenceRuntime(url:URL,headers:Headers,env:BoEvidenceRuntimeEnv,now=new Date()):Promise<BoEvidenceRuntimeProof>{
 const actorId=env.BO_CAMERA_M1_REVIEW_ACTOR_ID;
 if(typeof window!=="undefined"||env.APP_ENV!=="staging"||env.BO_TIMEKEEPING_EVIDENCE_RUNTIME!=="enabled"||env.BO_CAMERA_M1_REVIEW!=="disabled"||
 url.origin!=="https://"+CAMERA_STAGE_HOST.BO||url.pathname!==CAMERA_STAGE_PATH.BO||headers.get("host")!==CAMERA_STAGE_HOST.BO||url.hash||url.username||url.password||
 !actorId||!id.test(actorId)||headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))return fail();
 const q=url.searchParams;
 if(q.size!==0&&(q.size!==1||q.getAll("centerId").length!==1))return fail();
 const centerId=selectCameraRuntimeCenter(env.CAMERA_M1_REVIEW_CENTER_ID,env.CAMERA_RUNTIME_ADDITIONAL_CENTER_ID,q.size===0?env.CAMERA_M1_REVIEW_CENTER_ID:q.get("centerId"),[actorId]);
 if(!centerId)return fail();
 const credential=await teamCredentialFromHeaders(headers,env,"BO");
 if(credential.kind!=="password")return fail();
 const actor=await authorizeBoShell(headers,env);
 const allowed=(p:typeof actor)=>p.userId===actorId&&p.staffMemberId!==null&&id.test(p.staffMemberId)&&p.entitled&&p.permissionKeys.includes("staff.timekeeping.view")&&p.permissionKeys.includes("staff.timekeeping.photo.view");
 if(!allowed(actor))return fail();
 const centers=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"GET",path:"workforce/timekeeping/centers"},credential);
 const rows=(centers.body as {data?:unknown}|null)?.data;
 if(centers.status!==200||!Array.isArray(rows))return fail();
 const matches=rows.filter(r=>r&&typeof r==="object"&&r.id===centerId);
 if(matches.length!==1||typeof matches[0].timeZone!=="string")return fail();
 const workDate=isoToLocalInput(now.toISOString(),matches[0].timeZone).slice(0,10);
 const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"GET",path:"workforce/timekeeping/photo-evidence?workDate="+workDate+"&limit=1",resource:{centerId}},credential);
 if(result.status!==200)return fail();
 const page=decodeEvidenceList(result.body,centerId,1);
 if(page.rows.some(r=>r.workDate!==workDate))return fail();
 const current=await authorizeBoShell(headers,env);
 if(!allowed(current)||current.staffMemberId!==actor.staffMemberId)return fail();
 return Object.freeze({actorId,centerId,workDate});
}
