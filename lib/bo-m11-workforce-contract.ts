/** PAP-2706 / PAP-1125 / PAP-1111 / PAP-1970: exact native BO page/read apertures.
 * No Stage fixture admission. Existing Core owns all permissions, records and durable writes. */
import {nativePayrollModule,isNativePayrollApi,isNativePayrollNamespace} from "./bo-native-payroll-route";
import {M11_PAYROLL_PERIOD_PAGE,m11PayrollPeriodPage,m11PayrollPeriodReadApi,targetsM11PayrollPeriodRead} from "./bo-m11-payroll-period-contract";
import {m11DirectoryModule,m11DirectoryPage,m11DirectoryReadApi,targetsM11Directory} from "./bo-m11-directory-contract";
import {m11SchoolModule,m11SchoolPage,targetsM11School} from "./bo-m11-school-contract";
import {M11_STAFF_PAGE,m11StaffPage,targetsM11StaffPage} from "./bo-m11-staff-contract";
import {M11_TIMEKEEPING_PAGE,m11TimekeepingPage} from "./bo-m11-timekeeping-contract";
import {M11_DIARY_PAGE,m11DiaryPage,targetsM11DiaryApi} from "./bo-m11-diary-contract";
import {M11_MISSION_PAGE,m11MissionPage} from "./bo-m11-mission-contract";
import {M11_PASS_PAGE,m11PassPage,M11_PASS_PERMISSION} from "./bo-m11-pass-contract";
import {M11_OPENING_PAGE,M11_OPENING_VIEW,m11OpeningTarget,m11OpeningPage} from "./bo-m11-opening-contract";
export const M11_WORKFORCE_NOTE_API="/api/bo/workforce/planning/assignment/note";
const workforce=["workforce-shift-plans","workforce-availability","workforce-assignments"] as const;
const UUID="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const id=(v:unknown):v is string=>typeof v==="string"&&new RegExp("^"+UUID+"$").test(v);
export function m11WorkforceModule(path:string){return workforce.find(k=>path==="/bo/"+k)??null;}
export function m11BoOperationsModule(path:string){return path===M11_OPENING_PAGE?"opening-evidence":path===M11_PASS_PAGE?"open-studio-passes":path===M11_MISSION_PAGE?"missions":path===M11_DIARY_PAGE?"classroom-diaries":path===M11_TIMEKEEPING_PAGE?"timekeeping":path===M11_STAFF_PAGE?"staffs":path===M11_PAYROLL_PERIOD_PAGE?"payroll-periods":m11SchoolModule(path)??m11DirectoryModule(path)??m11WorkforceModule(path)??nativePayrollModule(path);}
export function m11BoOperationsTarget(path:string){
 return m11OpeningTarget(path)||path===M11_PASS_PAGE||path.startsWith(M11_PASS_PAGE+"/")||path===M11_MISSION_PAGE||path.startsWith(M11_MISSION_PAGE+"/")||path===M11_DIARY_PAGE||path.startsWith(M11_DIARY_PAGE+"/")||targetsM11DiaryApi(path)||path===M11_TIMEKEEPING_PAGE||path.startsWith(M11_TIMEKEEPING_PAGE+"/")||targetsM11StaffPage(path)||targetsM11School(path)||targetsM11Directory(path)||path===M11_PAYROLL_PERIOD_PAGE||path.startsWith(M11_PAYROLL_PERIOD_PAGE+"/")||targetsM11PayrollPeriodRead(path)||workforce.some(k=>path==="/bo/"+k||path.startsWith("/bo/"+k+"/"))||isNativePayrollNamespace(path)||path===M11_WORKFORCE_NOTE_API||path.startsWith(M11_WORKFORCE_NOTE_API+"/");
}
export function m11BoOperationsPage(path:string,q:URLSearchParams){
 if(m11OpeningTarget(path))return m11OpeningPage(path,q);
 if(path===M11_PASS_PAGE)return m11PassPage(path,q);
 if(path===M11_MISSION_PAGE)return m11MissionPage(path,q);
 if(path===M11_DIARY_PAGE)return m11DiaryPage(path,q);
 if(path===M11_TIMEKEEPING_PAGE)return m11TimekeepingPage(path,q);
 if(path===M11_STAFF_PAGE)return m11StaffPage(path,q);
 if(path===M11_PAYROLL_PERIOD_PAGE)return m11PayrollPeriodPage(q);
 if(m11DirectoryModule(path))return m11DirectoryPage(path,q);
 if(m11SchoolModule(path))return m11SchoolPage(path,q);
 const key=m11BoOperationsModule(path);if(!key)return null;
 const selected=q.get("centerId");
 if(selected!==null&&!id(selected))return null;
 const workforceKey=m11WorkforceModule(path);
 const detail=path!=="/bo/"+key;
 const allowed=workforceKey?["centerId","record"]:detail?["centerId","tab"]:["centerId"];
 for(const k of q.keys())if(!allowed.includes(k)||q.getAll(k).length!==1)return null;
 if(workforceKey&&q.has("record")){
  const record=q.get("record")!;
  if(key==="workforce-shift-plans"){
   const parts=record.split(":");if(parts.length!==2||!parts.every(id)||selected!==null&&parts[0]!==selected)return null;
  }else if(!id(record))return null;
 }
 if(detail){
  const segments=path.split("/");
  if(!id(segments[3]))return null;
  const tab=q.get("tab");if(tab!==null&&!(key==="payroll-daily"?["detail","specialized","history"]:["detail","history"]).includes(tab))return null;
 }
 return {path:"/bo/"+key,centerId:selected};
}
const integer=(v:string|null,min:number,max:number)=>v===null||/^(0|[1-9][0-9]*)$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;
function day(v:string|null):v is string{if(v===null||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v;}
export function m11PayrollReadApi(url:URL,method:string){
 if(targetsM11PayrollPeriodRead(url.pathname))return m11PayrollPeriodReadApi(url,method);
 const p=url.pathname,q=url.searchParams;
 if(method!=="GET"||!isNativePayrollApi(p)||!id(q.get("centerId")))return null;
 const daily="/api/bo/workforce/payroll/daily",exception="/api/bo/workforce/payroll/read-only/extra-time/reviews";
 const isDaily=p===daily||p.startsWith(daily+"/"),base=isDaily?daily:exception,detail=p!==base;
 const key=isDaily?"payroll-daily":"payroll-exceptions";
 const keys=detail?["centerId"]:["centerId","startDate","endDate","limit","offset",isDaily?"staffMemberId":"status"];
 for(const k of q.keys())if(!keys.includes(k)||q.getAll(k).length!==1)return null;
 if(detail){const segments=p.slice(base.length+1).split("/");if(!id(segments[0])||(isDaily?(segments.length!==2||!day(segments[1])):segments.length!==1))return null;}
 else{
  const start=q.get("startDate"),end=q.get("endDate");if(!day(start)||!day(end)||end<start||Date.parse(end)-Date.parse(start)>(isDaily?30:90)*86400000)return null;
  if(!integer(q.get("limit"),1,100)||!integer(q.get("offset"),0,1000000))return null;
  if(isDaily&&q.has("staffMemberId")&&!id(q.get("staffMemberId")))return null;
  if(!isDaily&&q.has("status")&&!["PENDING","APPROVED","REJECTED","WITHDRAWN"].includes(q.get("status")!))return null;
 }
 return {path:"/bo/"+key,centerId:q.get("centerId")!,permission:isDaily?"payroll.daily.view":"payroll.extra_time.review.view"};
}
export function m11WorkforceNoteRequest(request:Request){
 const u=new URL(request.url),key=request.headers.get("idempotency-key")??"";
 return u.pathname===M11_WORKFORCE_NOTE_API&&!u.search&&request.method==="POST"&&request.headers.get("origin")===u.origin&&key.trim().length>=8&&key.length<=200&&/^[A-Za-z0-9._:-]+$/.test(key)&&/^application[/]json(?:;|$)/i.test(request.headers.get("content-type")??"");
}
export function validM11WorkforceNoteBody(raw:unknown){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return false;
 const v=raw as Record<string,unknown>;
 return Object.keys(v).length===3&&id(v.assignmentId)&&typeof v.expectedUpdatedAt==="string"&&v.expectedUpdatedAt.length<=40&&Number.isFinite(Date.parse(v.expectedUpdatedAt))&&Object.hasOwn(v,"note")&&(v.note===null||typeof v.note==="string"&&v.note.length<=500);
}
export function m11BoOperationsPermission(path:string){
 const moduleKey=m11BoOperationsModule(path);
 return moduleKey==="opening-evidence"?M11_OPENING_VIEW:moduleKey==="open-studio-passes"?M11_PASS_PERMISSION:moduleKey==="missions"?"student.mission_assignment.view":moduleKey==="classroom-diaries"?"session.roster.view":moduleKey==="timekeeping"?"staff.timekeeping.view":moduleKey==="staffs"?"staff.record.view":moduleKey==="running-classes"||moduleKey==="enrollments"?"membership.subscription.view":moduleKey==="bills"?"billing.view":moduleKey==="afterschool-accounts"?"identity.parent_directory.view":moduleKey==="mytime-workshops"?"learning.mytime_workshop.bo_view":moduleKey==="payroll-periods"?"payroll.period.view":moduleKey==="payroll-daily"?"payroll.daily.view":moduleKey==="payroll-exceptions"?"payroll.extra_time.review.view":moduleKey?"workforce.plan.view":null;
}
