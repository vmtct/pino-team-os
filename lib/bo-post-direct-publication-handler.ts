/** PAP-2472 / PNR-APP-HUB. Staging direct publication BFF. */
import {callBoAccessCoreWithCredential,type BoAccessRequest} from "./bo-core";
import {teamCredential,TeamAuthError} from "./team-auth";
import type {BoPostDraftEnv} from "./bo-post-draft-handler";
import {verifyPostActor} from "./bo-post-actor-continuity";
import {BO_STAGING_HOSTNAME} from "./host-boundary";

const uuid="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const id=new RegExp("^"+uuid+"$"),route=new RegExp("^learning/piner-posts/("+uuid+")/(publish|hide|republish|recall-state|editorial-state)$");
class Invalid extends Error{}
const obj=(x:unknown):Record<string,unknown>=>{if(!x||typeof x!=="object"||Array.isArray(x))throw new Invalid();return x as Record<string,unknown>;};
const validVersion=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=1;
function json(body:unknown,status:number,requestId?:string){return Response.json(body,{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff",...(requestId?{"x-request-id":requestId}:{})}});}
const fail=(status:number,code:string)=>json({error:{code}},status);
async function payload(request:Request,op:string){
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")??""))throw new Invalid();
 const reader=request.body?.getReader();if(!reader)throw new Invalid();
 const decoder=new TextDecoder("utf-8",{fatal:true});let raw="",size=0;
 try{
  while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>8192){await reader.cancel();throw new Invalid();}raw+=decoder.decode(r.value,{stream:true});}
  const data=obj(JSON.parse(raw+decoder.decode())),{expectedVersion,attachmentIds}=data;
  if(op==="hide"){
   if(Object.keys(data).sort().join()!=="expectedVersion,reason"||!validVersion(expectedVersion)||typeof data.reason!=="string"||!data.reason.trim()||data.reason.trim().length>500)throw new Invalid();
   return {expectedVersion,reason:data.reason.trim()};
  }
  if(op==="republish"&&(typeof data.caption!=="string"||!data.caption.trim()||data.caption.length>2000))throw new Invalid();
  if(Object.keys(data).length!==(op==="republish"?3:2)||!Object.hasOwn(data,"expectedVersion")||!Object.hasOwn(data,"attachmentIds")||
     !validVersion(expectedVersion)||expectedVersion>Number.MAX_SAFE_INTEGER-2||!Array.isArray(attachmentIds)||
     attachmentIds.length<1||attachmentIds.length>5||!attachmentIds.every((v:unknown)=>typeof v==="string"&&id.test(v))||
     new Set(attachmentIds).size!==attachmentIds.length)throw new Invalid();
  return {expectedVersion,...(op==="republish"?{caption:data.caption as string}:{}),attachmentIds:[...attachmentIds] as string[]};
 }catch{throw new Invalid();}finally{reader.releaseLock();}
}
export async function handleBoDirectPublicationRequest(request:Request,env:BoPostDraftEnv,path:string){
 try{
  const url=new URL(request.url),match=route.exec(path);
  if(env.APP_ENV!=="staging"||url.origin!=="https://"+BO_STAGING_HOSTNAME||url.pathname!=="/api/bo/"+path||!match||url.hash)return fail(404,"PLATFORM_NOT_FOUND");
  const postId=match[1]!,op=match[2]!,write=op!=="editorial-state"&&op!=="recall-state";
  if(request.method!==(write?"POST":"GET"))return fail(405,"PLATFORM_METHOD_NOT_ALLOWED");
  if((write||request.headers.has("origin"))&&request.headers.get("origin")!==url.origin||request.headers.has("sec-fetch-site")&&request.headers.get("sec-fetch-site")!=="same-origin")return fail(403,"ACCESS_PERMISSION_DENIED");
  const centerId=url.searchParams.get("centerId");
  if(!centerId||!id.test(centerId)||url.search!=="?centerId="+centerId)throw new Invalid();
  const credential=await teamCredential(request,env,"BO");
  if(credential.kind==="support"||request.headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))return fail(403,"ACCESS_PERMISSION_DENIED");
  const core:BoAccessRequest={method:request.method,path:path+url.search,resource:{centerId}};
  let expectedVersion:number|undefined;
  if(write){
   const key=request.headers.get("idempotency-key");if(!key||!/^[A-Za-z0-9_-]{16,128}$/.test(key))throw new Invalid();
   const body=await payload(request,op);core.body=body;core.idempotencyKey=key;expectedVersion=body.expectedVersion;
  }else if(request.body!==null||request.headers.has("idempotency-key"))throw new Invalid();
  const admission=await verifyPostActor(request,env.PINO_BO_CORE,credential,centerId,write||op==="recall-state"?"piner.post.publish":"piner.post.view");
  if(admission!==200)return fail(admission,admission===400?"PLATFORM_INVALID_INPUT":"ACCESS_PERMISSION_DENIED");
  const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,core,credential);
  if(result.status!==200)return fail(result.status,"POST_DIRECT_PUBLICATION_UNAVAILABLE");
  // Never pass through arbitrary storage metadata or assert current member visibility from a receipt.
  try{
   const data=obj(obj(result.body).data);
   if(write){
    if(op!=="publish"){
     if(expectedVersion===undefined||data.action!==op.toUpperCase()||data.postId!==postId||data.centerId!==centerId||!validVersion(data.submittedVersion)||data.submittedVersion>=expectedVersion||data.committedVersion!==expectedVersion+1||typeof data.replayed!=="boolean")throw new Invalid();
     return json({data:{action:data.action,postId,centerId,submittedVersion:data.submittedVersion,committedVersion:data.committedVersion,replayed:data.replayed}},200,result.requestId);
    }
    if(expectedVersion===undefined||data.action!=="DIRECT_PUBLISH"||data.postId!==postId||data.centerId!==centerId||
       data.submittedVersion!==expectedVersion+1||data.committedVersion!==expectedVersion+2||typeof data.replayed!=="boolean")throw new Invalid();
    return json({data:{action:data.action,postId,centerId,submittedVersion:data.submittedVersion,committedVersion:data.committedVersion,replayed:data.replayed}},200,result.requestId);
   }
   if(op==="recall-state"){
    const {version,submittedVersion,hidden,caption,attachmentIds}=data;
    if(data.postId!==postId||data.centerId!==centerId||!validVersion(version)||!validVersion(submittedVersion)||version<=submittedVersion||
      typeof hidden!=="boolean"||typeof caption!=="string"||!caption.trim()||caption.length>2000||!Array.isArray(attachmentIds)||!attachmentIds.length||attachmentIds.length>5||
      !attachmentIds.every(x=>typeof x==="string"&&id.test(x))||new Set(attachmentIds).size!==attachmentIds.length)throw new Invalid();
    return json({data:{version,submittedVersion,hidden,caption,attachmentIds}},200,result.requestId);
   }
   const {status,editorialVersion,submittedVersion,returnReason}=data;
   if(!validVersion(editorialVersion))throw new Invalid();
   if(status==="DRAFT"){
    if(submittedVersion!==null||!(returnReason===null||typeof returnReason==="string"&&returnReason.trim()&&returnReason.length<=2000))throw new Invalid();
   }else{
    if(!validVersion(submittedVersion)||submittedVersion<2||returnReason!==null||
       !(status==="PENDING_APPROVAL"&&editorialVersion===submittedVersion||
         (status==="PUBLISHED"||status==="HIDDEN")&&editorialVersion>submittedVersion))throw new Invalid();
   }
   return json({data:{status,editorialVersion,submittedVersion,returnReason}},200,result.requestId);
  }catch{return fail(502,"POST_DIRECT_PUBLICATION_INVALID_RESPONSE");}
 }catch(e){if(e instanceof TeamAuthError)return fail(e.status,"IDENTITY_AUTHENTICATION_FAILED");if(e instanceof Invalid)return fail(400,"PLATFORM_INVALID_INPUT");return fail(500,"PLATFORM_INTERNAL_ERROR");}
}
