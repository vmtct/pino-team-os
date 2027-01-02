import {formatPayrollVnd,type OwnIncomePeriod,type OwnDailyIncomeRow} from "./tos-own-income-api";
import type {Assignment,TimekeepingSession} from "./workforce-api";
/** PAP-2429: actual timekeeping duration, never substituted with payable payroll minutes. */
export function effectiveHistorySeconds(row:TimekeepingSession):number|null{
 const seconds=row.effective?.durationSeconds;
 return row.status==="CLOSED"&&typeof seconds==="number"&&Number.isFinite(seconds)&&seconds>0?seconds:null;
}
export function monthToDateHistory(rows:TimekeepingSession[]|null,localDate:string){
 if(rows===null)return {rows:null,seconds:null};
 const selected=rows.filter(row=>row.workDate>=localDate.slice(0,8)+"01"&&row.workDate<=localDate);
 const durations=selected.map(effectiveHistorySeconds);
 return {rows:selected,seconds:durations.some(value=>value===null)?null:durations.reduce<number>((total,value)=>total+(value??0),0)};
}
export function formatHistoryHours(seconds:number|null){
 return seconds===null?"—":new Intl.NumberFormat("vi-VN",{maximumFractionDigits:2}).format(seconds/3600)+" giờ";
}
/** PAP-3179: duration format `3g 30p` aligned with 15-minute payroll rounding steps. */
export function formatDurationMinutesVi(minutes:number|null|undefined):string{
 if(typeof minutes!=="number"||!Number.isFinite(minutes)||minutes<0)return "—";
 const total=Math.round(minutes);
 const h=Math.floor(total/60),m=total%60;
 return `${h}g ${String(m).padStart(2,"0")}p`;
}
const vnClockFormatter=new Intl.DateTimeFormat("vi-VN",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Asia/Ho_Chi_Minh"});
const vnWeekdayLabels=["CN","T2","T3","T4","T5","T6","T7"] as const;
export function formatVnTime(iso:string|null|undefined):string|null{
 if(!iso)return null;
 const ms=Date.parse(iso);
 if(!Number.isFinite(ms))return null;
 const parts=vnClockFormatter.formatToParts(new Date(ms));
 const hour=parts.find(p=>p.type==="hour")?.value,minute=parts.find(p=>p.type==="minute")?.value;
 return hour&&minute?`${hour==="24"?"00":hour}:${minute}`:null;
}
export function formatVnWorkDate(workDate:string):string{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(workDate))return workDate;
 const d=new Date(workDate+"T12:00:00Z");
 if(!Number.isFinite(d.getTime()))return workDate;
 return `${vnWeekdayLabels[d.getUTCDay()]}, ${workDate.slice(8,10)}/${workDate.slice(5,7)}`;
}
const coverageLabels={FULL_SHIFT:null,CLASSROOM_TIME:"Theo giờ lớp",CUSTOM_RANGE:"Khung tùy chỉnh"} as const;
const payableStatusLabels={
 READY:"Đã chốt tính công",
 OPEN:"Đang trong ca",
 PENDING_RECONCILIATION:"Chờ đối soát",
 UNSCHEDULED:"Ngoài lịch",
 OUTSIDE_SHIFT_WINDOW:"Ngoài khung ca",
 UNAVAILABLE:"Chờ đồng bộ",
} as const;
/** PAP-3259: month-range helpers for the 3-item Giờ công month picker. */
export function previousMonthKey(monthKey:string):string{
 if(!/^\d{4}-\d{2}$/.test(monthKey))throw new Error("Invalid month key");
 const year=Number(monthKey.slice(0,4)),month=Number(monthKey.slice(5,7));
 if(month<1||month>12)throw new Error("Invalid month key");
 const prevYear=month===1?year-1:year,prevMonth=month===1?12:month-1;
 return `${String(prevYear).padStart(4,"0")}-${String(prevMonth).padStart(2,"0")}`;
}
export function shiftMonthRange(monthKey:string,localDate:string){
 const currentMonth=localDate.slice(0,7);
 const safeKey=/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)&&monthKey<=currentMonth?monthKey:currentMonth;
 const year=Number(safeKey.slice(0,4)),month=Number(safeKey.slice(5,7));
 const lastDay=new Date(Date.UTC(year,month,0)).getUTCDate();
 const startDate=`${safeKey}-01`;
 const endDate=safeKey===currentMonth?localDate:`${safeKey}-${String(lastDay).padStart(2,"0")}`;
 const label=`Tháng ${String(month).padStart(2,"0")}/${year}`;
 return {monthKey:safeKey,startDate,endDate,label,isCurrent:safeKey===currentMonth};
}
export function monthHoursSummary(rows:TimekeepingSession[]|null,monthKey:string,localDate:string){
 const range=shiftMonthRange(monthKey,localDate);
 if(rows===null)return {rows:null,actualMinutes:null,payableMinutes:null,readyCount:0,openCount:0,pendingCount:0,hasPayableGap:false,range};
 const selected=rows.filter(row=>row.workDate>=range.startDate&&row.workDate<=range.endDate);
 let actualSum=0,hasActualGap=false,payableSum=0,readyCount=0,openCount=0,pendingCount=0,hasPayableGap=false;
 for(const row of selected){
  const secs=effectiveHistorySeconds(row);
  if(secs===null)hasActualGap=true;else actualSum+=secs/60;
  if(row.status==="OPEN"){openCount++;hasPayableGap=true;continue}
  const p=row.payroll;
  if(p?.status==="READY"&&typeof p.payableMinutes==="number"&&Number.isFinite(p.payableMinutes)&&p.payableMinutes>=0){
   readyCount++;payableSum+=p.payableMinutes;
  }else if(p?.status==="PENDING_RECONCILIATION"||p?.status==="UNSCHEDULED"||p?.status==="OUTSIDE_SHIFT_WINDOW"){
   pendingCount++;hasPayableGap=true;
  }else{
   hasPayableGap=true;
  }
 }
 return {
  rows:selected,
  actualMinutes:hasActualGap&&selected.length>0&&actualSum===0?null:Math.round(actualSum),
  payableMinutes:readyCount>0||(!hasPayableGap&&selected.length===0)?Math.round(payableSum):null,
  readyCount,
  openCount,
  pendingCount,
  hasPayableGap,
  range,
 };
}
export function monthToDateHoursSummary(rows:TimekeepingSession[]|null,localDate:string){
 return monthHoursSummary(rows,localDate.slice(0,7),localDate);
}
export function buildHoursSessionCard(row:TimekeepingSession,assignments:readonly Assignment[]){
 const matched=row.assignmentId?assignments.find(a=>a.id===row.assignmentId):undefined;
 const summary=row.assignmentSummary??null;
 const isUnscheduled=!row.assignmentId||row.payroll?.status==="UNSCHEDULED";
 const shiftLabel=summary?.displayLabel??matched?.shift?.displayLabel??(isUnscheduled?"Ngoài lịch phân công":"Ca làm");
 const roleLabel=summary?.roleLabels?.length?summary.roleLabels.join(" · "):matched?shiftRoleLabel(matched):null;
 const coverageMode=summary?.coverageMode??matched?.coverageMode??"FULL_SHIFT";
 const coverageLabel=coverageLabels[coverageMode];
 const clockShort=(value:string|null|undefined)=>{if(!value)return null;const m=value.match(/(?:T|^)(\d{2}:\d{2})(?::\d{2})?/);return m?.[1]??null};
 const schedStart=clockShort(summary?.startLocalTime??matched?.effectiveStartLocal??matched?.shift?.startLocalTime);
 const schedEnd=clockShort(summary?.endLocalTime??matched?.effectiveEndLocal??matched?.shift?.endLocalTime);
 const scheduledRange=schedStart&&schedEnd?`${schedStart} – ${schedEnd}`:null;
 const effIn=formatVnTime(row.effective?.checkInAt??row.checkInAt)??"—";
 const effOut=row.status==="OPEN"?"Chưa check-out":formatVnTime(row.effective?.checkOutAt??row.checkOutAt)??"—";
 const rawIn=formatVnTime(row.checkInAt),rawOut=row.checkOutAt?formatVnTime(row.checkOutAt):"Chưa check-out";
 const showRaw=!!row.corrected&&rawIn&&(`${rawIn} – ${rawOut}`!==`${effIn} – ${effOut}`);
 const secs=effectiveHistorySeconds(row);
 const actualMinutes=secs===null?null:Math.round(secs/60);
 const payroll=row.payroll??null;
 const payableStatus=row.status==="OPEN"?"OPEN":payroll?.status??"UNAVAILABLE";
 const payIn=formatVnTime(payroll?.payableStartAt),payOut=formatVnTime(payroll?.payableEndAt);
 const payableRange=payableStatus==="READY"&&payIn&&payOut?`${payIn} – ${payOut}`:null;
 const payableMinutes=payableStatus==="READY"&&typeof payroll?.payableMinutes==="number"&&Number.isFinite(payroll.payableMinutes)?Math.round(payroll.payableMinutes):null;
 const adjustmentNote=typeof payroll?.adjustmentNote==="string"&&payroll.adjustmentNote.trim()?payroll.adjustmentNote.trim():null;
 const showActualDiff=payableMinutes!==null&&actualMinutes!==null&&Math.abs(payableMinutes-actualMinutes)>=1;
 return {
  dateLabel:formatVnWorkDate(row.workDate),
  shiftLabel,
  roleLabel:roleLabel&&roleLabel!=="Chưa có vai trò được phân công"?roleLabel:null,
  coverageLabel,
  isUnscheduled,
  scheduledRange,
  effectiveClockRange:`${effIn} – ${effOut}`,
  rawClockRange:showRaw?`${rawIn} – ${rawOut}`:null,
  actualMinutes,
  payableStatus,
  payableStatusLabel:payableStatusLabels[payableStatus],
  payableRange,
  payableMinutes,
  adjustmentNote,
  showActualDiff,
 };
}
/** Calendar-only arithmetic; localDate has already been resolved in the authorized center's timezone. */
export function shiftWeek(localDate:string){
 const date=new Date(localDate+"T12:00:00Z");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(localDate)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==localDate)throw new Error("Invalid center date");
 date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
 return Array.from({length:7},(_,i)=>{const day=new Date(date);day.setUTCDate(day.getUTCDate()+i);return {date:day.toISOString().slice(0,10),label:["T2","T3","T4","T5","T6","T7","CN"][i]}});
}
export function shiftWeekOffset(localDate:string,weeks:number){
 shiftWeek(localDate); // Validate the input before deriving an adjacent local calendar date.
 if(!Number.isInteger(weeks)||Math.abs(weeks)>52)throw new Error("Invalid week offset");
 const date=new Date(localDate+"T12:00:00Z");
 date.setUTCDate(date.getUTCDate()+weeks*7);
 return date.toISOString().slice(0,10);
}
export function activeScheduleAssignments(rows:Assignment[],selectedDate:string){
 return rows.filter(row=>row.workDate===selectedDate&&row.status==="ACTIVE");
}
/** PAP-3162: read-only note for the active assignment in the selected Center. */
export function assignmentManagerNote(row:Assignment,centerId:string):string|null{
 return row.centerId===centerId&&row.status==="ACTIVE"&&typeof row.note==="string"&&row.note.trim()?row.note:null;
}
export function assignmentHours(row:Assignment){
 const clock=(value:string|null|undefined)=>{if(!value)return null;const match=value.match(/(?:T|^)(\d{2}:\d{2})(?::\d{2})?/);return match?.[1]??null};
 const start=clock(row.effectiveStartLocal??row.shift?.startLocalTime),end=clock(row.effectiveEndLocal??row.shift?.endLocalTime);
 return start&&end?`${start}–${end}`:"Chưa xác định giờ ca";
}
export function formatIncome(minor:number|null|undefined){return formatPayrollVnd(minor)}
/** PAP-2824: the Staff current period is date-effective, not the first historical row. */
export function currentIncomePeriod(periods:readonly OwnIncomePeriod[]|null|undefined,localDate:string):OwnIncomePeriod|undefined{
 const eligible=periods?.filter(period=>["DRAFT","FINALIZED","PAID"].includes(period.status)&&period.startDate<=localDate&&localDate<=period.endDate)??[];
 // Periods must not overlap. Do not choose arbitrary money if the Core response is ambiguous.
 return eligible.length===1?eligible[0]:undefined;
}
/** PAP-2429: present the existing Core period breakdown without deriving or fabricating amounts. */
export function incomeBreakdown(period:OwnIncomePeriod|undefined){
 return [
  ["Tiền công cơ bản",period?.standardMinor],
  ["Làm thêm giờ",period?.extraTimeMinor],
  ["Điều chỉnh",period?.adjustmentsMinor],
 ] as const;
}
/** Server daily amounts are not period settlements; period adjustments stay in period totals. */
export function dailyIncomeStatus(day:OwnDailyIncomeRow){
 if(day.status==="PAID")return "Đã thanh toán";
 if(day.status==="FINALIZED")return "Đã quyết toán";
 if(day.status==="UNAVAILABLE")return "Chưa xác định";
 if(day.extraTimePending)return "Chờ duyệt làm thêm";
 const labels:Record<string,string>={READY:"Tạm tính",NO_ATTENDANCE:"Chưa chấm công",NO_ASSIGNMENT:"Chưa có ca",PENDING_CHECKOUT:"Chưa check-out",RATE_MISSING:"Chưa có rate",RECONCILIATION_REQUIRED:"Cần đối soát"};
 return labels[day.calculationStatus]??"Chưa xác định";
}
export function shiftRoleLabel(row:Assignment){
 const labels={FRONT_DESK:"Tiếp tân",TEACHER:"Giáo viên",TEACHING_ASSISTANT:"Trợ giảng",SHIFT_LEADER:"Trưởng ca"} as const;
 return [...new Set(row.roleAssignments?.map(role=>labels[role.roleType])??[])].join(" · ")||"Chưa có vai trò được phân công";
}

/** PAP-3263: compute strict pre/post-shift extra-time intervals outside effective assignment but inside effective closed attendance. */
export type ExtraTimeCandidateKind="BEFORE_SHIFT"|"AFTER_SHIFT";
export interface ExtraTimeCandidateInterval{
 kind:ExtraTimeCandidateKind;
 label:string;
 startAt:string;
 endAt:string;
 startTime:string;
 endTime:string;
 durationMinutes:number;
}
export interface ExtraTimeEligibilityResult{
 eligible:boolean;
 reason:string|null;
 intervals:ExtraTimeCandidateInterval[];
}
export function vnTimeToIso(workDate:string,hhmm:string):string|null{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(workDate)||!/^\d{2}:\d{2}$/.test(hhmm))return null;
 const ms=Date.parse(`${workDate}T${hhmm}:00+07:00`);
 return Number.isFinite(ms)?new Date(ms).toISOString():null;
}
export function extraTimeStatusMeta(req:{status:"PENDING"|"WITHDRAWN"|"APPROVED"|"REJECTED";startAt:string;endAt:string;review?:{approvedStartAt:string|null;approvedEndAt:string|null;reason:string}|null}){
 if(req.status==="PENDING")return {label:"Chờ duyệt",tone:"warning" as const,range:`${formatVnTime(req.startAt)??"—"} – ${formatVnTime(req.endAt)??"—"}`};
 if(req.status==="REJECTED")return {label:"Từ chối",tone:"muted" as const,range:`${formatVnTime(req.startAt)??"—"} – ${formatVnTime(req.endAt)??"—"}`};
 if(req.status==="WITHDRAWN")return {label:"Đã rút",tone:"muted" as const,range:`${formatVnTime(req.startAt)??"—"} – ${formatVnTime(req.endAt)??"—"}`};
 const reqStart=Date.parse(req.startAt),reqEnd=Date.parse(req.endAt);
 const appStart=req.review?.approvedStartAt?Date.parse(req.review.approvedStartAt):reqStart;
 const appEnd=req.review?.approvedEndAt?Date.parse(req.review.approvedEndAt):reqEnd;
 const partial=Number.isFinite(appStart)&&Number.isFinite(appEnd)&&(appStart>reqStart+59_000||appEnd<reqEnd-59_000);
 return {
  label:partial?"Đã duyệt một phần":"Đã duyệt",
  tone:"success" as const,
  range:`${formatVnTime(new Date(appStart).toISOString())??"—"} – ${formatVnTime(new Date(appEnd).toISOString())??"—"}`,
 };
}
function subtractIntervals(base:{start:number;end:number},cuts:ReadonlyArray<{start:number;end:number}>){
 let segments=[{start:base.start,end:base.end}];
 for(const cut of cuts){
  const next:Array<{start:number;end:number}>=[];
  for(const seg of segments){
   if(cut.end<=seg.start||cut.start>=seg.end){next.push(seg);continue}
   if(cut.start>seg.start)next.push({start:seg.start,end:cut.start});
   if(cut.end<seg.end)next.push({start:cut.end,end:seg.end});
  }
  segments=next;
 }
 return segments.filter(s=>s.end-s.start>=60_000);
}
export function formatExtraTimeErrorVi(raw:string):string{
 const map:Record<string,string>={
  PAYROLL_EXTRA_ASSIGNMENT_INVALID:"Ca phân công đã bị hủy hoặc không còn hiệu lực. Vui lòng chờ quản lý đối soát trước khi yêu cầu tính thêm giờ.",
  PAYROLL_EXTRA_RECONCILIATION_REQUIRED:"Ca làm có thay đổi lịch phân công, cần quản lý đối soát trước khi yêu cầu tính thêm giờ.",
  PAYROLL_EXTRA_OVERLAPS_STANDARD_SHIFT:"Khoảng giờ bạn chọn đang lấn vào giờ ca phân công. Vui lòng chỉ chọn phần ngoài giờ ca.",
  PAYROLL_EXTRA_ALREADY_PAID_STANDARD:"Khoảng giờ này đã nằm trong giờ tính công chuẩn, không thể gửi thêm giờ.",
  PAYROLL_EXTRA_ATTENDANCE_MISSING:"Không tìm thấy bản ghi chấm công cho ca này.",
  PAYROLL_EXTRA_ATTENDANCE_OPEN:"Ca đang mở, cần check-out trước khi yêu cầu tính thêm giờ.",
  PAYROLL_EXTRA_OUTSIDE_ATTENDANCE:"Khoảng giờ yêu cầu phải nằm hoàn toàn trong giờ check-in/out thực tế.",
  PAYROLL_EXTRA_REQUEST_OVERLAP:"Khoảng giờ này bị trùng với một yêu cầu tính thêm giờ khác đang chờ duyệt hoặc đã duyệt.",
  PAYROLL_EXTRA_REQUEST_FINALIZED_LOCK:"Kỳ lương của ngày này đã được chốt, không thể gửi thêm yêu cầu.",
  PAYROLL_EXTRA_TIME_IDEMPOTENCY_MISMATCH:"Yêu cầu trùng mã gửi nhưng khác nội dung. Vui lòng đóng và thử lại.",
 };
 return map[raw.trim()]??raw;
}
export function computeExtraTimeEligibility(
 row:TimekeepingSession,
 assignments:readonly Assignment[],
 existingRequests:ReadonlyArray<{assignmentId:string;workDate:string;status:string;startAt:string;endAt:string}>=[],
):ExtraTimeEligibilityResult{
 if(row.status==="OPEN"||!row.checkOutAt){
  return {eligible:false,reason:"Ca đang mở, cần check-out trước khi yêu cầu tính thêm giờ.",intervals:[]};
 }
 if(!row.assignmentId){
  return {eligible:false,reason:"Phiên chấm công ngoài lịch phân công. Vui lòng dùng luồng đối soát hiện hữu.",intervals:[]};
 }
 if(row.payroll?.status==="PENDING_RECONCILIATION"){
  return {eligible:false,reason:"Ca phân công đã thay đổi hoặc bị hủy. Vui lòng chờ quản lý đối soát trước khi yêu cầu tính thêm giờ.",intervals:[]};
 }
 const matched=assignments.find(a=>a.id===row.assignmentId);
 const summary=row.assignmentSummary??null;
 const clockShort=(v:string|null|undefined)=>{if(!v)return null;const m=v.match(/(?:T|^)(\d{2}:\d{2})(?::\d{2})?/);return m?.[1]??null};
 const schedStartStr=clockShort(summary?.startLocalTime??matched?.effectiveStartLocal??matched?.shift?.startLocalTime);
 const schedEndStr=clockShort(summary?.endLocalTime??matched?.effectiveEndLocal??matched?.shift?.endLocalTime);
 if(!schedStartStr||!schedEndStr){
  return {eligible:false,reason:"Chưa xác định được khung giờ ca phân công để tính chênh lệch.",intervals:[]};
 }
 const schedStartMs=Date.parse(`${row.workDate}T${schedStartStr}:00+07:00`);
 const schedEndMs=Date.parse(`${row.workDate}T${schedEndStr}:00+07:00`);
 const attStartRaw=Date.parse(row.effective?.checkInAt??row.checkInAt);
 const attEndRaw=Date.parse(row.effective?.checkOutAt??row.checkOutAt);
 if(![schedStartMs,schedEndMs,attStartRaw,attEndRaw].every(Number.isFinite)||schedEndMs<=schedStartMs||attEndRaw<=attStartRaw){
  return {eligible:false,reason:"Biên giờ phân công hoặc chấm công chưa hợp lệ, cần đối soát trước.",intervals:[]};
 }
 // Align to whole representable minutes strictly inside effective attendance.
 const attStart=Math.ceil(attStartRaw/60_000)*60_000;
 const attEnd=Math.floor(attEndRaw/60_000)*60_000;
 const rawCandidates:Array<{kind:ExtraTimeCandidateKind;start:number;end:number}>=[];
 if(attStart<schedStartMs&&Math.min(attEnd,schedStartMs)-attStart>=60_000){
  rawCandidates.push({kind:"BEFORE_SHIFT",start:attStart,end:Math.min(attEnd,schedStartMs)});
 }
 if(attEnd>schedEndMs&&attEnd-Math.max(attStart,schedEndMs)>=60_000){
  rawCandidates.push({kind:"AFTER_SHIFT",start:Math.max(attStart,schedEndMs),end:attEnd});
 }
 if(!rawCandidates.length){
  return {eligible:false,reason:"Giờ chấm công nằm trọn trong khung ca phân công, không có phần chênh lệch trước/sau ca.",intervals:[]};
 }
 const activeCuts=existingRequests
  .filter(r=>r.assignmentId===row.assignmentId&&r.workDate===row.workDate&&(r.status==="PENDING"||r.status==="APPROVED"))
  .map(r=>({start:Date.parse(r.startAt),end:Date.parse(r.endAt)}))
  .filter(c=>Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.end>c.start);
 const intervals:ExtraTimeCandidateInterval[]=[];
 for(const cand of rawCandidates){
  for(const seg of subtractIntervals(cand,activeCuts)){
   const startAt=new Date(seg.start).toISOString(),endAt=new Date(seg.end).toISOString();
   intervals.push({
    kind:cand.kind,
    label:cand.kind==="BEFORE_SHIFT"?"Trước ca":"Sau ca",
    startAt,
    endAt,
    startTime:formatVnTime(startAt)??"",
    endTime:formatVnTime(endAt)??"",
    durationMinutes:Math.round((seg.end-seg.start)/60_000),
   });
  }
 }
 if(!intervals.length){
  return {eligible:false,reason:"Toàn bộ khoảng chênh lệch trước/sau ca này đã được gửi yêu cầu.",intervals:[]};
 }
 return {eligible:true,reason:null,intervals};
}
