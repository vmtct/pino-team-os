/** PAP-2706: same-credential Core reauthorization before each native Shift operation. */
import {M11_TOS_SHIFT_HEADER,decideM11TosShiftIngress,parseM11TosShiftScope,validM11TosShiftCall,m11TosShiftScopeMatches,type M11TosShiftEnv} from "./tos-m11-native-shift";
import {callWorkforceCoreWithCredential,type WorkforceCoreBinding} from "./workforce-core";
import type {TeamCredential} from "./team-auth";
export type M11TosShiftFacadeEnv=M11TosShiftEnv&{PINO_WORKFORCE_CORE:WorkforceCoreBinding};
const failure=(status:number)=>Response.json({error:{code:status===401?"IDENTITY_AUTHENTICATION_FAILED":status===503?"PLATFORM_UNAVAILABLE":status===403?"ACCESS_PERMISSION_DENIED":"PLATFORM_INVALID_INPUT",message:"Native Shift operation not admitted"}},{status,headers:{"cache-control":"no-store"}});
export async function guardM11TosShiftFacade(request:Request,env:M11TosShiftFacadeEnv,credential:TeamCredential,body:unknown,actualPath:string):Promise<Response|null>{
 const decision=decideM11TosShiftIngress(request,env);if(!decision)return null;
 if(decision.kind!=="tos-native-api")return failure(404);
 const scope=parseM11TosShiftScope(request.headers.get(M11_TOS_SHIFT_HEADER)),url=new URL(request.url);
 if(!scope||credential.kind!=="password"||request.headers.get("cookie")?.split(";").some(c=>c.trim().startsWith("pino_support_session=")))return failure(401);
 if(url.pathname!==actualPath||!validM11TosShiftCall(url,request.method,scope,body))return failure(400);
 try{
  const proof=await callWorkforceCoreWithCredential(env.PINO_WORKFORCE_CORE,{method:"GET",path:"/context"},credential);
  if(proof.status!==200)return failure(proof.status===401?401:proof.status===403?403:503);
  if(!m11TosShiftScopeMatches((proof.body as {data?:unknown}|null)?.data,scope))return failure(401);
  // Reuse this exact authenticated context response, avoiding a second actor read.
  if(url.pathname==="/api/workforce/context")return Response.json(proof.body,{status:200,headers:{"cache-control":"no-store","x-request-id":proof.requestId}});
  return null;
 }catch{return failure(503);}
}
