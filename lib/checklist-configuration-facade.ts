/** PAP-2489 / SCH-OPENING-EVIDENCE: authenticated feature-local facade.
 * No host or route is registered by this module. Core is the authority;
 * the browser principal header is only a continuity assertion. */
import {authorizeHoShell,type HoEnv} from "./ho-auth";
import {authorizeBoShell,BoShellGateError} from "./bo-shell-gate";
import {teamCredentialFromHeaders,TeamAuthError} from "./team-auth";
import {BO_STAGING_HOSTNAME,HO_STAGING_HOSTNAME,normalizeHostname} from "./host-boundary";
import {checklistExpectedPrincipalHeader} from "./checklist-configuration-browser";
import {checklistCapabilityRequest,decodeChecklistCapability,type ExpectedChecklistContext} from "./checklist-configuration-capability";
import {configurationRoute,configurationCommand,type ConfigurationRoute} from "./checklist-configuration-port";
import {checklistRuntimeWritable} from "./checklist-configuration-session";
import {parseCatalog,parseCatalogItem,parseAssignmentConfiguration,parseAssignment} from "./checklist-configuration-contract";
import type {BoAccessRequest,BoAccessResponse,BoAccessCoreBinding} from "./bo-core";

import {configuredChecklistRuntime,type ChecklistRuntimeEnv} from "./checklist-runtime-ingress";
export interface ChecklistFacadeEnv extends HoEnv,ChecklistRuntimeEnv {
 PINO_HO_CHECKLIST_CORE?:Pick<BoAccessCoreBinding,"executeWithStaffPassword">;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const maxBody=8192;
const headers={"cache-control":"private, no-store","x-content-type-options":"nosniff"};
const allowedErrors=[400,401,403,404,409,413,415,429,503];
class FacadeError extends Error {
 constructor(readonly status:number){super("Checklist configuration unavailable");}
}
function fail(status:number){return Response.json({error:{code:"CHECKLIST_CONFIGURATION_UNAVAILABLE"}},{status,headers});}
function requireValue(value:unknown,status=400):asserts value{if(!value)throw new FacadeError(status);}
function onlyData(value:unknown){
 requireValue(value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===1&&Object.hasOwn(value,"data"),503);
 return (value as {data:unknown}).data;
}
function resultData(result:BoAccessResponse,expected:number){
 requireValue(result.status===expected,allowedErrors.includes(result.status)?result.status:503);
 return onlyData(result.body);
}
async function readBody(req:Request,limit=maxBody){
 requireValue(/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")??""),415);
 const length=Number(req.headers.get("content-length")??0);
 requireValue(Number.isSafeInteger(length)&&length>=0&&length<=limit,413);
 requireValue(req.body);
 const reader=req.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>limit){await reader.cancel();throw new FacadeError(413);}chunks.push(next.value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 try{return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)) as unknown;}catch{throw new FacadeError(400);}
}
type Selection={surface:"HO"|"BO";route:ConfigurationRoute|null;shifts?:true;scope?:{centerId:string;runningClassId:string}};
function select(u:URL,method:string):Selection|null{
 const path=u.pathname+u.search, surface=u.hostname===HO_STAGING_HOSTNAME?"HO":u.hostname===BO_STAGING_HOSTNAME?"BO":null;
 if(!surface)return null;
 if(surface==="HO"&&path==="/api/ho/checklist/shifts"&&(method==="GET"||method==="POST"))return {surface,route:null,shifts:true};
 if(surface==="HO"&&path==="/api/ho/checklist/capabilities"&&method==="GET")return {surface,route:null};
 if(surface==="BO"&&method==="GET"&&u.pathname.endsWith("/checklist/capabilities")){
  const base=configurationRoute("BO",u.pathname.slice(0,-"/capabilities".length)+u.search,"GET");
  if(base?.scope)return {surface,route:null,scope:base.scope};
  return null;
 }
 const route=configurationRoute(surface,path,method);
 return route?{surface,route,scope:route.scope}:null;
}
export async function handleChecklistConfiguration(req:Request,env:ChecklistFacadeEnv):Promise<Response>{
 try{
  const u=new URL(req.url);
  requireValue(configuredChecklistRuntime(env)&&u.protocol==="https:"&&!u.port&&!u.username&&!u.password&&!u.hash&&
   [HO_STAGING_HOSTNAME,BO_STAGING_HOSTNAME].includes(u.hostname)&&normalizeHostname(req.headers.get("host")??"")===u.hostname,404);
  const target=select(u,req.method);
  requireValue(target,404);
  const expectedActor=req.headers.get(checklistExpectedPrincipalHeader);
  requireValue(expectedActor&&uuid.test(expectedActor),403);
  const writing=req.method!=="GET";
  if(writing)requireValue(req.headers.get("origin")===u.origin,403);
  else requireValue(!req.body&&!req.headers.has("idempotency-key"));
  const credential=await teamCredentialFromHeaders(req.headers,env,"BO");
  requireValue(credential.kind==="password",401);
  const token=credential.token;
  const checkActor=async()=>{
   const current=target.surface==="HO"?await authorizeHoShell(req.headers,env):await authorizeBoShell(req.headers,env);
   requireValue(current.userId===expectedActor,403);
  };
  await checkActor();
  const binding=target.surface==="HO"?env.PINO_HO_CHECKLIST_CORE:env.PINO_BO_CORE;
  requireValue(binding&&typeof binding.executeWithStaffPassword==="function",503);
  const send=(request:BoAccessRequest)=>binding.executeWithStaffPassword(request,token);
  const base={actorId:expectedActor,environment:"staging" as const,epoch:0};
  let expected:ExpectedChecklistContext;
  if(target.surface==="HO")expected={...base,surface:"HO"};
  else {requireValue(target.scope);expected={...base,surface:"BO",scope:target.scope};}
  const descriptor=checklistCapabilityRequest(expected);
  const capability=async()=>{
   const result=await send({method:"GET",path:descriptor.path,...(descriptor.resource?{resource:descriptor.resource}:{})});
   const data=resultData(result,200);
   let proof;
   try{proof=decodeChecklistCapability(data,expected);}catch{throw new FacadeError(403);}
   return {data,proof};
  };
  const before=await capability();
  req.signal.throwIfAborted();
  if(target.shifts){
   const path="ho/checklist/shifts";
   const key=req.headers.get("idempotency-key");
   if(writing){
    requireValue(checklistRuntimeWritable(before.proof),403);
    requireValue(key&&/^[a-f0-9]{64}$/.test(key));
   }
   const command:BoAccessRequest=writing?{method:"POST",path,body:await readBody(req,16384),idempotencyKey:key!}:{method:"GET",path};
   req.signal.throwIfAborted();
   const response=await send(command);
   const value=resultData(response,writing&&response.status===201?201:200);
   requireValue(value&&typeof value==="object",503);
   const data=value as Record<string,unknown>;
   if(writing){
    requireValue(data.checksum===key&&Number.isSafeInteger(data.version)&&Array.isArray(data.items)&&typeof data.shiftTemplateId==="string"&&uuid.test(data.shiftTemplateId),503);
    return Response.json({data:{shiftTemplateId:data.shiftTemplateId,version:data.version,items:data.items,checksum:key,replayed:data.replayed===true}},{status:response.status,headers});
   }
   requireValue(data.schema===1&&Array.isArray(data.catalog)&&Array.isArray(data.templates),503);
   return Response.json({data:{schema:1,catalog:data.catalog,templates:data.templates}},{headers});
  }
  if(!target.route){req.signal.throwIfAborted();return Response.json({data:before.data},{headers});}
  if(writing)requireValue(checklistRuntimeWritable(before.proof),403);
  const key=req.headers.get("idempotency-key")??undefined;
  const body=writing?await readBody(req):undefined;
  let command;
  try{command=configurationCommand(target.route,body,key);}catch{throw new FacadeError(400);}
  req.signal.throwIfAborted();
  const closing=target.surface==="BO"&&req.headers.get("x-pino-checklist-phase")==="CLOSING";
  const result=await send(closing?{...command,path:command.path.replace(/\/checklist$/,"/closing-checklist")}:command);
  const data=resultData(result,target.route.status);
  let verified:unknown;
  try{
   if(target.surface==="HO")verified=writing?parseCatalogItem(data):parseCatalog(data);
   else {requireValue(target.scope,503);verified=writing?parseAssignment(data,target.scope):parseAssignmentConfiguration(data,target.scope);}
  }catch{throw new FacadeError(503);}
  req.signal.throwIfAborted();
  return Response.json({data:verified},{status:target.route.status,headers});
 }catch(e){
  if(e instanceof FacadeError)return fail(e.status);
  if(e instanceof BoShellGateError||e instanceof TeamAuthError)return fail(allowedErrors.includes(e.status)?e.status:503);
  return fail(503);
 }
}
