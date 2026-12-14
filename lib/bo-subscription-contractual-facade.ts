/** PAP-1351/PAP-1352: explicit Center-bound BO Staging contract aperture. */
import {callBoAccessCoreWithCredential,type BoAccessCoreBinding,type BoAccessRequest} from "./bo-core";
import {teamCredential,TeamAuthError,type TeamAccessEnv} from "./team-auth";
import {BO_STAGING_HOSTNAME} from "./host-boundary";

type Env=TeamAccessEnv&{PINO_BO_CORE:BoAccessCoreBinding};
const uuid="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const id=new RegExp("^"+uuid+"$");
const route=new RegExp("^subscriptions/("+uuid+")/(diary-consumption|contractual-end)$");
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const validDay=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function isBoSubscriptionContractualPath(path:string){return route.test(path);}
export async function planBoSubscriptionContractualRequest(request:Request,path:string):Promise<BoAccessRequest>{
 const matched=route.exec(path),url=new URL(request.url);
 if(!matched||url.hostname!==BO_STAGING_HOSTNAME||url.protocol!=="https:"||url.pathname!=="/api/bo/"+path)throw new RangeError("Invalid Subscription route");
 const centerId=url.searchParams.get("centerId");
 if(!centerId||!id.test(centerId)||[...url.searchParams.keys()].length!==1)throw new RangeError("Exactly one selected Center is required");
 const resource={centerId};
 if(matched[2]==="diary-consumption"){
  if(request.method!=="GET")throw new RangeError("Invalid Diary read method");
  return{method:"GET",path,resource};
 }
 if(request.method!=="PATCH")throw new RangeError("Invalid contractual edit method");
 const key=request.headers.get("idempotency-key")?.trim();
 if(!key||key.length<8||key.length>128||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))throw new RangeError("Idempotency-Key and JSON required");
 const raw=await request.text();
 if(new TextEncoder().encode(raw).length>8192)throw new RangeError("Invalid contractual edit payload");
 const body:unknown=JSON.parse(raw);
 if(!object(body)||Object.keys(body).length!==3||!Object.hasOwn(body,"contractualEndsOn")||!Object.hasOwn(body,"expectedVersion")||!Object.hasOwn(body,"reason")||
  !validDay(body.contractualEndsOn)||!Number.isSafeInteger(body.expectedVersion)||Number(body.expectedVersion)<1||Number(body.expectedVersion)>=Number.MAX_SAFE_INTEGER||
  typeof body.reason!=="string"||!body.reason.trim()||body.reason.length>500)throw new RangeError("Invalid contractual edit payload");
 return{method:"PATCH",path,resource,body,idempotencyKey:key};
}
const json=(body:unknown,status:number,requestId?:string)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...(requestId?{"x-request-id":requestId}:{})}});
export async function handleBoSubscriptionContractualRequest(request:Request,env:Env,path:string):Promise<Response>{
 try{
  const core=await planBoSubscriptionContractualRequest(request,path);
  const credential=await teamCredential(request,env,"BO");
  const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,core,credential);
  return json(result.body,result.status,result.requestId);
 }catch(error){
  if(error instanceof RangeError||error instanceof SyntaxError)return json({error:{code:"PLATFORM_INVALID_INPUT",message:"Invalid Subscription contract request"}},400);
  if(error instanceof TeamAuthError)return json({error:{code:"IDENTITY_AUTHENTICATION_FAILED",message:error.message}},error.status);
  return json({error:{code:"SUBSCRIPTION_CONTRACT_FACADE_UNAVAILABLE",message:"Subscription contract temporarily unavailable"}},503);
 }
}
