import type { JWTVerifyGetKey } from "jose";
import type { StaffPasswordEnv } from "./staff-password-core";
import { authenticateTeam } from "./team-auth";
import { isBoHostname } from "./host-boundary";
import { isHoProductionHost, HO_PRODUCTION_ORIGIN } from "./ho-production-admission";

type LoginResult={token:string;expiresAt:string;userId:string;staffMemberId:string|null;email:string;passwordChangeRequired:boolean};

export async function loginStaffWithTransition(
  request:Request,
  env:StaffPasswordEnv,
  input:{email:string;password:string},
  keyResolver?:JWTVerifyGetKey,
):Promise<LoginResult>{
  try{return await env.PINO_STAFF_PASSWORD_CORE.login(input);}
  catch(localFailure){
    if(!request.headers.get("cf-access-jwt-assertion")||!env.PINO_STAFF_PASSWORD_CORE.establishFromCloudflare)throw localFailure;
    let identity;
    try{identity=await authenticateTeam(request.headers,env,surface(request),keyResolver);}
    catch{throw localFailure;}
    if(identity.email!==input.email)throw localFailure;
    try{await env.PINO_STAFF_PASSWORD_CORE.establishFromCloudflare(identity,{password:input.password});}
    catch{throw localFailure;}
    return env.PINO_STAFF_PASSWORD_CORE.login({email:identity.email,password:input.password});
  }
}

function surface(request:Request):"BO"|"TOS"{if(new URL(request.url).origin===HO_PRODUCTION_ORIGIN&&isHoProductionHost(request.headers.get("host")??""))return "BO";const host=(request.headers.get("host")??new URL(request.url).hostname).split(":")[0]!.trim().toLowerCase();return (isBoHostname(host)||host==="ho.staging.pinohouse.art")?"BO":"TOS";}
