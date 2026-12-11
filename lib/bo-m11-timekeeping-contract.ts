/** PAP-2706 / PAP-670: retain the existing production BO Timekeeping read/write contract. */
import type {BoContext,BoTimekeepingPage} from "./bo-model";
export const M11_TIMEKEEPING_PAGE="/bo/workforce/timekeeping";
const id=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
export function m11TimekeepingDate(v:unknown):v is string{return typeof v==="string"&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;}
export function m11TimekeepingPage(p:string,q:URLSearchParams){
 if(p!==M11_TIMEKEEPING_PAGE)return null;
 const allowed=["centerId","f_center","f_mode","f_from","f_to","f_staff","f_status","page","size"];
 for(const k of q.keys())if(!allowed.includes(k)||q.getAll(k).length!==1)return null;
 const center=q.get("centerId"),old=q.get("f_center"),staff=q.get("f_staff"),mode=q.get("f_mode"),status=q.get("f_status"),page=q.get("page"),size=q.get("size");
 if(center!==null&&!id(center)||old!==null&&!id(old)||center!==null&&old!==null&&center!==old||staff!==null&&!id(staff)||mode!==null&&!["today","history","attention"].includes(mode)||status!==null&&!["OPEN","CLOSED"].includes(status)||size!==null&&!["25","50","100"].includes(size)||page!==null&&(!/^[1-9][0-9]{0,5}$/.test(page)||Number(page)>40001))return null;
 for(const k of ["f_from","f_to"])if(q.has(k)&&!m11TimekeepingDate(q.get(k)))return null;
 return {path:M11_TIMEKEEPING_PAGE,centerId:center??old};
}
export function m11TimekeepingHref(q:URLSearchParams,centerId:string,reset=false){
 if(!id(centerId))throw Error("Invalid Timekeeping Center");
 const next=new URLSearchParams(q);next.delete("f_center");next.set("centerId",centerId);
 if(reset){next.delete("f_staff");next.delete("page");}
 if(!m11TimekeepingPage(M11_TIMEKEEPING_PAGE,next))throw Error("Invalid Timekeeping navigation");
 return M11_TIMEKEEPING_PAGE+"?"+next.toString();
}
export type M11TimekeepingScope={actorId:string;centerId:string;canCorrect:boolean};
export function assertM11TimekeepingAuthority(context:BoContext,scope:M11TimekeepingScope,centers:readonly {id:string}[],write=false){
 if(context.surface!=="BO"||context.entitled!==true||context.userId!==scope.actorId||!context.staffMemberId||!Array.isArray(context.permissionKeys)||!context.permissionKeys.includes("team.bo.access")||!context.permissionKeys.includes("staff.timekeeping.view")||!Array.isArray(centers)||centers.filter(c=>c?.id===scope.centerId).length!==1||write&&(!scope.canCorrect||!context.permissionKeys.includes("staff.timekeeping.correct")))throw Error("Timekeeping authority changed");
}
export function verifyM11TimekeepingPage(data:BoTimekeepingPage,scope:M11TimekeepingScope,query:{centerId:string;workDate?:string;startDate?:string;endDate?:string;staffMemberId?:string;status?:string;limit?:number}){
 const start=query.workDate??query.startDate,end=query.workDate??query.endDate;
 if(query.centerId!==scope.centerId||!m11TimekeepingDate(start)||!m11TimekeepingDate(end)||end<start||Date.parse(end)-Date.parse(start)>30*86400000||!Array.isArray(data?.data)||data.data.length>(query.limit??100)||!data.summary||[data.summary.totalSessions,data.summary.openSessions,data.summary.closedSessions].some(n=>!Number.isSafeInteger(n)||n<0)||data.summary.totalSessions!==data.summary.openSessions+data.summary.closedSessions||data.summary.totalSessions<data.data.length||new Set(data.data.map(r=>r?.id)).size!==data.data.length||data.data.some(r=>!r||!id(r.id)||r.centerId!==scope.centerId||!m11TimekeepingDate(r.workDate)||r.workDate<start||r.workDate>end||!id(r.staff?.id)||typeof r.staff.displayLabel!=="string"||!["OPEN","CLOSED"].includes(r.status)||query.status&&r.status!==query.status||query.staffMemberId&&r.staff.id!==query.staffMemberId||!r.recorded||!r.effective||!Array.isArray(r.anomalyFlags)))throw Error("Timekeeping read scope mismatch");
 return data;
}
