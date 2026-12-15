/** PAP-2816 / M1B: read-only QA admission. Default OFF; no real write transport. */
import {callBoAccessCoreWithCredential,type BoAccessCoreBinding} from "./bo-core";
import {teamCredential,TeamAuthError,type TeamAccessEnv} from "./team-auth";
import {BO_STAGING_HOSTNAME} from "./host-boundary";
import {PERSON_ACCOUNT_M1B_CENTER,isPersonAccountReadPath,personAccountReadRequest,projectPersonAccountRead} from "./bo-person-account-read-contract";
export interface BoPersonAccountReadEnv extends TeamAccessEnv {
 APP_ENV?:string; PAP2816_PERSON_ACCOUNT_M1B?:string; PINO_BO_CORE:BoAccessCoreBinding;
}
function json(body:unknown,status:number,requestId?:string){return Response.json(body,{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff",...(requestId?{"x-request-id":requestId}:{})}});}
function failure(status:number,code:string){return json({error:{code}},status);}
export async function handleBoPersonAccountRead(request:Request,env:BoPersonAccountReadEnv,path:string):Promise<Response>{
 const url=new URL(request.url);
 if(env.APP_ENV!=="staging"||env.PAP2816_PERSON_ACCOUNT_M1B!=="1"||url.origin!=="https://"+BO_STAGING_HOSTNAME||
   (request.headers.has("host")&&request.headers.get("host")!==BO_STAGING_HOSTNAME)||!isPersonAccountReadPath(path)||url.pathname!=="/api/bo/"+path)
  return failure(404,"PLATFORM_NOT_FOUND");
 if(request.method!=="GET")return failure(405,"PLATFORM_METHOD_NOT_ALLOWED");
 if(request.headers.has("origin")&&request.headers.get("origin")!==url.origin||
    request.headers.has("sec-fetch-site")&&!["same-origin","none"].includes(request.headers.get("sec-fetch-site")!))
  return failure(403,"ACCESS_PERMISSION_DENIED");
 let read:ReturnType<typeof personAccountReadRequest>;
 try{read=personAccountReadRequest(path,url);}catch{return failure(400,"PLATFORM_INVALID_INPUT");}
 if(read.centerId!==PERSON_ACCOUNT_M1B_CENTER)return failure(403,"ACCESS_PERMISSION_DENIED");
 try{
  const credential=await teamCredential(request,env,"BO");
  if(credential.kind==="support"||request.headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))return failure(403,"ACCESS_PERMISSION_DENIED");
  const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,read.core,credential);
  if(result.status!==200)return json({error:{code:"PERSON_ACCOUNT_READ_UNAVAILABLE"}},[401,403,404,429,503].includes(result.status)?result.status:502,result.requestId);
  try{return json(projectPersonAccountRead(result.body,read),200,result.requestId);}
  catch{return failure(502,"UNVERIFIED_PERSON_ACCOUNT_RESPONSE");}
 }catch(error){if(error instanceof TeamAuthError)return failure(error.status,"IDENTITY_AUTHENTICATION_FAILED");return failure(503,"PERSON_ACCOUNT_READ_UNAVAILABLE");}
}
