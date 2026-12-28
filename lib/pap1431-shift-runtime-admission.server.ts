/** PAP-2914: version-pinned server admission using canonical Staff self-record ACL. */
import {configuredShiftRuntimeProof,shiftRuntimeRoute,type ShiftRuntimeEnv,type ShiftRuntimeProof} from "./pap1431-shift-runtime-admission";
import type {TosVNextHomeShiftEntry} from "./tos-vnext-canonical-entry";
import type {TosV4GateEnv} from "./tos-v4-staging-gate";
import {teamCredentialFromHeaders} from "./team-auth";
import {callWorkforceCoreWithCredential} from "./workforce-core";
export type ShiftServerEnv=TosV4GateEnv&ShiftRuntimeEnv&{TOS_SHIFT_RUNTIME_CORE_VERSION_ID?:string};
const version=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const canonical=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
type Scope={userId?:unknown;staffMemberId?:unknown;founderMode?:unknown;centers?:unknown};
function object(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==="object"&&!Array.isArray(v);}
function data(v:unknown):unknown{return object(v)?v.data:undefined;}
export async function authorizeShiftRuntime(url:URL,headers:Headers,env:ShiftServerEnv,entry:TosVNextHomeShiftEntry):Promise<ShiftRuntimeProof|null>{
 if(typeof window!=="undefined"||headers.get("host")!=="tos.staging.pinohouse.art"||env.APP_ENV!=="staging"||env.TOS_SHIFT_RUNTIME_ADMISSION!=="enabled"||env.TOS_CAMERA_M1_REVIEW==="enabled")return null;
 if(headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))return null;
 if(url.origin!=="https://tos.staging.pinohouse.art"||url.hash||url.username||url.password||!shiftRuntimeRoute(entry)||entry.route.path!==url.pathname||!entry.centerId||url.searchParams.size!==1||url.searchParams.get("centerId")!==entry.centerId)return null;
 try{
  const credential=await teamCredentialFromHeaders(headers,env,"TOS");
  if(credential.kind!=="password")return null;
  // Resolve once per admission over the private binding. Never trust a browser pin
  // or retry against a different deployment midway through the four scoped reads.
  const serving=await env.PINO_WORKFORCE_CORE.shiftAdmissionVersion?.();
  if(!object(serving)||serving.contract!=="shift-admission.v1")return null;
  const expected=serving.versionId;
  if(typeof expected!=="string"||!version.test(expected))return null;
  const read=async(path:string,body?:unknown)=>{
   const result=await callWorkforceCoreWithCredential(env.PINO_WORKFORCE_CORE,{method:"GET",path,...(body===undefined?{}:{body})},credential,{expectedCoreVersionId:expected});
   if(result.status!==200)throw Error("Version-pinned Core read denied");
   return data(result.body);
  };
  const first=await read("/context");
  if(!object(first))return null;
  const proof=configuredShiftRuntimeProof({url,env,entry,actor:first as Scope,providerAdmitted:true});
  if(!proof)return null;
  const current=await read("/timekeeping/current",{centerId:proof.centerId});
  if(current!==null&&(!object(current)||typeof current.id!=="string"||!canonical.test(current.id)||current.centerId!==proof.centerId||current.staffMemberId!==proof.staffId||current.status!=="OPEN"))return null;
  // Core getSelfState is read-only; it enforces active linked Staff, exact Center
  // surface admission and staff.timekeeping.record_self, unlike /timekeeping/current.
  // This is permission proof, not an override of assignment or clock eligibility.
  const permissionProof=await read("/check-in-exceptions/status",{centerId:proof.centerId});
  if(!object(permissionProof)||typeof permissionProof.kind!=="string"||!["ELIGIBLE_ASSIGNMENT","NO_ELIGIBLE_ASSIGNMENT","REQUESTED","APPROVED","DECLINED","CANCELLED"].includes(permissionProof.kind))return null;
  const second=await read("/context");
  if(!object(second))return null;
  const fresh=configuredShiftRuntimeProof({url,env,entry,actor:second as Scope,providerAdmitted:true});
  return fresh&&fresh.actorId===proof.actorId&&fresh.staffId===proof.staffId&&fresh.centerId===proof.centerId&&fresh.historyRecoveryOnly===proof.historyRecoveryOnly?fresh:null;
 }catch{return null;}
}
