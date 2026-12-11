/** PAP-938: staging presentation entry, never a new authentication mechanism. */
import {teamCredentialFromHeaders,type TeamAccessEnv} from "./team-auth";
import {callWorkforceCoreWithCredential,type WorkforceCoreBinding} from "./workforce-core";
import {tosV4StagingHost} from "./tos-v4-staging-host";
import {isTosM11ProductionContext} from "./team-m11-product-scope";
import {m11TosShellEnabled,type M11ShellEnv} from "./team-m11-shell-admission";
export {TOS_V4_STAGING_HOSTS} from "./tos-v4-staging-host";
export class TosV4GateError extends Error{constructor(readonly status:number,readonly code:string){super(code)}}
export type TosV4GateEnv=TeamAccessEnv&M11ShellEnv&{PINO_WORKFORCE_CORE:WorkforceCoreBinding};
export async function authorizeTosV4Staging(headers:Headers,env:TosV4GateEnv){
 if(env.APP_ENV!=="staging"||!tosV4StagingHost(headers.get("host")||""))throw new TosV4GateError(404,"STAGING_ONLY");
 return authorizeTosV4Context(headers,env,false);
}
/** M11 native Staff context adapter. Not mounted on Production pages until six-app runtime proof. */
export async function authorizeTosV4Production(headers:Headers,env:TosV4GateEnv){
 if(!isTosM11ProductionContext(headers.get("host")||"",env)&&!m11TosShellEnabled(env,headers.get("host")||""))throw new TosV4GateError(404,"PRODUCTION_NOT_ADMITTED");
 return authorizeTosV4Context(headers,env,true);
}
async function authorizeTosV4Context(headers:Headers,env:TosV4GateEnv,production:boolean){
 const credential=await teamCredentialFromHeaders(headers,env,"TOS");
 if(production&&credential.kind!=="password")throw new TosV4GateError(403,"STAFF_PASSWORD_REQUIRED");
 let result;
 try{result=await callWorkforceCoreWithCredential(env.PINO_WORKFORCE_CORE,{method:"GET",path:"/context"},credential)}catch{throw new TosV4GateError(503,"CORE_UNAVAILABLE")}
 const body=result.body as {data?:{userId?:unknown;staffMemberId?:unknown;founderMode?:unknown;centers?:unknown};error?:{code?:string}};
 if(result.status!==200)throw new TosV4GateError(result.status,body?.error?.code||"TOS_CONTEXT_DENIED");
 if(!body?.data||typeof body.data.userId!=="string"||!body.data.userId||!Array.isArray(body.data.centers)||(!(typeof body.data.staffMemberId==="string"&&body.data.staffMemberId)&&!(body.data.staffMemberId===null&&body.data.founderMode===true)))throw new TosV4GateError(403,"TOS_CONTEXT_INVALID");
 if(production){
  const centers=body.data.centers;
  const ids=centers.map(c=>c&&typeof c==="object"&&typeof c.id==="string"?c.id:"");
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if(body.data.founderMode!==false||typeof body.data.staffMemberId!=="string"||!body.data.staffMemberId||
    ids.length===0||ids.some(id=>!uuid.test(id))||new Set(ids.map(id=>id.toLowerCase())).size!==ids.length)
    throw new TosV4GateError(403,"STAFF_CENTER_REQUIRED");
 }
 return body.data;
}
