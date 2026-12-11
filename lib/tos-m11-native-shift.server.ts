/** PAP-2706: same-credential Core reauthorization before each native Shift operation. */
import {M11_TOS_SHIFT_HEADER,decideM11TosShiftIngress,parseM11TosShiftScope,validM11TosShiftCall,m11TosShiftScopeMatches,nativeTosContextReadsEnabled,nativeTosStationReadsEnabled,nativeTosClassroomReadsEnabled,type M11TosShiftEnv,type M11TosShiftScope} from "./tos-m11-native-shift";
import {callWorkforceCoreWithCredential,type WorkforceCoreBinding} from "./workforce-core";
import type {TeamCredential} from "./team-auth";
export type M11TosShiftFacadeEnv=M11TosShiftEnv&{PINO_WORKFORCE_CORE:WorkforceCoreBinding};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
/** Verify exact own-staff scope before returning data from either existing Core read. */
export function validNativeTosContextRead(path:string,raw:unknown,scope:M11TosShiftScope,workDate:string|null){
 if(!record(raw))return false;
 const own=(v:unknown)=>record(v)&&v.staffMemberId===scope.staffId;
 if(path==="/api/workforce/training/self")return Array.isArray(raw.qualifications)&&raw.qualifications.every(own)&&Array.isArray(raw.assignments)&&raw.assignments.every(a=>record(a)&&own(a.assignment)&&(a.qualification===null||own(a.qualification)));
 const ownDay=(v:unknown)=>record(v)&&own(v)&&v.centerId===scope.centerId&&v.workDate===workDate;
 return path==="/api/workforce/duty/board"&&ownDay(raw)&&Array.isArray(raw.duties)&&record(raw.gate)&&Array.isArray(raw.gate.obligations)&&Array.isArray(raw.gate.blockers)&&Array.isArray(raw.gate.unavailableSources)&&typeof raw.gate.allowed==="boolean"&&["ADVISORY","ENFORCED"].includes(String(raw.gate.mode))&&(raw.briefing===null||ownDay(raw.briefing))&&(raw.acknowledgement===null||ownDay(raw.acknowledgement))&&(raw.checkoutException===null||record(raw.checkoutException)&&own(raw.checkoutException)&&raw.checkoutException.centerId===scope.centerId);
}
const failure=(status:number)=>Response.json({error:{code:status===401?"IDENTITY_AUTHENTICATION_FAILED":status===503?"PLATFORM_UNAVAILABLE":status===403?"ACCESS_PERMISSION_DENIED":"PLATFORM_INVALID_INPUT",message:"Native Shift operation not admitted"}},{status,headers:{"cache-control":"no-store"}});
export async function guardM11TosShiftFacade(request:Request,env:M11TosShiftFacadeEnv,credential:TeamCredential,body:unknown,actualPath:string):Promise<Response|null>{
 const decision=decideM11TosShiftIngress(request,env);if(!decision)return null;
 if(decision.kind!=="tos-native-api")return failure(404);
 const scope=parseM11TosShiftScope(request.headers.get(M11_TOS_SHIFT_HEADER)),url=new URL(request.url);
 if(!scope||credential.kind!=="password"||request.headers.get("cookie")?.split(";").some(c=>c.trim().startsWith("pino_support_session=")))return failure(401);
 if(url.pathname!==actualPath||!validM11TosShiftCall(url,request.method,scope,body,nativeTosContextReadsEnabled(env,url.hostname),nativeTosStationReadsEnabled(env,url.hostname),nativeTosClassroomReadsEnabled(env,url.hostname))||request.method==="GET"&&request.headers.has("idempotency-key"))return failure(400);
 try{
  const proof=await callWorkforceCoreWithCredential(env.PINO_WORKFORCE_CORE,{method:"GET",path:"/context"},credential);
  if(proof.status!==200)return failure(proof.status===401?401:proof.status===403?403:503);
  if(!m11TosShiftScopeMatches((proof.body as {data?:unknown}|null)?.data,scope))return failure(401);
  // Reuse this exact authenticated context response, avoiding a second actor read.
  if(url.pathname==="/api/workforce/context")return Response.json(proof.body,{status:200,headers:{"cache-control":"no-store","x-request-id":proof.requestId}});
  if(["/api/workforce/duty/board","/api/workforce/training/self"].includes(url.pathname)){
   const result=await callWorkforceCoreWithCredential(env.PINO_WORKFORCE_CORE,{method:"GET",path:url.pathname.slice("/api/workforce".length),body},credential);
   if(result.status!==200)return failure(result.status===401?401:result.status===403?403:503);
   if(!validNativeTosContextRead(url.pathname,(result.body as {data?:unknown}|null)?.data,scope,url.searchParams.get("workDate")))return failure(503);
   return Response.json(result.body,{status:200,headers:{"cache-control":"private, no-store","x-request-id":result.requestId}});
  }
  return null;
 }catch{return failure(503);}
}
