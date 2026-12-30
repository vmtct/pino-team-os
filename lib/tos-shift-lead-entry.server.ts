import {teamCredentialFromHeaders} from "./team-auth";
import {callWorkforceCoreWithCredential} from "./workforce-core";
import type {TosV4GateEnv} from "./tos-v4-staging-gate";
import {resolveShiftLeadEntry,type ShiftLeadEntryProof} from "./tos-shift-lead-entry";
import {readShiftLeadWorkspace,type ShiftLeadWorkspaceRuntimeModel} from "./tos-shift-lead-workspace-model";
import type {StaffDutyBoard} from "./workforce-api";
export type ShiftLeadServerEnv=TosV4GateEnv&{TOS_SHIFT_LEAD_WORKSPACE_ADMISSION?:string;TOS_SHIFT_LEAD_CORE_VERSION_ID?:string};
const version=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Core-pinned M1B read admission, independently gated; is not a command grant. */
export async function authorizeShiftLeadWorkspace(headers:Headers,env:ShiftLeadServerEnv,centerId:string):Promise<ShiftLeadEntryProof|null>{
 if(typeof window!=="undefined"||headers.get("host")!=="tos.staging.pinohouse.art"||env.APP_ENV!=="staging"||
  env.TOS_SHIFT_LEAD_WORKSPACE_ADMISSION!=="enabled"||headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))return null;
 const pinned=env.TOS_SHIFT_LEAD_CORE_VERSION_ID;
 if(!pinned||!version.test(pinned))return null;
 try{
  const credential=await teamCredentialFromHeaders(headers,env,"TOS");
  if(credential.kind!=="password")return null;
  return await resolveShiftLeadEntry(async(path,body)=>{
   const res=await callWorkforceCoreWithCredential(env.PINO_WORKFORCE_CORE,{method:"GET",path,...(body?{body}:{})},credential,{expectedCoreVersionId:pinned});
   if(res.status!==200||!res.body||typeof res.body!=="object"||!("data" in res.body))throw Error("Shift lead read unavailable");
   return res.body.data;
  },centerId);
 }catch{return null}
}
export async function loadShiftLeadWorkspace(headers:Headers,env:ShiftLeadServerEnv,centerId:string):Promise<ShiftLeadWorkspaceRuntimeModel|null>{
 const scope=await authorizeShiftLeadWorkspace(headers,env,centerId);
 if(!scope)return null;
 try{
  const credential=await teamCredentialFromHeaders(headers,env,"TOS");
  if(credential.kind!=="password")return null;
  const expected=env.TOS_SHIFT_LEAD_CORE_VERSION_ID;
  if(!expected||!version.test(expected))return null;
  return readShiftLeadWorkspace(scope,async(c,workDate)=>{
   const res=await callWorkforceCoreWithCredential(env.PINO_WORKFORCE_CORE,{method:"GET",path:"/duty/board",body:{centerId:c,workDate}},credential,{expectedCoreVersionId:expected});
   if(res.status!==200||!res.body||typeof res.body!=="object"||!("data" in res.body))throw Error("Duty board unavailable");
   return res.body.data as StaffDutyBoard;
  });
 }catch{return null}
}
