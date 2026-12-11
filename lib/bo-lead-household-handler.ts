/** PAP-2288: private BO household facade. Core owns scope and all domain commands. */
import {callBoAccessCoreWithCredential,type BoAccessCoreBinding,type BoAccessRequest} from "./bo-core";
import {teamCredential,TeamAuthError,type TeamAccessEnv} from "./team-auth";
import {BO_STAGING_HOSTNAME,normalizeHostname} from "./host-boundary";
import {decideM11BoNativeRequest,type BoM11NativeEnv} from "./bo-m11-native-be";
export interface LeadHouseholdEnv extends TeamAccessEnv,BoM11NativeEnv {PINO_BO_CORE:BoAccessCoreBinding}
import {leadHouseholdRoute} from "./bo-lead-household-route";
import {parseLeadRecoveryInput,parseLeadRecoveryReceipt,type LeadRecoveryInput} from "./bo-lead-recovery-api";
import {intentRejectionProof,isIntentAction,parseIntentCommand,parseIntentRecovery,parseIntentReceipt,type IntentAction,type IntentTarget} from "./bo-lead-intent-api";
import {parseManualIntake,parseManualIntakeRecovery,parseManualIntakeReceipt,parseManualCenters,parseManualRejection} from "./bo-lead-manual-intake-api";
const root="/api/bo/";
const versionFields=["expectedVersion"];
class BadInput extends Error{}
function json(status:number,body:unknown,requestId?:string){return Response.json(body,{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer",...(requestId?{"x-request-id":requestId}:{})}});}
function fail(status:number,code:string,requestId?:string){return json(status,{error:{code}},requestId);}
async function readJson(request:Request){
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")??""))throw new BadInput();
 const reader=request.body?.getReader();if(!reader)throw new BadInput();
 const decoder=new TextDecoder("utf-8",{fatal:true});let size=0,raw="";
 try{while(true){const n=await reader.read();if(n.done)break;size+=n.value.byteLength;if(size>32768){await reader.cancel();throw new BadInput();}raw+=decoder.decode(n.value,{stream:true});}raw+=decoder.decode();
 const value:unknown=JSON.parse(raw);if(!value||typeof value!=="object"||Array.isArray(value))throw new BadInput();return value as Record<string,unknown>;
 }catch{throw new BadInput();}finally{reader.releaseLock();}
}
export async function handleLeadHousehold(request:Request,env:LeadHouseholdEnv):Promise<Response>{
 try{
 const url=new URL(request.url);
 const production=decideM11BoNativeRequest(request,env)?.kind==="bo-native-api";
 const staging=env.APP_ENV==="staging"&&url.origin==="https://"+BO_STAGING_HOSTNAME&&normalizeHostname(request.headers.get("host")??"")===BO_STAGING_HOSTNAME;
 if((!production&&!staging)||!url.pathname.startsWith(root)||url.hash||url.username||url.password)return fail(404,"PLATFORM_NOT_FOUND");
 const path=url.pathname.slice(root.length),method=request.method;
 const route=leadHouseholdRoute(path);
 if(!route)return fail(404,"PLATFORM_NOT_FOUND");
 if(method!==route.method)return fail(405,"PLATFORM_METHOD_NOT_ALLOWED");
 const {search,recovery,create,hist,a,c,i,manual}=route;
 for(const k of url.searchParams.keys())if(!hist||!["limit","cursor"].includes(k)||url.searchParams.getAll(k).length!==1)throw new BadInput();
 if(request.headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))return fail(403,"ACCESS_PERMISSION_DENIED");
 const core:BoAccessRequest={method,path};
 let recoveryInput:LeadRecoveryInput|null=null;
 let manualCenter:string|null=null;
 let intentInput:{target:IntentTarget;action:IntentAction;expectedVersion:number;recovery:boolean}|null=null;
 if(hist){
 const limit=url.searchParams.get("limit"),cursor=url.searchParams.get("cursor");
 if(limit!==null&&(!/^[1-9][0-9]{0,2}$/.test(limit)||Number(limit)>100)||cursor!==null&&(!cursor||cursor.length>4096))throw new BadInput();
 core.body={...(limit===null?{}:{limit:Number(limit)}),...(cursor===null?{}:{cursor})};
 }
 if(method==="POST"){
 if(request.headers.get("origin")!==url.origin||(request.headers.has("sec-fetch-site")&&request.headers.get("sec-fetch-site")!=="same-origin"))return fail(403,"ACCESS_PERMISSION_DENIED");
 const input=await readJson(request);
 const field=a?.[1],childKind=c?.[1],childAction=c?.[2];
 const allowed=manual==="submit"?["centerId","phone","sourceBrand","intentKind","childAge"]:manual==="recover"?["centerId","key"]:i?(i[3]==="recovery"?["action","key","expectedVersion"]:i[3]==="close"?["expectedVersion","reason"]:versionFields):recovery?["kind","key","target","expectedVersion"]:search?["q","status","program","path","sort","limit","cursor"]:create?["contact","members","primaryMemberIndex"]:field==="contact"?[...versionFields,"contact"]:field==="members"?[...versionFields,"member"]:field==="primary"?[...versionFields,"memberId"]:field==="relationships"?[...versionFields,"relationship"]:field==="archive"?[...versionFields,"reason"]:childAction==="update"?[...versionFields,childKind==="members"?"member":"relationship"]:versionFields;
 if(Object.keys(input).some(k=>!allowed.includes(k)))throw new BadInput();
 if(recovery){recoveryInput=parseLeadRecoveryInput(input);if(!recoveryInput)throw new BadInput();}
 if(i){
 const target={leadId:i[1]!,intentId:i[2]!},operation=i[3];
 if(operation==="recovery"){
  const parsed=parseIntentRecovery(input);if(!parsed)throw new BadInput();
  intentInput={target,action:parsed.action,expectedVersion:parsed.expectedVersion,recovery:true};
 }else{
  if(!isIntentAction(operation))throw new BadInput();
  const parsed=parseIntentCommand(input,operation);if(!parsed)throw new BadInput();
  intentInput={target,action:operation,expectedVersion:parsed.expectedVersion,recovery:false};
 }
 }
 if(manual==="submit"||manual==="recover"){
 const parsed=manual==="submit"?parseManualIntake(input):parseManualIntakeRecovery(input);
 if(!parsed)throw new BadInput();
 manualCenter=parsed.centerId;
 }
 if(!search&&!recovery&&i?.[3]!=="recovery"&&manual!=="recover"){
 const key=request.headers.get("idempotency-key");if(!key||!/^[A-Za-z0-9_-]{16,128}$/.test(key))throw new BadInput();
 core.idempotencyKey=key;
 if(!create&&manual!=="submit"&&(typeof input.expectedVersion!=="number"||!Number.isSafeInteger(input.expectedVersion)||input.expectedVersion<1))throw new BadInput();
 }
 core.body=input;
 }
 const credential=await teamCredential(request,env,"BO");
 if(credential.kind!=="password")return fail(403,"ACCESS_PERMISSION_DENIED");
 const expectedActor=request.headers.get("x-pino-expected-actor");
 if(!expectedActor||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(expectedActor))return fail(400,"LEAD_ACTOR_REQUIRED");
 const context=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"GET",path:"context"},credential);
 if(context.status===401||context.status===403)return fail(context.status,"ACCESS_PERMISSION_DENIED",context.requestId);
 if(context.status!==200)return fail(503,"PLATFORM_UNAVAILABLE",context.requestId);
 const actor=(context.body as {data?:{userId?:unknown;surface?:unknown;entitled?:unknown;staffMemberId?:unknown;permissionKeys?:unknown}}|null)?.data;
 if(!actor||actor.userId!==expectedActor||actor.surface!=="BO"||actor.entitled!==true)return fail(403,"LEAD_ACTOR_CHANGED",context.requestId);
 if(production&&(typeof actor.staffMemberId!=="string"||!actor.staffMemberId||!Array.isArray(actor.permissionKeys)||!actor.permissionKeys.includes("acquisition.lead.manage")))return fail(403,"ACCESS_PERMISSION_DENIED",context.requestId);
 const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,core,credential);
 // Never forward upstream diagnostic message or raw user input in errors.
 if(manual==="submit"&&result.status===422&&manualCenter&&core.idempotencyKey){
  const raw=result.body as {data?:unknown}|null;
  const proof=parseManualRejection(raw?.data,manualCenter,core.idempotencyKey);
  if(!proof)return fail(502,"LEAD_MANUAL_INTAKE_RESPONSE_INVALID",result.requestId);
  return json(422,{data:proof},result.requestId);
 }
 if(result.status>=400){const code=(result.body as {error?:{code?:unknown}}|null)?.error?.code;if(intentInput&&!intentInput.recovery&&result.status===409&&code==="ACQUISITION_STALE_VERSION"&&core.idempotencyKey)return json(409,{error:intentRejectionProof(intentInput.target,intentInput.action,intentInput.expectedVersion,core.idempotencyKey)},result.requestId);return fail(result.status,typeof code==="string"&&/^[A-Z][A-Z0-9_]{0,100}$/.test(code)?code:"LEAD_REQUEST_FAILED",result.requestId);}
 if(manual){
 const body=result.body as {data?:unknown}|null;
 const projection=manual==="centers"?parseManualCenters(body?.data,true):manualCenter?parseManualIntakeReceipt(body?.data,manualCenter):null;
 const expected=manual==="submit"?201:200;
 if(result.status!==expected||projection===null)return fail(502,"LEAD_MANUAL_INTAKE_RESPONSE_INVALID",result.requestId);
 return json(expected,{data:projection},result.requestId);
 }
 if(intentInput){
 const body=result.body as {data?:unknown}|null;
 const {target,action,expectedVersion,recovery}=intentInput;
 const receipt=recovery?parseIntentReceipt(body?.data,target,action,expectedVersion,true):parseIntentReceipt(body?.data,target,action,expectedVersion,false);
 if(result.status!==200||!receipt)return fail(502,"LEAD_INTENT_RESPONSE_INVALID",result.requestId);
 return json(200,{data:receipt},result.requestId);
 }
 if(recoveryInput){
  const body=result.body as {data?:unknown}|null;
  const receipt=parseLeadRecoveryReceipt(body?.data,recoveryInput);
  if(result.status!==200||!receipt)return fail(502,"LEAD_RECOVERY_RESPONSE_INVALID",result.requestId);
  return json(200,{data:receipt},result.requestId);
 }
 return json(result.status,result.body,result.requestId);
 }catch(e){if(e instanceof BadInput)return fail(400,"PLATFORM_INVALID_INPUT");if(e instanceof TeamAuthError)return fail(e.status,"ACCESS_PERMISSION_DENIED");return fail(503,"PLATFORM_UNAVAILABLE");}
}
