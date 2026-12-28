import {authorizeHoShell,type HoEnv} from "./ho-auth";
import {BoShellGateError} from "./bo-shell-gate";
import {teamCredential,TeamAuthError} from "./team-auth";
import {callFounderCoreWithStaffPassword,type PinoCoreBinding} from "./founder-core";
import {HO_STAGING_HOSTNAME,normalizeHostname} from "./host-boundary";
import {InvalidAdsRequest,isHoTvAdsRequest,parseHoTvAds,readAdsBody} from "./ho-tv-ads-contract";
export interface HoTvAdsEnv extends HoEnv {PINO_CORE?:PinoCoreBinding}
const response=(status:number,body:unknown,requestId?:string)=>Response.json(body,{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff",...(requestId?{"x-request-id":requestId}:{})}});
const fail=(status:number,code:string)=>response(status,{error:{code}});
export async function handleHoTvAds(request:Request,env:HoTvAdsEnv):Promise<Response>{
  try{
    const url=new URL(request.url);
    if(env.APP_ENV!=="staging"||url.protocol!=="https:"||url.hostname!==HO_STAGING_HOSTNAME||url.port||url.hash||normalizeHostname(request.headers.get("host")||"")!==HO_STAGING_HOSTNAME||!isHoTvAdsRequest(url.pathname,request.method))return fail(404,"TV_ADS_NOT_FOUND");
    if(request.method==="POST"&&request.headers.get("origin")!==url.origin)return fail(403,"TV_ADS_ORIGIN_DENIED");
    await authorizeHoShell(request.headers,env);
    const credential=await teamCredential(request,env,"BO");
    if(credential.kind!=="password")return fail(401,"TV_PASSWORD_REQUIRED");
    if(!env.PINO_CORE?.executeWithStaffPassword)return fail(503,"TV_CORE_UNAVAILABLE");
    const parsed=parseHoTvAds(url,request.method,request.method==="POST"?await readAdsBody(request):undefined);
    const core=await callFounderCoreWithStaffPassword(env.PINO_CORE,{method:request.method,path:parsed.path,body:parsed.body},credential.token);
    if(!Number.isSafeInteger(core.status)||core.status<200||core.status>599||typeof core.requestId!=="string"||!core.requestId.trim())return fail(502,"TV_CORE_CONTRACT_INVALID");
    return response(core.status,core.body,core.requestId);
  }catch(error){
    if(error instanceof InvalidAdsRequest)return fail(400,"TV_ADS_INVALID_REQUEST");
    if(error instanceof BoShellGateError)return fail(error.status,"TV_HO_ACCESS_DENIED");
    if(error instanceof TeamAuthError)return fail(error.status,"TV_PASSWORD_REQUIRED");
    return fail(503,"TV_ADS_UNAVAILABLE");
  }
}
