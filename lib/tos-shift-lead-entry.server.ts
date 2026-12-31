import {teamCredentialFromHeaders} from "./team-auth";
import {callWorkforceCoreWithCredential} from "./workforce-core";
import type {TosV4GateEnv} from "./tos-v4-staging-gate";
import {resolveShiftLeadEntry,resolveShiftLeadWorkspaceAccess,matchesWorkspaceAccess,type ShiftLeadWorkspaceAccess} from "./tos-shift-lead-entry";
import {readShiftLeadWorkspace,projectStandbyShiftLeadWorkspace,type ShiftLeadWorkspaceRuntimeModel} from "./tos-shift-lead-workspace-model";
import type {StaffDutyBoard} from "./workforce-api";
export type ShiftLeadServerEnv=TosV4GateEnv&{TOS_SHIFT_LEAD_WORKSPACE_ADMISSION?:string;TOS_SHIFT_LEAD_CORE_VERSION_ID?:string};
const version=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function workspaceReader(headers:Headers,env:ShiftLeadServerEnv){
 if(typeof window!=="undefined"||headers.get("host")!=="tos.staging.pinohouse.art"||env.APP_ENV!=="staging"||
  env.TOS_SHIFT_LEAD_WORKSPACE_ADMISSION!=="enabled"||headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))return null;
 const pinned=env.TOS_SHIFT_LEAD_CORE_VERSION_ID;
 if(!pinned||!version.test(pinned))return null;
 try{
  const credential=await teamCredentialFromHeaders(headers,env,"TOS");
  if(credential.kind!=="password")return null;
  return async(path:string,body?:Readonly<Record<string,string>>)=>{
   const res=await callWorkforceCoreWithCredential(env.PINO_WORKFORCE_CORE,{method:"GET",path,...(body?{body}:{})},credential,{expectedCoreVersionId:pinned});
   if(res.status!==200||!res.body||typeof res.body!=="object"||!("data" in res.body))throw Error("Shift lead read unavailable");
   return res.body.data;
  };
 }catch{return null}
}
/** Role-based Staging workspace admission, not a command grant. */
export async function authorizeShiftLeadWorkspace(headers:Headers,env:ShiftLeadServerEnv,centerId:string):Promise<ShiftLeadWorkspaceAccess|null>{
 const read=await workspaceReader(headers,env);
 return read?resolveShiftLeadWorkspaceAccess(read,centerId):null;
}
export async function loadShiftLeadWorkspace(headers:Headers,env:ShiftLeadServerEnv,centerId:string):Promise<ShiftLeadWorkspaceRuntimeModel|null>{
 const read=await workspaceReader(headers,env);
 if(!read)return null;
 const access=await resolveShiftLeadWorkspaceAccess(read,centerId);
 if(!access)return null;
 const scope=await resolveShiftLeadEntry(read,centerId);
 if(!scope)return projectStandbyShiftLeadWorkspace(access);
 if(!matchesWorkspaceAccess(access,scope))return null;
 // Existing lifecycle proof stays strict. No duty/command client is mounted when unverified.
 return await readShiftLeadWorkspace(scope,async(c,workDate)=>await read("/duty/board",{centerId:c,workDate}) as StaffDutyBoard)
  ??projectStandbyShiftLeadWorkspace(access);
}