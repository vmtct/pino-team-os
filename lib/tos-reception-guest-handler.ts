/** PAP-1568: exact staging-only Guest ingress. Core owns all operation authority. */
import {normalizeHostname,TOS_STAGING_HOSTNAME} from "./host-boundary";
import {teamCredential,TeamAuthError,type TeamAccessEnv} from "./team-auth";
import {callTosLearningCoreWithStaffPassword,type TosLearningCoreBinding} from "./tos-learning-core";
import type {StaffPasswordCoreBinding} from "./staff-password-core";
import {receptionGuestBoundary} from "./reception-guest-boundary";
import {tosQueryParamValue} from "./tos-query-params";
const prefix="pinoria/house/guests";
const id=(x:unknown):x is string=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const version=(x:unknown)=>typeof x==="number"&&Number.isSafeInteger(x)&&x>0;
type Env=TeamAccessEnv&{APP_ENV?:string;TOS_GUEST_HOUSE_MODE?:string;PINO_TOS_LEARNING_CORE?:TosLearningCoreBinding;PINO_STAFF_PASSWORD_CORE?:Pick<StaffPasswordCoreBinding,"status">};
const json=(status:number,body:unknown,requestId?:string)=>Response.json(body,{status,headers:{"cache-control":"private, no-store",...(requestId?{"x-request-id":requestId}:{})}});
const fail=(status:number,code:string)=>json(status,{error:{code,message:"Không thể xác minh yêu cầu khách."}});
export function isReceptionGuestPath(path:string){
 const normalized=path.replace(/^\/+|\/+$/g,"");
 return normalized===prefix||normalized.startsWith(prefix+"/");
}
async function readBody(r:Request):Promise<unknown>{
 const max=8192,size=Number(r.headers.get("content-length")??0);
 if(!Number.isSafeInteger(size)||size<0||size>max)throw new RangeError();
 if(!r.body)throw new SyntaxError();
 const reader=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let raw="",n=0;
 try{for(;;){const p=await reader.read();if(p.done)break;n+=p.value.byteLength;if(n>max){await reader.cancel();throw new RangeError();}raw+=decoder.decode(p.value,{stream:true});}return JSON.parse(raw+decoder.decode()) as unknown;}
 finally{reader.releaseLock();}
}
function command(raw:unknown,action:string):raw is Record<string,unknown>{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return false;
 const p=raw as Record<string,unknown>,common=["centerId","personId","guestId"];
 const keys=action==="check-in"?[...common,"expectedGuestVersion","expectedPersonVersion"]:[...common,"expectedVisitId","expectedVersion","verifiedAdultExit","reason"];
 return Object.keys(p).length===keys.length&&keys.every(k=>Object.hasOwn(p,k))&&common.every(k=>id(p[k]))&&(action==="check-in"?version(p.expectedGuestVersion)&&version(p.expectedPersonVersion):id(p.expectedVisitId)&&p.expectedVersion===1&&p.verifiedAdultExit===true&&typeof p.reason==="string"&&p.reason.trim().length>0&&p.reason.trim().length<=500);
}
export async function handleTosReceptionGuest(r:Request,env:Env,path:string){
 const u=new URL(r.url),action=path.slice(prefix.length+1);
 if(env.APP_ENV!=="staging"||env.TOS_GUEST_HOUSE_MODE!=="GUEST_V1"||normalizeHostname(u.hostname)!==TOS_STAGING_HOSTNAME||normalizeHostname(r.headers.get("host")??"")!==TOS_STAGING_HOSTNAME||!path.startsWith(prefix+"/")||u.pathname!=="/api/tos-learning/"+path)return fail(404,"NOT_FOUND");
 if(action==="session"){
  if(r.method!=="GET")return fail(405,"METHOD_NOT_ALLOWED");
  if(u.search||r.headers.has("idempotency-key"))return fail(400,"INVALID_INPUT");
 }else{
  const bad=receptionGuestBoundary(r.method,path,u.searchParams);
  if(bad)return fail(bad,bad===405?"METHOD_NOT_ALLOWED":"INVALID_INPUT");
 }
 try{
  const credential=await teamCredential(r,env,"TOS");
  if(credential.kind!=="password")return fail(403,"ACCESS_PERMISSION_DENIED");
  if(!env.PINO_STAFF_PASSWORD_CORE)return fail(503,"GUEST_UNAVAILABLE");
  let session:Awaited<ReturnType<StaffPasswordCoreBinding["status"]>>;
  try{session=await env.PINO_STAFF_PASSWORD_CORE.status(credential.token);}catch{return fail(401,"AUTH_REQUIRED");}
  if(!session||!id(session.userId)||!(session.staffMemberId===null||id(session.staffMemberId))||session.passwordChangeRequired!==false)return fail(403,"ACCESS_PERMISSION_DENIED");
  if(action==="session")return json(200,{data:{actorId:session.userId}});
  if(r.headers.get("x-pino-expected-actor")!==session.userId)return fail(403,"ACCESS_PERMISSION_DENIED");
  if(!env.PINO_TOS_LEARNING_CORE||typeof env.PINO_TOS_LEARNING_CORE.executeWithStaffPassword!=="function")return fail(503,"GUEST_UNAVAILABLE");
  let body:Record<string,unknown>,key:string|undefined;
  if(r.method==="POST"){
   key=r.headers.get("idempotency-key")??undefined;
   if(!key||!/^[A-Za-z0-9._:-]{1,128}$/.test(key)||!/^application\/json(?:\s*;|$)/i.test(r.headers.get("content-type")??""))return fail(400,"INVALID_INPUT");
   const raw=await readBody(r);
   if(!command(raw,action))return fail(400,"INVALID_INPUT");
   body=raw;
  }else{
   if(r.headers.has("idempotency-key"))return fail(400,"INVALID_INPUT");
   body=Object.fromEntries([...u.searchParams].map(([k,v])=>[k,tosQueryParamValue(k,v,path)]));
  }
  const result=await callTosLearningCoreWithStaffPassword(env.PINO_TOS_LEARNING_CORE,{method:r.method,path:"/"+path,body,...(key?{idempotencyKey:key}:{})},credential.token);
  return json(result.status,result.body,result.requestId);
 }catch(e){
  if(e instanceof TeamAuthError)return fail(e.status,"AUTH_REQUIRED");
  if(e instanceof RangeError)return fail(413,"PAYLOAD_TOO_LARGE");
  if(e instanceof SyntaxError||e instanceof TypeError)return fail(400,"INVALID_INPUT");
  return fail(503,"GUEST_UNAVAILABLE");
 }
}
