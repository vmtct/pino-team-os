import {callBoAccessCoreWithCredential,type BoAccessCoreBinding} from "./bo-core";
import {teamCredential,TeamAuthError,type TeamAccessEnv} from "./team-auth";
import {BO_STAGING_HOSTNAME} from "./host-boundary";
import {decodeEvidenceList} from "./bo-timekeeping-evidence-runtime";
type Env=TeamAccessEnv&{APP_ENV?:string;PINO_BO_CORE:BoAccessCoreBinding};
const path="/api/bo/workforce/timekeeping/photo-evidence",corePath="workforce/timekeeping/photo-evidence";
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const keys=new Set(["centerId","workDate","startDate","endDate","staffMemberId","status","limit","offset","cursor"]);
const headers={"cache-control":"private, no-store, no-transform","x-content-type-options":"nosniff","cross-origin-resource-policy":"same-origin"};
function fail(status:number){return Response.json({error:{code:status===401?"IDENTITY_AUTHENTICATION_FAILED":status===403?"ACCESS_PERMISSION_DENIED":"EVIDENCE_LIST_UNAVAILABLE"}},{status,headers});}
function validDate(s:string){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;}
function integer(s:string,min:number,max:number){return /^(0|[1-9][0-9]{0,6})$/.test(s)&&Number(s)>=min&&Number(s)<=max;}
/** Unmounted BFF; the dedicated Core evidence reader remains authoritative. */
export async function handleBoTimekeepingEvidenceList(request:Request,env:Env):Promise<Response>{
 try{
  const url=new URL(request.url);
  if(env.APP_ENV!=="staging"||url.origin!=="https://"+BO_STAGING_HOSTNAME||url.pathname!==path)return fail(404);
  if(request.method!=="GET")return fail(405);
  if(url.search.length>2048)return fail(400);
  const q=url.searchParams;
  for(const k of q.keys())if(!keys.has(k)||q.getAll(k).length!==1||!q.get(k))return fail(400);
  const centerId=q.get("centerId"),staffId=q.get("staffMemberId"),status=q.get("status"),workDate=q.get("workDate"),start=q.get("startDate"),end=q.get("endDate"),offset=q.get("offset"),cursor=q.get("cursor"),limit=q.get("limit")??"25";
  if(!centerId||!id.test(centerId)||(staffId!==null&&!id.test(staffId))||(status!==null&&status!=="OPEN"&&status!=="CLOSED")||!integer(limit,1,25)||(offset!==null&&!integer(offset,0,1000000))||(cursor!==null&&(offset!==null||cursor.length>512||!/^[A-Za-z0-9_-]+$/.test(cursor))))return fail(400);
  if(workDate?(!validDate(workDate)||start!==null||end!==null):(!start||!end||!validDate(start)||!validDate(end)||start>end))return fail(400);
  const origin=request.headers.get("origin"),site=request.headers.get("sec-fetch-site");
  if((origin!==null&&origin!==url.origin)||(site!==null&&site!=="same-origin"&&site!=="none")||request.headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))return fail(403);
  const credential=await teamCredential(request,env,"BO");
  if(credential.kind!=="password")return fail(403);
  const forwarded=new URLSearchParams(q);forwarded.delete("centerId");forwarded.set("limit",limit);
  const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"GET",path:corePath+"?"+forwarded.toString(),resource:{centerId}},credential);
  if(result.status!==200)return fail([400,401,403,404,409,503].includes(result.status)?result.status:502);
  const page=decodeEvidenceList(result.body,centerId,Number(limit));
  if(page.rows.some(r=>(staffId!==null&&r.staffId!==staffId)||(workDate?r.workDate!==workDate:r.workDate<start!||r.workDate>end!)||(status!==null&&(r.recorded.checkOutAt===null?"OPEN":"CLOSED")!==status)))return fail(502);
  return Response.json({data:page},{status:200,headers});
 }catch(e){return fail(e instanceof TeamAuthError?e.status:502);}
}
