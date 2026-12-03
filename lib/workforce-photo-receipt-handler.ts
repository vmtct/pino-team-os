import { teamCredential, TeamAuthError, type TeamAccessEnv } from "./team-auth";
import { callWorkforceCoreWithCredential, workforceTransportContextFromRequest, type WorkforceCoreBinding } from "./workforce-core";

export type WorkforcePhotoReceiptEnv=TeamAccessEnv&{PINO_WORKFORCE_CORE:WorkforceCoreBinding};
type Action="status"|"missing";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const key=/^[A-Za-z0-9_-]{16,128}$/;
const reasons=new Set(["CAMERA_DENIED","CAMERA_UNAVAILABLE","CAPTURE_CANCELLED","UPLOAD_FAILED"]);
const headers={"cache-control":"private, no-store","x-content-type-options":"nosniff"};
const bad=()=>Response.json({error:{code:"PHOTO_INVALID_INPUT",message:"Invalid camera evidence request."}},{status:400,headers});
/** All permitted receipt fields are short ASCII strings. Reject alternate encodings, duplicate keys,
 * nested objects and arbitrary payloads instead of letting JSON.parse silently select the last phase. */
async function readMissing(request:Request):Promise<Record<string,string>>{
 if(request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()!=="application/json")throw Error("Invalid body");
 const length=request.headers.get("content-length");
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>2048))throw Error("Invalid body length");
 const reader=request.body?.getReader();if(!reader)throw Error("Missing body");
 const decoder=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true});let raw="",count=0;
 try{for(;;){const r=await reader.read();if(r.done)break;count+=r.value.byteLength;if(count>2048)throw Error("Oversized body");raw+=decoder.decode(r.value,{stream:true});}raw+=decoder.decode();}
 catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
 const ws="[ \\t\\r\\n]*",pair='"[A-Za-z]+"'+ws+':'+ws+'"[A-Za-z0-9_-]+"';
 if(!new RegExp("^"+ws+"\\{"+ws+pair+"(?:"+ws+","+ws+pair+")*"+ws+"\\}"+ws+"$").test(raw))throw Error("Invalid body");
 const body:Record<string,string>=Object.create(null) as Record<string,string>;
 for(const match of raw.matchAll(/"([A-Za-z]+)"[ \t\r\n]*:[ \t\r\n]*"([A-Za-z0-9_-]+)"/g)){
  const name=match[1]!,value=match[2]!;
  if(Object.hasOwn(body,name))throw Error("Duplicate field");
  body[name]=value;
 }
 return body;
}
export async function handleWorkforcePhotoReceipt(request:Request,env:WorkforcePhotoReceiptEnv,action:Action):Promise<Response>{
 const method=action==="status"?"GET":"POST";
 if(request.method!==method)return Response.json({error:{code:"METHOD_NOT_ALLOWED"}},{status:405,headers});
 let body:Record<string,string>;
 try{
  const query=new URL(request.url).searchParams;
  if(action==="status"){
   if(request.body!==null||query.getAll("sessionId").length!==1||query.getAll("phase").length>1||[...query.keys()].some(k=>k!=="sessionId"&&k!=="phase"))return bad();
   body={sessionId:query.get("sessionId")!};
   if(query.has("phase"))body.phase=query.get("phase")!;
  }else{
   if([...query.keys()].length!==0)return bad();
   body=await readMissing(request);
   if(Object.keys(body).some(k=>!["sessionId","phase","clientEventKey","reason"].includes(k))||!key.test(body.clientEventKey??"")||!reasons.has(body.reason??""))return bad();
  }
  if(!uuid.test(body.sessionId??"")||(Object.hasOwn(body,"phase")&&body.phase!=="CHECK_IN"&&body.phase!=="CHECK_OUT"))return bad();
 }catch{return bad();}
 try{
  const credential=await teamCredential(request,env,"TOS");
  const result=await callWorkforceCoreWithCredential(env.PINO_WORKFORCE_CORE,{method,path:"/timekeeping/photo/"+action,body:{...body}},credential,workforceTransportContextFromRequest(request));
  return Response.json(result.body,{status:result.status,headers:{...headers,"x-request-id":result.requestId}});
 }catch(error){
  if(error instanceof TeamAuthError)return Response.json({error:{code:"IDENTITY_AUTHENTICATION_FAILED",message:error.message}},{status:error.status,headers});
  return Response.json({error:{code:"PHOTO_RECEIPT_UNAVAILABLE",message:"Chưa xác minh được bằng chứng ảnh."}},{status:503,headers});
 }
}
