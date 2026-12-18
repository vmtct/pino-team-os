/** PAP-2524 source-only BO mapping bridge; deliberately unmounted. */
import {callBoAccessCoreWithCredential,type BoAccessCoreBinding,type BoAccessRequest} from "./bo-core";
import type {TeamCredential} from "./team-auth";
const host="bo.staging.pinohouse.art"; // exact existing BO_STAGING_HOSTNAME
const uuid="[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const id=new RegExp("^"+uuid+"$");
const route=new RegExp("^/api/bo/learning/missions/"+uuid+"/lesson-source$");
const fail=(status:number,code:string)=>Response.json({error:{code}},{status,headers:{"cache-control":"no-store"}});
export async function boMissionLessonMappingCandidate(req:Request,env:{APP_ENV?:string;PINO_BO_CORE:BoAccessCoreBinding},credential:TeamCredential):Promise<Response>{
 const url=new URL(req.url);
 if(env.APP_ENV!=="staging"||url.protocol!=="https:"||url.host!==host||(req.headers.get("host")??host)!==host||!route.test(url.pathname))return fail(404,"PLATFORM_NOT_FOUND");
 if(credential.kind==="support")return fail(403,"BO_SUPPORT_SESSION_DENIED");
 const path=url.pathname.slice("/api/bo/".length);
 let command:BoAccessRequest;
 if(req.method==="GET"){
  const centerId=url.searchParams.get("centerId")??"";
  if(url.searchParams.size!==1||!id.test(centerId))return fail(400,"PLATFORM_INVALID_INPUT");
  command={method:"GET",path:path+"?"+url.searchParams.toString(),resource:{centerId}};
 }else if(req.method==="PATCH"){
  if(url.search||req.headers.get("origin")!=="https://"+host)return fail(403,"BO_MISSION_ORIGIN_DENIED");
  if(req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()!=="application/json")return fail(400,"PLATFORM_INVALID_INPUT");
  const key=req.headers.get("idempotency-key")??"";
  if(!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{7,159}$/.test(key))return fail(400,"PLATFORM_INVALID_INPUT");
  let b:Record<string,unknown>;
  try{
   const reader=req.body?.getReader();if(!reader)return fail(400,"PLATFORM_INVALID_INPUT");
   let size=0;const decoder=new TextDecoder("utf-8",{fatal:true});let raw="";
   for(;;){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>4096){await reader.cancel();return fail(413,"PLATFORM_INVALID_INPUT");}raw+=decoder.decode(chunk.value,{stream:true});}
   raw+=decoder.decode();b=JSON.parse(raw);
  }catch{return fail(400,"PLATFORM_INVALID_INPUT");}
  if(!b||Array.isArray(b)||typeof b!=="object"||Object.keys(b).length!==3||!["centerId","reference","expectedVersion"].every(k=>Object.hasOwn(b,k))||typeof b.centerId!=="string"||!id.test(b.centerId)||b.reference!==null&&(typeof b.reference!=="string"||b.reference.length>2048)||typeof b.expectedVersion!=="number"||!Number.isSafeInteger(b.expectedVersion)||b.expectedVersion<0)return fail(400,"PLATFORM_INVALID_INPUT");
  command={method:"PATCH",path,resource:{centerId:b.centerId},body:b,idempotencyKey:key};
 }else return fail(405,"PLATFORM_METHOD_NOT_ALLOWED");
 try{const res=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,command,credential);return Response.json(res.body,{status:res.status,headers:{"cache-control":"no-store","x-request-id":res.requestId}});}
 catch{return fail(503,"BO_MISSION_LESSON_MAPPING_UNAVAILABLE");}
}
