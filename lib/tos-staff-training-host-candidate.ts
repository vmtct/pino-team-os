// PAP-946: unmounted staging TOS ingress candidate. Core owns all Center,
// eligibility, economy mode, ACL and lifecycle decisions.
import {normalizeHostname,TOS_STAGING_HOSTNAME} from "./host-boundary";
import {teamCredential,TeamAuthError,type TeamAccessEnv} from "./team-auth";
import {callTosLearningCoreWithStaffPassword,type TosLearningCoreBinding} from "./tos-learning-core";
import type {StaffPasswordCoreBinding} from "./staff-password-core";
type Env=TeamAccessEnv&{APP_ENV?:string;TOS_TRAINING_RUNTIME_ADMISSION?:string;TOS_TRAINING_RUNTIME_ACTOR_ID?:string;TOS_TRAINING_RUNTIME_STAFF_ID?:string;TOS_TRAINING_RUNTIME_CENTER_ID?:string;PINO_TOS_LEARNING_CORE?:TosLearningCoreBinding;PINO_STAFF_PASSWORD_CORE?:Pick<StaffPasswordCoreBinding,"status">};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const id=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v);
const key=/^staff-training-v1:[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const prefix="/api/tos-learning/";
const catalog="learning/staff-mission-catalog",assignments="learning/staff-mission-assignments";
const json=(status:number,body:unknown,requestId?:string)=>Response.json(body,{status,headers:{"cache-control":"private, no-store","x-content-type-options":"nosniff",vary:"Cookie",...(requestId?{"x-request-id":requestId}:{})}});
const fail=(status:number,code:string)=>json(status,{error:{code,message:"Không thể xác minh yêu cầu Training."}});
async function boundedJson(r:Request):Promise<Record<string,unknown>>{
 const declared=r.headers.get("content-length");
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>8192))throw new RangeError();
 if(!r.body)throw new SyntaxError();
 const reader=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let raw="",n=0;
 try{for(;;){const part=await reader.read();if(part.done)break;n+=part.value.byteLength;if(n>8192){await reader.cancel();throw new RangeError();}raw+=decoder.decode(part.value,{stream:true});}
  const v:unknown=JSON.parse(raw+decoder.decode());if(!v||typeof v!=="object"||Array.isArray(v))throw new SyntaxError();return v as Record<string,unknown>;
 }finally{reader.releaseLock();}
}
export async function handleTosStaffTrainingCandidate(r:Request,env:Env){
 const u=new URL(r.url),path=u.pathname.slice(prefix.length);
 if(env.APP_ENV!=="staging"||u.protocol!=="https:"||normalizeHostname(u.hostname)!==TOS_STAGING_HOSTNAME||normalizeHostname(r.headers.get("host")??"")!==TOS_STAGING_HOSTNAME||!u.pathname.startsWith(prefix))return fail(404,"NOT_FOUND");
 const actor=env.TOS_TRAINING_RUNTIME_ACTOR_ID,staff=env.TOS_TRAINING_RUNTIME_STAFF_ID,center=env.TOS_TRAINING_RUNTIME_CENTER_ID;
 if(env.TOS_TRAINING_RUNTIME_ADMISSION!=="enabled"||!id(actor)||!id(staff)||!id(center))return fail(404,"NOT_FOUND");
 const match=/^learning\/staff-mission-assignments(?:\/([0-9a-f-]{36})(\/cancel)?)?$/.exec(path);
 if(path!==catalog&&!match||match?.[1]&&!id(match[1]))return fail(404,"NOT_FOUND");
 const write=path===assignments&&r.method==="POST"||!!match?.[2];
 if(r.method!==(write?"POST":"GET"))return fail(405,"METHOD_NOT_ALLOWED");
 if((r.headers.has("origin")&&r.headers.get("origin")!==u.origin)||(r.headers.has("sec-fetch-site")&&r.headers.get("sec-fetch-site")!=="same-origin")||(write&&r.headers.get("origin")!==u.origin))return fail(403,"ACCESS_PERMISSION_DENIED");
 try{
  const credential=await teamCredential(r,env,"TOS");if(credential.kind!=="password")return fail(403,"ACCESS_PERMISSION_DENIED");
  const auth=env.PINO_STAFF_PASSWORD_CORE,binding=env.PINO_TOS_LEARNING_CORE;
  if(!auth||!binding||typeof binding.executeWithStaffPassword!=="function")return fail(503,"TRAINING_UNAVAILABLE");
  const check=async()=>{
   const s=await auth.status(credential.token);
   return id(s?.userId)&&id(s?.staffMemberId)&&s.passwordChangeRequired===false&&s.userId===actor&&s.staffMemberId===staff&&s.userId===r.headers.get("x-pino-expected-actor")&&s.staffMemberId===r.headers.get("x-pino-expected-staff");
  };
  if(!await check())return fail(403,"ACCESS_PERMISSION_DENIED");
  let body:Record<string,unknown>,idempotencyKey:string|undefined;
  if(write){
   if(u.search||!/^application\/json(?:\s*;|$)/i.test(r.headers.get("content-type")??""))return fail(400,"INVALID_INPUT");
   idempotencyKey=r.headers.get("idempotency-key")??undefined;if(!idempotencyKey||!key.test(idempotencyKey))return fail(400,"INVALID_INPUT");
   body=await boundedJson(r);
   const expected=match?.[2]?"expectedVersion":"missionId";
   if(Object.keys(body).length!==2||!Object.hasOwn(body,"centerId")||!Object.hasOwn(body,expected)||!id(body.centerId)||(expected==="missionId"?!id(body.missionId):body.expectedVersion!==1))return fail(400,"INVALID_INPUT");
  }else{
   if(r.body||r.headers.has("idempotency-key"))return fail(400,"INVALID_INPUT");
   const allowed=match?.[1]?["centerId"]:["centerId","limit","afterId"];
   if([...u.searchParams].some(([k])=>!allowed.includes(k)||u.searchParams.getAll(k).length!==1)||!id(u.searchParams.get("centerId")))return fail(400,"INVALID_INPUT");
   body={centerId:u.searchParams.get("centerId")};
   const limit=u.searchParams.get("limit"),after=u.searchParams.get("afterId");
   if(limit!==null){if(!/^(?:[1-9]|[1-9]\d|100)$/.test(limit))return fail(400,"INVALID_INPUT");body.limit=Number(limit);}
   if(after!==null){if(!id(after))return fail(400,"INVALID_INPUT");body.afterId=after;}
  }
  if(body.centerId!==center)return fail(403,"ACCESS_PERMISSION_DENIED");
  // Recheck direct principal immediately before and after the exact scoped call.
  if(!await check())return fail(403,"ACCESS_PERMISSION_DENIED");
  const result=await callTosLearningCoreWithStaffPassword(binding,{method:r.method,path,body,...(idempotencyKey?{idempotencyKey}:{})},credential.token);
  if(!await check())return fail(403,"ACCESS_PERMISSION_DENIED");
  return json(result.status,result.body,result.requestId);
 }catch(e){if(e instanceof TeamAuthError)return fail(e.status,"AUTH_REQUIRED");if(e instanceof RangeError)return fail(413,"PAYLOAD_TOO_LARGE");if(e instanceof SyntaxError||e instanceof TypeError)return fail(400,"INVALID_INPUT");return fail(503,"TRAINING_UNAVAILABLE");}
}
