import type {Assignment,TimekeepingSession} from "./workforce-api";
import {createExtraTimePayload,ExtraTimeApiError,formatVietnamTime,type EligibleTimeWindow,type OwnExtraTimeRequest} from "./tos-payroll-extra-time-api";

export type OvertimePart={label:"Trước ca"|"Sau ca";start:string;end:string;window:EligibleTimeWindow};
export type OvertimeEligibility={parts:OvertimePart[];reason:string};
const denied=(reason:string):OvertimeEligibility=>({parts:[],reason});
const minute=60000;
const localDateTime=(day:string,clock:string)=>Date.parse(day+"T"+clock+":00+07:00");
const validClock=(value:string)=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
function asLocalClock(day:string,value:string):string|null{
 const s=value.slice(0,5);
 if(validClock(s)&&(/^\d{2}:\d{2}(?::00)?$/.test(value)))return s;
 if(value.startsWith(day+"T")&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::00)?$/.test(value)){const t=value.slice(11,16);return validClock(t)?t:null}
 return null;
}
function shiftBounds(row:TimekeepingSession,assignments:readonly Assignment[]):[string,string]|null{
 const summary=row.assignmentSummary;
 if(!summary)return null;
 if(summary.coverageMode==="FULL_SHIFT"){
  const s=asLocalClock(row.workDate,summary.startLocalTime),e=asLocalClock(row.workDate,summary.endLocalTime);
  return s&&e&&s<e?[s,e]:null;
 }
 // Historic CLASSROOM_TIME/CUSTOM_RANGE cannot safely fall back to the template.
 const matched=assignments.find(a=>a.id===row.assignmentId&&a.centerId===row.centerId&&a.workDate===row.workDate&&a.status==="ACTIVE");
 if(!matched||matched.coverageMode!==summary.coverageMode)return null;
 const work=matched.effectiveWork;
 if(work){
  if(work.reconciliationRequired||work.assignmentId!==matched.id||!work.windows.length)return null;
  const windows=work.windows.map(w=>[asLocalClock(row.workDate,w.startsLocal),asLocalClock(row.workDate,w.endsLocal)] as const);
  if(windows.some(([s,e])=>!s||!e||s>=e))return null;
  const starts=windows.map(w=>w[0]!).sort(),ends=windows.map(w=>w[1]!).sort();
  return [starts[0]!,ends[ends.length-1]!];
 }
 if(matched.coverageMode==="CUSTOM_RANGE"&&matched.effectiveStartLocal&&matched.effectiveEndLocal){
  const s=asLocalClock(row.workDate,matched.effectiveStartLocal),e=asLocalClock(row.workDate,matched.effectiveEndLocal);
  if(s&&e&&s<e)return [s,e];
 }
 return null;
}
export function overtimeEligibility(row:TimekeepingSession,rows:readonly TimekeepingSession[],assignments:readonly Assignment[],centerId:string):OvertimeEligibility{
 if(row.centerId!==centerId)return denied("Không đúng cơ sở được phép.");
 if(row.status!=="CLOSED"||!row.effective?.checkOutAt)return denied("Ca chưa kết thúc. Chấm công ra trước khi yêu cầu.");
 if(!row.assignmentId||!row.assignmentSummary)return denied("Chưa có phân công hợp lệ. Vui lòng dùng đối soát giờ công.");
 if(!["READY","OUTSIDE_SHIFT_WINDOW"].includes(row.payroll?.status??""))return denied("Giờ phân công đang chờ đối soát hoặc đồng bộ.");
 if(!rows.some(r=>r.id===row.id&&r.centerId===centerId&&r.assignmentId===row.assignmentId&&r.workDate===row.workDate)||rows.filter(r=>r.centerId===centerId&&r.assignmentId===row.assignmentId&&r.workDate===row.workDate).length!==1)return denied("Có nhiều bản ghi cùng ca; chưa thể gắn yêu cầu vào đúng bản ghi.");
 const bounds=shiftBounds(row,assignments);if(!bounds)return denied("Chưa xác minh được khung phân công hiệu lực.");
 const [s,e]=bounds;
 const rawIn=Date.parse(row.effective.checkInAt),rawOut=Date.parse(row.effective.checkOutAt),start=localDateTime(row.workDate,s),end=localDateTime(row.workDate,e),dayStart=localDateTime(row.workDate,"00:00");
 if(![rawIn,rawOut,start,end,dayStart].every(Number.isFinite)||rawOut<=rawIn||!(typeof row.effective.durationSeconds==="number"&&row.effective.durationSeconds>0))return denied("Chưa xác minh được thời gian chấm công hiệu lực.");
 const first=Math.max(dayStart,Math.ceil(rawIn/minute)*minute),last=Math.min(dayStart+1439*minute,Math.floor(rawOut/minute)*minute);
 const intervals:[OvertimePart["label"],number,number][]=[["Trước ca",first,Math.min(last,start)],["Sau ca",Math.max(first,end),last]];
 const parts=intervals.filter(([,a,b])=>a<b).map(([label,a,b])=>({label,start:formatVietnamTime(new Date(a).toISOString()),end:formatVietnamTime(new Date(b).toISOString()),window:{key:row.id,centerId,assignmentId:row.assignmentId!,workDate:row.workDate,label,checkInAt:new Date(a).toISOString(),checkOutAt:new Date(b).toISOString()}}));
 return {parts,reason:parts.length?"":"Không có thời gian ngoài phân công."};
}
export function ownCardRequests(row:TimekeepingSession,rows:readonly TimekeepingSession[],requests:readonly OwnExtraTimeRequest[]){
 if(!row.assignmentId||!rows.some(r=>r.id===row.id&&r.centerId===row.centerId&&r.assignmentId===row.assignmentId&&r.workDate===row.workDate)||rows.filter(r=>r.centerId===row.centerId&&r.assignmentId===row.assignmentId&&r.workDate===row.workDate).length!==1)return [];
 return requests.filter(r=>r.centerId===row.centerId&&r.assignmentId===row.assignmentId&&r.workDate===row.workDate);
}
export function buildCardOvertimePayload(part:OvertimePart|undefined,centerId:string,start:string,end:string,reason:string,requests:readonly OwnExtraTimeRequest[]){
 const payload=createExtraTimePayload(part?.window,centerId,start,end,reason);
 const a=Date.parse(payload.startAt),b=Date.parse(payload.endAt);
 // The current D1 guard reserves the original interval for every non-withdrawn
 // request, even after a decision, across assignments in the same staff/center/day.
 const overlap=requests.find(r=>r.centerId===centerId&&r.workDate===payload.workDate&&r.status!=="WITHDRAWN"&&a<Date.parse(r.endAt)&&b>Date.parse(r.startAt));
 if(overlap)throw Error(overlap.status==="REJECTED"?"Khoảng này đã có yêu cầu bị từ chối; hiện không thể gửi lại khoảng trùng.":"Khoảng này trùng với yêu cầu đã gửi.");
 return payload;
}
export function overtimeStatus(r:OwnExtraTimeRequest){
 if(r.status==="APPROVED"&&r.review?.approvedStartAt&&r.review.approvedEndAt&&(Date.parse(r.review.approvedStartAt)!==Date.parse(r.startAt)||Date.parse(r.review.approvedEndAt)!==Date.parse(r.endAt)))return "Duyệt một phần";
 return {PENDING:"Chờ duyệt",APPROVED:"Đã duyệt",REJECTED:"Từ chối",WITHDRAWN:"Đã rút"}[r.status];
}

export function overtimeSubmitError(error:unknown):string{
 if(!(error instanceof ExtraTimeApiError))return error instanceof Error?error.message:"Không thể gửi yêu cầu. Vui lòng thử lại.";
 const detail=error.code+" "+error.message;
 if(detail.includes("FINALIZED_LOCK"))return "Ngày công đã được chốt; không thể gửi thêm yêu cầu.";
 if(detail.includes("ALREADY_PAID_STANDARD"))return "Khoảng yêu cầu lấn vào giờ phân công. Vui lòng chọn lại khoảng ngoài ca.";
 if(detail.includes("OVERLAP"))return "Khoảng này trùng với yêu cầu đã ghi nhận. Vui lòng tải lại lịch sử.";
 if(detail.includes("SOURCE_CHANGED")||detail.includes("SOURCE_NOT_ELIGIBLE")||detail.includes("OUTSIDE_TIMEKEEPING")||detail.includes("SHIFT_MISMATCH"))return "Giờ phân công hoặc chấm công đã thay đổi. Vui lòng tải lại và kiểm tra.";
 if(error.status===401||error.status===403)return "Phiên đăng nhập hoặc quyền yêu cầu thêm giờ không hợp lệ.";
 if(error.status===409)return "Không thể xác nhận yêu cầu với dữ liệu hiện tại. Vui lòng tải lại lịch sử.";
 if(error.status===400)return "Thông tin yêu cầu không hợp lệ. Vui lòng kiểm tra thời gian và lý do.";
 return "Không thể gửi yêu cầu lúc này. Vui lòng thử lại.";
}