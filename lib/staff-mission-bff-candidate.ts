import {staffMissionRequests,parseStaffMissionRegistration,parseStaffMissionAssignment,parseStaffMissionCatalog,parseStaffMissionEvent,parseStaffMissionPage} from "./staff-mission-core-contract";
import {teamCredential,TeamAuthError,type TeamAccessEnv} from "./team-auth";
import {callBoAccessCoreWithCredential,type BoAccessCoreBinding,type BoAccessRequest} from "./bo-core";
import {callTosLearningCoreWithCredential,type TosLearningCoreBinding} from "./tos-learning-core";
import {BO_STAGING_HOSTNAME,TOS_STAGING_HOSTNAME} from "./host-boundary";
type Surface="BO"|"TOS";
interface Env extends TeamAccessEnv {APP_ENV?:string;PINO_BO_CORE:BoAccessCoreBinding;PINO_TOS_LEARNING_CORE:TosLearningCoreBinding}
const base="learning/staff-mission-assignments",catalog="learning/staff-mission-catalog";
const fail=(status:number,code:string)=>Response.json({error:{code}},{status,headers:{"cache-control":"no-store"}});
const invalid=():never=>{throw new Error("INVALID_STAFF_MISSION_REQUEST");};
function record(v:unknown){if(!v||typeof v!=="object"||Array.isArray(v))return invalid();return v as Record<string,unknown>;}
function str(v:unknown){return typeof v==="string"?v:invalid();}
function num(v:unknown){return typeof v==="number"?v:invalid();}
function keys(v:Record<string,unknown>,allowed:string[]){if(Object.keys(v).some(k=>!allowed.includes(k)))return invalid();}
async function boundedJson(request:Request){
 const reader=request.body?.getReader();if(!reader)return invalid();
 const decoder=new TextDecoder("utf-8",{fatal:true});let n=0,raw="";
 try{while(true){const {value,done}=await reader.read();if(done)break;n+=value.byteLength;if(n>4096){await reader.cancel();return invalid();}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();return record(JSON.parse(raw));}finally{reader.releaseLock();}
}
function responseData(value:unknown){const r=record(value);keys(r,["data"]);if(!("data" in r))return invalid();return r.data;}
/** Candidate only. Mounting and shared host admission require separate exact-source release. */
export async function handleStaffMissionCandidate(request:Request,env:Env,surface:Surface,path:string,credentialReader:typeof teamCredential=teamCredential){
 const host=surface==="BO"?BO_STAGING_HOSTNAME:TOS_STAGING_HOSTNAME;
 const origin="https://"+host,url=new URL(request.url),prefix=surface==="BO"?"/api/bo/":"/api/tos-learning/";
 if(env.APP_ENV!=="staging"||url.origin!==origin||url.pathname!==prefix+path||(request.headers.has("host")&&request.headers.get("host")!==host))return fail(404,"PLATFORM_NOT_FOUND");
 const match=/^learning\/staff-mission-assignments(?:\/([0-9a-f-]{36})(?:\/(cancel|complete|reopen))?)?$/.exec(path);
 if(!match&&!(path===catalog&&surface==="TOS"))return fail(404,"PLATFORM_NOT_FOUND");
 const assignmentId=match?.[1],action=match?.[2];
 if(action==="cancel"&&surface!=="TOS"||(action==="complete"||action==="reopen")&&surface!=="BO")return fail(404,"PLATFORM_NOT_FOUND");
 const write=!!action||surface==="TOS"&&path===base&&request.method==="POST";
 if(request.method!==(write?"POST":"GET"))return fail(405,"PLATFORM_METHOD_NOT_ALLOWED");
 let command:BoAccessRequest,parse:(v:unknown)=>unknown;
 try{
  if(write){
   if(request.headers.get("origin")!==origin||request.headers.get("sec-fetch-site")==="cross-site")return fail(403,"STAFF_MISSION_ORIGIN_DENIED");
   if(url.search||!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")??""))return fail(400,"PLATFORM_INVALID_INPUT");
   const b=await boundedJson(request),centerId=str(b.centerId),key=str(request.headers.get("idempotency-key"));
   if(!action){keys(b,["centerId","missionId"]);const missionId=str(b.missionId);command=staffMissionRequests.tosRegister(centerId,missionId,key);parse=v=>parseStaffMissionRegistration(v,{centerId,missionId});}
   else{
    keys(b,["centerId","expectedVersion",...(action==="reopen"?["reason"]:[])]);
    const version=num(b.expectedVersion),aid=str(assignmentId),reason=action==="reopen"?str(b.reason):undefined;
    command=action==="cancel"?staffMissionRequests.tosCancel(centerId,aid,version,key):action==="complete"?staffMissionRequests.boComplete(centerId,aid,version,key):staffMissionRequests.boReopen(centerId,aid,version,str(reason),key);
    const op=action==="cancel"?"CANCEL":action==="complete"?"COMPLETE":"REOPEN";
    parse=v=>parseStaffMissionEvent(v,{assignmentId:aid,action:op,expectedVersion:version,...(reason===undefined?{}:{reason})});
   }
  }else{
   if(request.headers.has("idempotency-key"))return invalid();
   const params=url.searchParams,allowed=assignmentId?["centerId"]:["centerId","afterId","limit"];
   for(const k of params.keys())if(!allowed.includes(k)||params.getAll(k).length!==1)return invalid();
   const centerId=str(params.get("centerId")),raw=params.get("limit");
   if(raw!==null&&!/^[1-9]\d{0,2}$/.test(raw))return invalid();
   const after=params.get("afterId"),p={...(raw===null?{}:{limit:Number(raw)}),...(after===null?{}:{afterId:after})};
   if(assignmentId&&surface==="TOS")return fail(404,"PLATFORM_NOT_FOUND");
   command=path===catalog?staffMissionRequests.tosCatalog(centerId,p):surface==="TOS"?staffMissionRequests.tosList(centerId,p):assignmentId?staffMissionRequests.boDetail(centerId,assignmentId):staffMissionRequests.boList(centerId,p);
   parse=path===catalog?v=>parseStaffMissionPage(v,parseStaffMissionCatalog,p):v=>parseStaffMissionPage(v,parseStaffMissionAssignment,p,assignmentId);
  }
 }catch{return fail(400,"PLATFORM_INVALID_INPUT");}
 try{
  const credential=await credentialReader(request,env,surface);
  if(credential.kind!=="password")return fail(403,"STAFF_MISSION_DIRECT_SESSION_REQUIRED");
  const result=surface==="BO"?await callBoAccessCoreWithCredential(env.PINO_BO_CORE,command,credential):await callTosLearningCoreWithCredential(env.PINO_TOS_LEARNING_CORE,command,credential);
  if(result.status!==200){
   const status=[400,401,403,404,405,409,429,503].includes(result.status)?result.status:502;
   return fail(status,status===409?"STAFF_MISSION_CONFLICT":status===403?"ACCESS_PERMISSION_DENIED":"STAFF_MISSION_REQUEST_FAILED");
  }
  let data:unknown;try{data=parse(responseData(result.body));}catch{return fail(502,"STAFF_MISSION_RESPONSE_UNVERIFIED");}
  return Response.json({data},{status:200,headers:{"cache-control":"no-store","x-request-id":result.requestId}});
 }catch(e){if(e instanceof TeamAuthError)return fail(e.status,"IDENTITY_AUTHENTICATION_FAILED");return fail(503,"STAFF_MISSION_CORE_UNAVAILABLE");}
}
