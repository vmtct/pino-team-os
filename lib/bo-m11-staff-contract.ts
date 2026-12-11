/** PAP-2706/PAP-1536: native Staff directory + explicitly revealed scoped compensation. */
import type {BoStaffCompensationEntry} from "./bo-model";
import {verifiedCompensationRows} from "./bo-payroll-income-read";
export const M11_STAFF_MARKER="x-pino-m11-staff-directory",M11_STAFF_VERSION="v1";
export const M11_STAFF_PAGE="/bo/workforce/staffs",M11_STAFF_LIST="/api/bo/workforce/staff-records";
const UUID="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const id=(v:string|null)=>v!==null&&new RegExp("^"+UUID+"$").test(v);
const compensation=new RegExp("^"+M11_STAFF_LIST+"/("+UUID+")/private/compensation$");
export function targetsM11StaffPage(p:string){return p===M11_STAFF_PAGE||p.startsWith(M11_STAFF_PAGE+"/");}
export function targetsM11StaffScopedRead(u:URL,h:Headers,p=u.pathname){return h.has(M11_STAFF_MARKER)&&(p===M11_STAFF_LIST||p.startsWith(M11_STAFF_LIST+"/"));}
export function m11StaffPage(p:string,q:URLSearchParams){
 if(p!==M11_STAFF_PAGE)return null;
 for(const k of q.keys())if(!["centerId","view","record","surface"].includes(k)||q.getAll(k).length!==1)return null;
 const c=q.get("centerId"),r=q.get("record"),v=q.get("view"),s=q.get("surface");
 if(c!==null&&!id(c)||r!==null&&!id(r)||v!==null&&!["all","register","active","deactivated"].includes(v)||s!==null&&(s!=="detail"||r===null)||v==="register"&&(r!==null||s!==null))return null;
 return {path:M11_STAFF_PAGE,centerId:c};
}
export function m11StaffReadApi(u:URL,method:string,selected?:string){
 const p=u.pathname,q=u.searchParams,c=q.get("centerId"),match=compensation.exec(p);
 if(method!=="GET"||q.size!==1||!id(c)||selected!==undefined&&c!==selected||p!==M11_STAFF_LIST&&!match)return null;
 return {path:M11_STAFF_PAGE,centerId:c!,staffMemberId:match?.[1]??null,permission:match?"staff.record.private.view":"staff.record.view"};
}

const rateFields=["amountMinor","currency","effectiveFrom","id","note","periodUntilExclusive","staffMemberId","state","updatedAt","version"].sort().join(",");
const date=(s:unknown)=>typeof s==="string"&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
export function verifyM11StaffCompensation(raw:unknown,staffMemberId:string){
 const rows=verifiedCompensationRows(raw as BoStaffCompensationEntry[],staffMemberId);
 if(rows.length>10000||rows.some(r=>Object.keys(r).sort().join(",")!==rateFields||!id(r.id)||!date(r.effectiveFrom)||r.periodUntilExclusive!==null&&(!date(r.periodUntilExclusive)||r.periodUntilExclusive<=r.effectiveFrom)||!Number.isSafeInteger(r.version)||r.version<1||typeof r.updatedAt!=="string"||!Number.isFinite(Date.parse(r.updatedAt))||r.note!==null&&(typeof r.note!=="string"||r.note.length>500)))throw Error("Invalid private compensation projection");
 return rows;
}
