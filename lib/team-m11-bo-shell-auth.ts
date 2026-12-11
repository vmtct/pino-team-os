import {authorizeBoShell,BoShellGateError,type BoShellGateEnv} from "./bo-shell-gate";
import {teamCredentialFromHeaders} from "./team-auth";
import {callBoAccessCoreWithCredential} from "./bo-core";
import {m11BoShellEnabled,m11BoShellModule,validateM11ShellCenters,m11SelectCenter,type M11ShellEnv} from "./team-m11-shell-admission";
/** A fresh real BO entitlement plus the existing Core-authorized Center read.
 * No fallback to an unscoped list, no domain operation and no client assertion. */
export async function authorizeM11BoShell(headers:Headers,env:BoShellGateEnv&M11ShellEnv,path:string,centerId:string|null){
 if(!m11BoShellEnabled(env,headers.get("host")??"")||!m11BoShellModule(path))throw new BoShellGateError(404,"Shell not admitted");
 const actor=await authorizeBoShell(headers,env);
 if(!actor.staffMemberId)throw new BoShellGateError(403,"Staff context required");
 const credential=await teamCredentialFromHeaders(headers,env,"BO");
 if(credential.kind!=="password")throw new BoShellGateError(403,"Staff password required");
 let result;try{result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"GET",path:"centers"},credential)}catch{throw new BoShellGateError(503,"Center authorization unavailable")}
 if(result.status!==200)throw new BoShellGateError(result.status,"Center authorization denied");
 const centers=validateM11ShellCenters((result.body as {data?:unknown}|null)?.data);
 if(!centers)throw new BoShellGateError(403,"Center authority invalid");
 const selected=m11SelectCenter(centers,centerId);
 if(!selected)throw new BoShellGateError(403,"Center not authorized");
 return {centers,selected};
}
