/** PAP-2451: read-only staging authority checks for native review routes.
 * Do not return any live business records to the isolated fixture.
 */
import {configuredChecklistStage,checklistStageRoute,checklistBoPermissions,CHECKLIST_STAGE_HOST,type ChecklistStageEnv,type ChecklistBoStageRoute,type ChecklistStageConfig} from "./pap2451-checklist-stage-route";
import {authorizeHoShell,type HoEnv} from "./ho-auth";
import {authorizeBoShell} from "./bo-shell-gate";
import {handleBoOperationalReadRequest,type BoReadEnv} from "./bo-read-handler";
import {handleBoOpeningEvidence} from "./bo-opening-evidence-handler";
import {handleBoContextRequest} from "./bo-context-handler";
import {parseEvidenceRow} from "./bo-opening-evidence-api";
import {parseRunningClassBootstrap} from "@/app/bo/running-classes/running-class-provider";
const fail=():never=>{throw Error("Checklist review admission denied");};
type Context={userId:string;surface:string;entitled:boolean;permissionKeys:readonly string[]};
type Ports={context:()=>Promise<Context>;centers:()=>Promise<readonly string[]>;scope:()=>Promise<boolean>};
export async function verifyChecklistBoProof(route:ChecklistBoStageRoute,config:ChecklistStageConfig,ports:Ports){
 if(route.centerId!==config.centerId)return fail();
 const verify=async()=>{
  const actor=await ports.context();
  if(actor.userId!==config.boActorId||actor.surface!=="BO"||actor.entitled!==true||!checklistBoPermissions(route.module,actor.permissionKeys))return fail();
  if(!(await ports.centers()).includes(config.centerId))return fail();
 };
 await verify();
 if(await ports.scope()!==true)return fail();
 await verify();
 return Object.freeze({surface:"BO" as const,actorId:config.boActorId,centerId:config.centerId,module:route.module});
}
type Env=HoEnv&BoReadEnv&ChecklistStageEnv;
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=="object"||Array.isArray(v))return fail();return v as Record<string,unknown>;};
async function checkedData(response:Response){if(!response.ok)return fail();return object(await response.json()).data;}
export async function authorizeChecklistHoStage(url:URL,headers:Headers,env:Env){
 if(typeof window!=="undefined")return fail();
 const config=configuredChecklistStage(env),route=config&&checklistStageRoute(url,config);
 if(!route||route.surface!=="HO"||headers.get("host")!==CHECKLIST_STAGE_HOST.HO)return fail();
 const actor=await authorizeHoShell(headers,env);
 if(!actor.entitled||!actor.userId||!actor.permissionKeys.includes("team.bo.access"))return fail();
 return Object.freeze({surface:"HO" as const,actorId:actor.userId});
}
export async function authorizeChecklistBoStage(url:URL,headers:Headers,env:Env){
 if(typeof window!=="undefined")return fail();
 const config=configuredChecklistStage(env),route=config&&checklistStageRoute(url,config);
 if(!config||!route||route.surface!=="BO"||headers.get("host")!==CHECKLIST_STAGE_HOST.BO)return fail();
 const centerId=config.centerId;
 const get=async(path:string,params?:URLSearchParams)=>{
  const target=new URL("/api/bo/"+path,url.origin);
  if(params)target.search=params.toString();
  const request=new Request(target,{method:"GET",headers});
  return checkedData(await (path==="context"?handleBoContextRequest(request,env):handleBoOperationalReadRequest(request,env,path)));
 };
 return verifyChecklistBoProof(route,config,{
  context:async()=>{
   const shell=await authorizeBoShell(headers,env);
   const context=object(await get("context",new URLSearchParams({centerId})));
   if(context.userId!==shell.userId||context.surface!=="BO"||context.entitled!==true||!Array.isArray(context.permissionKeys))return fail();
   return {userId:shell.userId,surface:"BO",entitled:true,permissionKeys:context.permissionKeys.filter((key):key is string=>typeof key==="string"&&shell.permissionKeys.includes(key))};
  },
  centers:async()=>{
   const result=await get("centers");
   if(!Array.isArray(result))return fail();
   return result.map(row=>object(row).id).filter((id):id is string=>typeof id==="string");
  },
  scope:async()=>{
   if(route.module==="class"){
    parseRunningClassBootstrap(await get("delivery/bootstrap-state",new URLSearchParams({centerId})),centerId);
    return true;
   }
   const target=new URL("/api/bo/opening-evidence",url.origin);
   target.search=new URLSearchParams({centerId,offset:"0",limit:"1",subjectType:"CLASS"}).toString();
   const data=object(await checkedData(await handleBoOpeningEvidence(new Request(target,{method:"GET",headers}),env,[])));
   if(!Array.isArray(data.rows)||data.rows.length>1||typeof data.total!=="number"||!Number.isSafeInteger(data.total)||data.total<data.rows.length)return fail();
   for(const row of data.rows)if(parseEvidenceRow(row,centerId).subjectType!=="CLASS")return fail();
   return true;
  }
 });
}
