/** PAP-2865: exact HO Staging-only Assignment read facade. Core is the sole data/ACL authority. */
import {authorizeHoShell,type HoEnv} from "./ho-auth";
import {BoShellGateError} from "./bo-shell-gate";
import {teamCredential,TeamAuthError,type TeamCredential} from "./team-auth";
import {callFounderCoreWithStaffPassword,type PinoCoreBinding} from "./founder-core";
import {HO_STAGING_HOSTNAME,normalizeHostname} from "./host-boundary";

export interface HoMissionAssignmentReadEnv extends HoEnv { PINO_CORE?:PinoCoreBinding }
type Admission={
  authorize:(headers:Headers,env:HoMissionAssignmentReadEnv)=>Promise<unknown>;
  credential:(request:Request,env:HoMissionAssignmentReadEnv,surface:"BO")=>Promise<TeamCredential>;
};
const nativeAdmission:Admission={authorize:authorizeHoShell,credential:teamCredential};
const root="/api/ho/learning/mission-assignments";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const respond=(status:number,body:unknown,requestId?:string)=>Response.json(body,{
 status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff",...(requestId?{"x-request-id":requestId}:{})},
});
const fail=(status:number,code:string)=>respond(status,{error:{code}});

export async function handleHoMissionAssignmentRead(
 request:Request,env:HoMissionAssignmentReadEnv,segments:readonly string[],
 admission:Admission=nativeAdmission,
):Promise<Response>{
 try{
  const url=new URL(request.url);
  const id=segments.length===1?segments[0]:undefined;
  if(env.APP_ENV!=="staging"||url.protocol!=="https:"||url.hostname!==HO_STAGING_HOSTNAME||
    url.port||url.username||url.password||url.hash||
    normalizeHostname(request.headers.get("host")||"")!==HO_STAGING_HOSTNAME||
    request.method!=="GET"||segments.length>1||(id!==undefined&&!uuid.test(id))||
    url.pathname!==root+(id?"/"+id:""))return fail(404,"HO_ASSIGNMENT_NOT_FOUND");
  const q=url.searchParams;
  const allowed=id?["centerId"]:["centerId","studentId","missionId","status","limit","offset"];
  if([...q.keys()].some(k=>!allowed.includes(k)||q.getAll(k).length!==1))
    return fail(400,"PLATFORM_INVALID_INPUT");
  const centerId=q.get("centerId");
  if(!centerId||!uuid.test(centerId))return fail(400,"PLATFORM_INVALID_INPUT");
  const body:Record<string,unknown>={centerId};
  for(const k of ["studentId","missionId"] as const){
    if(!q.has(k))continue;
    const value=q.get(k);
    if(!value||!uuid.test(value))return fail(400,"PLATFORM_INVALID_INPUT");
    body[k]=value;
  }
  if(q.has("status")){
    const status=q.get("status");
    if(status!=="ASSIGNED"&&status!=="CANCELLED")return fail(400,"PLATFORM_INVALID_INPUT");
    body.status=status;
  }
  for(const k of ["limit","offset"] as const){
    if(!q.has(k))continue;
    const value=q.get(k);
    if(!value||!/^(0|[1-9][0-9]{0,4})$/.test(value))return fail(400,"PLATFORM_INVALID_INPUT");
    const number=Number(value);
    if(number>(k==="limit"?100:10000)||(k==="limit"&&number<1))return fail(400,"PLATFORM_INVALID_INPUT");
    body[k]=number;
  }
  await admission.authorize(request.headers,env);
  const credential=await admission.credential(request,env,"BO");
  if(credential.kind!=="password")return fail(401,"HO_ASSIGNMENT_PASSWORD_REQUIRED");
  if(!env.PINO_CORE?.executeWithStaffPassword)return fail(503,"HO_ASSIGNMENT_CORE_UNAVAILABLE");
  const result=await callFounderCoreWithStaffPassword(env.PINO_CORE,{
    method:"GET",path:"learning/mission-assignments"+(id?"/"+id:""),body,
  },credential.token);
  if(!Number.isSafeInteger(result.status)||result.status<200||result.status>599||
      typeof result.requestId!=="string"||!result.requestId.trim())
    return fail(502,"HO_ASSIGNMENT_CORE_CONTRACT_INVALID");
  return respond(result.status,result.body,result.requestId);
 }catch(error){
  if(error instanceof BoShellGateError)return fail(error.status,"HO_ASSIGNMENT_ACCESS_DENIED");
  if(error instanceof TeamAuthError)return fail(error.status,"HO_ASSIGNMENT_PASSWORD_REQUIRED");
  return fail(503,"HO_ASSIGNMENT_UNAVAILABLE");
 }
}
