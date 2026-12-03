import { BO_STAGING_HOSTNAME } from "./host-boundary";
import { isStaffProfileId,staffCurrentProfileCenter } from "./staff-current-profile-path";
import { matchStaffBankPath,decodeStaffBankProfile,decodeStaffBankReceipt,parseStaffBankCorrection } from "./staff-current-bank-contract";
import { callBoAccessCoreWithCredential,type BoAccessCoreBinding } from "./bo-core";
import { teamCredential,TeamAuthError,type TeamAccessEnv } from "./team-auth";
export interface StaffCurrentBankEnv extends TeamAccessEnv { APP_ENV?:string; PINO_BO_CORE:BoAccessCoreBinding }
function json(body:unknown,status:number,requestId?:string){
  return Response.json(body,{status,headers:{"cache-control":"private, no-store","x-content-type-options":"nosniff",
    ...(requestId?{"x-request-id":requestId}:{})}});
}
const fail=(status:number,code:string,id?:string)=>json({error:{code}},status,id);
async function body(request:Request):Promise<unknown>{
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")??""))throw new RangeError();
  const reader=request.body?.getReader();if(!reader)throw new RangeError();
  let size=0,raw="";const decoder=new TextDecoder("utf-8",{fatal:true});
  try{
    while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;
      if(size>8192){await reader.cancel();throw new RangeError();}raw+=decoder.decode(chunk.value,{stream:true});}
    raw+=decoder.decode();return JSON.parse(raw) as unknown;
  }catch{throw new RangeError();}finally{reader.releaseLock();}
}
/** Only exact BO Staging, ordinary Staff authority rechecked by Core. No generic proxy. */
export async function handleStaffCurrentBank(request:Request,env:StaffCurrentBankEnv):Promise<Response>{
  try{
    const url=new URL(request.url),prefix="/api/bo/";
    if(env.APP_ENV!=="staging"||url.origin!=="https://"+BO_STAGING_HOSTNAME||!url.pathname.startsWith(prefix)||url.username||url.password||url.hash)return fail(404,"PLATFORM_NOT_FOUND");
    const path=url.pathname.slice(prefix.length),match=matchStaffBankPath(path);
    if(!match)return fail(404,"PLATFORM_NOT_FOUND");
    const write=match.operation==="correct";
    if(request.method!==(write?"POST":"GET"))return fail(405,"PLATFORM_METHOD_NOT_ALLOWED");
    if((write?request.headers.get("origin")!==url.origin:request.headers.has("origin")&&request.headers.get("origin")!==url.origin)||
      (request.headers.has("sec-fetch-site")&&request.headers.get("sec-fetch-site")!=="same-origin")||
      request.headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))return fail(403,"ACCESS_PERMISSION_DENIED");
    if(request.headers.has("idempotency-key")||(!write&&request.body!==null))return fail(400,"PLATFORM_INVALID_INPUT");
    const selectedCenterId=staffCurrentProfileCenter(url.searchParams),actorId=request.headers.get("x-pino-expected-actor");
    if(!isStaffProfileId(actorId))return fail(400,"PLATFORM_INVALID_INPUT");
    const input=write?parseStaffBankCorrection(await body(request)):null;
    const credential=await teamCredential(request,env,"BO");
    if(credential.kind!=="password")return fail(403,"ACCESS_PERMISSION_DENIED");
    const context=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"GET",path:"context"},credential);
    if(context.status===401||context.status===403)return fail(context.status,"ACCESS_PERMISSION_DENIED",context.requestId);
    if(context.status!==200)return fail(503,"PLATFORM_UNAVAILABLE",context.requestId);
    const actor=(context.body as {data?:{userId?:unknown;surface?:unknown;entitled?:unknown}}|null)?.data;
    if(!actor||actor.userId!==actorId||actor.surface!=="BO"||actor.entitled!==true)return fail(403,"ACCESS_PERMISSION_DENIED",context.requestId);
    const selection={staffMemberId:match.staffMemberId,selectedCenterId};
    const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:write?"POST":"GET",path,resource:{centerId:selectedCenterId},...(input?{body:input}:{})},credential);
    if(result.status!==200)return fail(result.status>=400&&result.status<=599?result.status:502,"STAFF_BANK_OPERATION_FAILED",result.requestId);
    try{
      const raw=(result.body as {data?:unknown}|null)?.data;
      return json({data:input?decodeStaffBankReceipt(raw,selection,input):decodeStaffBankProfile(raw,selection)},200,result.requestId);
    }catch{return fail(502,"STAFF_BANK_OPERATION_UNVERIFIED",result.requestId);}
  }catch(error){
    if(error instanceof RangeError)return fail(400,"PLATFORM_INVALID_INPUT");
    if(error instanceof TeamAuthError)return fail(error.status,"ACCESS_PERMISSION_DENIED");
    return fail(503,"PLATFORM_UNAVAILABLE");
  }
}
