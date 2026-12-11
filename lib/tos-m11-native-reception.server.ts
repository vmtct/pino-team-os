import {M11_RECEPTION_HEADER,decideM11ReceptionIngress,validM11ReceptionCall,nativeTosPassWriteEnabled,type M11ReceptionEnv} from "./tos-m11-native-reception";
import {parseM11TosShiftScope,m11TosShiftScopeMatches} from "./tos-m11-native-shift";
import {callWorkforceCoreWithCredential,type WorkforceCoreBinding} from "./workforce-core";
import type {TeamCredential} from "./team-auth";
export type M11ReceptionFacadeEnv=M11ReceptionEnv&{PINO_WORKFORCE_CORE:WorkforceCoreBinding};
const failure=(status:number)=>Response.json({error:{code:status===401?"IDENTITY_AUTHENTICATION_FAILED":status===403?"ACCESS_PERMISSION_DENIED":status===503?"PLATFORM_UNAVAILABLE":"PLATFORM_INVALID_INPUT",message:"Native Reception operation not admitted"}},{status,headers:{"cache-control":"private, no-store"}});
export async function guardM11ReceptionFacade(request:Request,env:M11ReceptionFacadeEnv,credential:TeamCredential,body:unknown,actualPath:string):Promise<Response|null>{
 const decision=decideM11ReceptionIngress(request,env);if(!decision)return null;
 if(decision.kind!=="tos-native-api")return failure(404);
 const scope=parseM11TosShiftScope(request.headers.get(M11_RECEPTION_HEADER)),u=new URL(request.url);
 if(!scope||credential.kind!=="password"||request.headers.get("cookie")?.split(";").some(c=>c.trim().startsWith("pino_support_session=")))return failure(401);
 if(u.pathname!==actualPath||!validM11ReceptionCall(u,request.method,scope,body,request.headers,nativeTosPassWriteEnabled(env,u.hostname)))return failure(400);
 try{
  const proof=await callWorkforceCoreWithCredential(env.PINO_WORKFORCE_CORE,{method:"GET",path:"/context"},credential);
  if(proof.status!==200)return failure(proof.status===401?401:proof.status===403?403:503);
  if(!m11TosShiftScopeMatches((proof.body as {data?:unknown}|null)?.data,scope))return failure(401);
  return null; // Existing source-owned TOS Core still authorizes the exact resource and action.
 }catch{return failure(503);}
}
