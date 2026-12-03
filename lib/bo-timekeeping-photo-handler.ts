import {callBoAccessCoreWithCredential,type BoAccessCoreBinding} from "./bo-core";
import {teamCredential,TeamAuthError,type TeamAccessEnv} from "./team-auth";
import {BO_STAGING_HOSTNAME} from "./host-boundary";
type Env=TeamAccessEnv&{APP_ENV?:string;PINO_BO_CORE:BoAccessCoreBinding};
const uuid="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const route=new RegExp("^/api/bo/workforce/timekeeping/("+uuid+")/photo/("+uuid+")/media$");
const id=new RegExp("^"+uuid+"$");
const headers={"cache-control":"private, no-store, no-transform","x-content-type-options":"nosniff","cross-origin-resource-policy":"same-origin"};
function fail(status:number){return Response.json({error:{code:status===401?"IDENTITY_AUTHENTICATION_FAILED":status===403?"ACCESS_PERMISSION_DENIED":"PHOTO_EVIDENCE_UNAVAILABLE"}},{status,headers});}
/** Private unmounted BFF; Core independently enforces dedicated media authority and audit. */
export async function handleBoTimekeepingPhoto(request:Request,env:Env):Promise<Response>{
 try{
  const url=new URL(request.url),match=route.exec(url.pathname);
  if(env.APP_ENV!=="staging"||url.origin!=="https://"+BO_STAGING_HOSTNAME||!match)return fail(404);
  if(request.method!=="GET")return fail(405);
  const phase=url.searchParams.get("phase");
  if(url.searchParams.getAll("centerId").length!==1||url.searchParams.getAll("phase").length>1||[...url.searchParams.keys()].some(k=>k!=="centerId"&&k!=="phase"))return fail(400);
  if(phase!==null&&phase!=="CHECK_IN"&&phase!=="CHECK_OUT")return fail(400);
  const centerId=url.searchParams.get("centerId");if(!centerId||!id.test(centerId))return fail(400);
  const origin=request.headers.get("origin"),site=request.headers.get("sec-fetch-site");
  if((origin!==null&&origin!==url.origin)||(site!==null&&site!=="same-origin"&&site!=="none")||request.headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))return fail(403);
  const credential=await teamCredential(request,env,"BO");
  if(credential.kind!=="password")return fail(403);
  const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"GET",path:url.pathname.slice("/api/bo/".length)+(phase===null?"":"?phase="+phase),resource:{centerId}},credential);
  if(result.status!==200)return fail([400,401,403,404,405,409,503].includes(result.status)?result.status:502);
  const data=(result.body as {data?:{sessionId?:unknown;mimeType?:unknown;byteSize?:unknown;bytesBase64?:unknown}}|null)?.data;
  if(!data||data.sessionId!==match[1]||!(data.mimeType==="image/jpeg"||data.mimeType==="image/webp")||typeof data.byteSize!=="number"||!Number.isSafeInteger(data.byteSize)||data.byteSize<128||data.byteSize>358400||typeof data.bytesBase64!=="string"||data.bytesBase64.length!==4*Math.ceil(data.byteSize/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(data.bytesBase64))return fail(502);
  const decoded=atob(data.bytesBase64);if(decoded.length!==data.byteSize||btoa(decoded)!==data.bytesBase64)return fail(502);
  const bytes=Uint8Array.from(decoded,c=>c.charCodeAt(0));
  const jpeg=data.mimeType==="image/jpeg"&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217;
  const webp=data.mimeType==="image/webp"&&String.fromCharCode(...bytes.subarray(0,4))==="RIFF"&&String.fromCharCode(...bytes.subarray(8,12))==="WEBP";
  if(!jpeg&&!webp)return fail(502);
  return new Response(bytes,{status:200,headers:{...headers,"content-type":data.mimeType,"content-length":String(bytes.length),"content-disposition":"inline","x-request-id":result.requestId}});
 }catch(e){return fail(e instanceof TeamAuthError?e.status:502);}
}
