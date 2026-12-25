/** PAP-2524 — Native Team BFF candidate; not mounted in app/api/tos-learning. */
import {callTosLearningCoreWithCredential,type TosLearningCoreBinding} from "./tos-learning-core";
import type {TeamCredential} from "./team-auth";
import type {TosMissionAssignmentScope,TosMissionAssignmentRecord} from "./tos-mission-assignment-api";
const UUID7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const NOTION_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pathPattern=/^learning\/mission-assignments\/([0-9a-f-]{36})\/lesson-plan(?:\/media\/([0-9a-f-]{36}))?$/;
const queryKeys=["centerId","studentId","runningClassId","localDate","teachingContextKey","missionId"] as const;
const mediaTypes=new Set(["image/png","image/jpeg","image/gif","image/webp","application/pdf"]);
const noStore={"cache-control":"private, no-store","x-content-type-options":"nosniff"};
const error=(status:number,code:string)=>Response.json({error:{code}},{status,headers:noStore});
const MAX_MEDIA=2*1024*1024;
export function isTosLessonCandidatePath(path:string){return pathPattern.test(path);}
export async function handleTosLessonCandidate(request:Request,normalizedPath:string,binding:TosLearningCoreBinding,credential:TeamCredential):Promise<Response|null>{
 const match=pathPattern.exec(normalizedPath);if(!match)return null;
 if(request.method!=="GET")return error(405,"LESSON_METHOD_NOT_ALLOWED");
 if(credential.kind==="support")return error(403,"LESSON_FORBIDDEN");
 if(!UUID7.test(match[1]!)||match[2]&&!NOTION_ID.test(match[2]))return error(400,"LESSON_REQUEST_INVALID");
 const url=new URL(request.url),query=url.searchParams;
 if([...query.keys()].some(k=>!queryKeys.includes(k as typeof queryKeys[number]))||queryKeys.some(k=>query.getAll(k).length!==1||!query.get(k)))return error(400,"LESSON_REQUEST_INVALID");
 const value=(k:typeof queryKeys[number])=>query.get(k)!;
 if(!["centerId","studentId","runningClassId","missionId"].every(k=>UUID7.test(query.get(k)!))||
 !/^\d{4}-\d{2}-\d{2}$/.test(value("localDate"))||value("teachingContextKey")!==value("runningClassId")+":"+value("localDate"))return error(400,"LESSON_REQUEST_INVALID");
 let result;try{
  result=await callTosLearningCoreWithCredential(binding,{method:"GET",path:"/"+normalizedPath+"?"+query.toString()},credential);
 }catch{return error(503,"LESSON_UNAVAILABLE");}
 if(result.status!==200)return error([400,401,403,404,413,429,503].includes(result.status)?result.status:503,"LESSON_UNAVAILABLE");
 if(!result.body||typeof result.body!=="object"||Array.isArray(result.body))return error(503,"LESSON_INVALID_RESPONSE");
 const body=result.body as Record<string,unknown>;
 if(!match[2]){
  if(!body.data||typeof body.data!=="object"||Array.isArray(body.data))return error(503,"LESSON_INVALID_RESPONSE");
  const doc=body.data as Record<string,unknown>;
  if(typeof doc.title!=="string"||!Array.isArray(doc.blocks))return error(503,"LESSON_INVALID_RESPONSE");
  return Response.json({data:doc},{headers:{...noStore,"x-request-id":result.requestId}});
 }
 if(body.kind!=="PAP2524_PRIVATE_MEDIA_V1"||typeof body.contentType!=="string"||!mediaTypes.has(body.contentType)||
 typeof body.base64!=="string"||body.base64.length>Math.ceil(MAX_MEDIA/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.base64))return error(503,"LESSON_INVALID_RESPONSE");
 let bytes;try{const raw=atob(body.base64);bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));}catch{return error(503,"LESSON_INVALID_RESPONSE");}
 if(!bytes.length||bytes.length>MAX_MEDIA)return error(413,"LESSON_MEDIA_TOO_LARGE");
 return new Response(bytes.buffer,{headers:{...noStore,"content-type":body.contentType,"content-disposition":body.contentType==="application/pdf"?"attachment":"inline","content-security-policy":"default-src 'none'; sandbox","x-request-id":result.requestId}});
}

/** Context remains bound to the actual selected canonical Assignment; no raw Notion URLs. */
export function missionLessonEndpoint(scope:TosMissionAssignmentScope,assignment:Pick<TosMissionAssignmentRecord,"id"|"missionId"|"centerId"|"studentId"|"contextKey"|"status">,blockId?:string){
 if(![scope.centerId,scope.studentId,scope.runningClassId,assignment.id,assignment.missionId].every(x=>UUID7.test(x))||
 assignment.centerId!==scope.centerId||assignment.studentId!==scope.studentId||assignment.contextKey!==scope.teachingContextKey||
 assignment.status!=="ASSIGNED"||scope.teachingContextKey!==scope.runningClassId+":"+scope.localDate||!/^\d{4}-\d{2}-\d{2}$/.test(scope.localDate)||
 blockId!==undefined&&!NOTION_ID.test(blockId))return undefined;
 return "/api/tos-learning/learning/mission-assignments/"+assignment.id+"/lesson-plan"+(blockId?"/media/"+blockId:"")+"?"+new URLSearchParams({...scope,missionId:assignment.missionId});
}
export function contextualLessonMediaEndpoint(scope:TosMissionAssignmentScope,assignment:Pick<TosMissionAssignmentRecord,"id"|"missionId"|"centerId"|"studentId"|"contextKey"|"status">,path:string){
 const match=/^\/api\/tos\/lesson-plans\/([0-9a-f-]{36})\/media\/([0-9a-f-]{36})$/.exec(path);
 if(!match||match[1]!==assignment.missionId)return undefined;
 return missionLessonEndpoint(scope,assignment,match[2]);
}
