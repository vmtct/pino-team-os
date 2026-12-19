// PAP-2032: local-only server ingress preparation. Not mounted or enabled.
import {teamCredential,TeamAuthError,type TeamAccessEnv} from "./team-auth";
import {callBoAccessCoreWithStaffPassword,type BoAccessCoreBinding,type BoAccessRequest,type BoAccessResponse} from "./bo-core";
import {parsePersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {prepareNativeWishAttempt,readNativeWishAttempt} from "./person-pls-wish-bo-action-contract";
import {executeNativeWishReversalFacadeCandidate} from "./person-pls-wish-bo-reversal-facade-candidate";
import {expectedWishActorAllowed} from "./person-pls-wish-bo-facade";
import {parseWishEconomyMode} from "./person-pls-wish-bo-economy-consumer";
type Env=TeamAccessEnv&{APP_ENV?:string;BO_PERSON_WISH_REVERSAL_ADMISSION?:string;PINO_BO_CORE?:BoAccessCoreBinding};
const origin="https://bo.staging.pinohouse.art",host="bo.staging.pinohouse.art",root="/api/bo/pinoria/person-pls-wish/events/";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const prefix="person-wish-reverse-v1:";
const json=(status:number,body:unknown)=>Response.json(body,{status,headers:{"cache-control":"private, no-store","x-content-type-options":"nosniff",vary:"Cookie"}});
const fail=(status:number,code:string)=>json(status,{error:{code}});
async function reason(r:Request){
 if(!/^application\/json(?:\s*;|$)/i.test(r.headers.get("content-type")??"")||!r.body)throw Error("INVALID_BODY");
 const reader=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let n=0,s="";
 try{for(;;){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>8192){await reader.cancel();throw Error("INVALID_BODY");}s+=decoder.decode(x.value,{stream:true});}
 const v=JSON.parse(s+decoder.decode()) as unknown;
 if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==1||!("reason" in v)||typeof v.reason!=="string"||!v.reason.trim()||v.reason!==v.reason.trim()||v.reason.length>1000)throw Error("INVALID_BODY");
 return v.reason;
 }finally{reader.releaseLock();}
}
function data(r:BoAccessResponse):unknown{
 if(r.status!==200||!r.body||typeof r.body!=="object"||!("data" in r.body))throw Error("UNAVAILABLE");return r.body.data;
}
export async function handleNativeWishReversalIngressCandidate(r:Request,env:Env){
 const u=new URL(r.url),suffix=u.pathname.startsWith(root)?u.pathname.slice(root.length):"",parts=suffix.split("/");
 if(env.APP_ENV!=="staging"||env.BO_PERSON_WISH_REVERSAL_ADMISSION!=="enabled"||u.origin!==origin||r.headers.get("host")!==host||u.username||u.password||u.hash||parts.length!==2||!uuid.test(parts[0]??"")||parts[1]!=="invalidate"||r.method!=="POST")return fail(404,"NOT_FOUND");
 if(r.headers.get("origin")!==origin||(r.headers.has("sec-fetch-site")&&r.headers.get("sec-fetch-site")!=="same-origin"))return fail(403,"ACCESS_PERMISSION_DENIED");
 const eventId=parts[0]!,centerId=u.searchParams.get("centerId"),actorId=r.headers.get("x-pino-expected-actor"),key=r.headers.get("idempotency-key");
 if(!centerId||!uuid.test(centerId)||u.searchParams.size!==1||!actorId||!uuid.test(actorId)||!key||!key.startsWith(prefix)||!uuid.test(key.slice(prefix.length)))return fail(400,"INVALID_INPUT");
 let why:string;try{why=await reason(r);}catch{return fail(400,"INVALID_INPUT");}
 try{
  const credential=await teamCredential(r,env,"BO");
  if(credential.kind!=="password")return fail(403,"ACCESS_PERMISSION_DENIED");
  const binding=env.PINO_BO_CORE;if(!binding||typeof binding.executeWithStaffPassword!=="function")return fail(503,"WISH_UNAVAILABLE");
  const call=(req:BoAccessRequest)=>{r.signal.throwIfAborted();return callBoAccessCoreWithStaffPassword(binding,req,credential.token);};
  const get=(path:string)=>call({method:"GET",path,resource:{centerId}});
  const mode=parseWishEconomyMode(await get("pinoria/pls-wish/economy-mode"),centerId);
  if(mode.mode!=="PERSON"||mode.epoch!==3)return fail(409,"WISH_ECONOMY_MODE_UNAVAILABLE");
  const ctx=await get("context");
  if(ctx.status!==200||!expectedWishActorAllowed(ctx.body,actorId,true))return fail(403,"ACCESS_PERMISSION_DENIED");
  const scope={actorId,centerId,mode:"PERSON",epoch:3} as const;
  const detail=parsePersonWishBoDetail(data(await get("pinoria/person-pls-wish/events/"+eventId)),{centerId},eventId);
  const original=detail.status==="COMMITTED"?detail:{...detail,status:"COMMITTED" as const,refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,reversedByName:null};
  const attempt=prepareNativeWishAttempt(scope,original,why,key.slice(prefix.length),undefined);
  if(!readNativeWishAttempt(scope,detail,undefined,attempt))return fail(409,"WISH_ATTEMPT_UNAVAILABLE");
  const raw=await executeNativeWishReversalFacadeCandidate(attempt,call,r.signal);
  return json(200,{data:raw});
 }catch(e){return fail(e instanceof TeamAuthError?e.status:503,"WISH_UNAVAILABLE");}
}
