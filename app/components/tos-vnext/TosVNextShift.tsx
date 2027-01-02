"use client";
/** PAP-941/PAP-1136: Core-backed shift reads; only verified Staff Availability writes are enabled. Other write gates remain. */
import TosReadSkeleton from "./TosReadSkeleton";
import {openShiftDestination,type ShiftCenter} from "@/lib/pap2976-open-shift";
import {useEffect,useRef,useState} from "react";

import {uniqueCameraAssignment,type CameraCheckinScope} from "@/lib/workforce-camera-checkin-readiness";
import {selectCheckoutRecovery} from "@/lib/workforce-camera-checkout-recovery";
import {isTosCameraLocalReview} from "@/lib/pap1612-tos-camera-review";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {faCalendarDays,faClock,faWallet,faCircleCheck,faLocationDot} from "@fortawesome/free-solid-svg-icons";
import {AppBottomNav,AppCard,AppSheet,AppButton,createSlotKeys} from "../tos-ds";
import {TosIntentButton} from "../tos-ds/TosActionFeedback";
import {shiftActionGate} from "@/lib/tos-action-intent";
import {workforceApi,type Assignment,type TimekeepingSession} from "@/lib/workforce-api";
import {loadRemainingOwnIncome,type OwnIncomePage,type OwnDailyIncomePage} from "@/lib/tos-own-income-api";
import type {TosVNextShiftReadWarnings} from "./core-adapters";
import {shiftWeek,shiftWeekOffset,activeScheduleAssignments,assignmentHours,assignmentManagerNote,formatIncome,incomeBreakdown,shiftRoleLabel,monthToDateHistory,monthHoursSummary,previousMonthKey,shiftMonthRange,buildHoursSessionCard,formatDurationMinutesVi,dailyIncomeStatus,currentIncomePeriod,computeExtraTimeEligibility,extraTimeStatusMeta,formatExtraTimeErrorVi,vnTimeToIso} from "@/lib/tos-vnext-shift-view-model";
import {TosVNextAvailability} from "./TosVNextAvailability";
import {UnscheduledCheckInSheet} from "./UnscheduledCheckInSheet";
import styles from "./shift.module.css";
import {extraTimeApi,type OwnExtraTimeRequest} from "@/lib/tos-payroll-extra-time-api";
import dynamic from "next/dynamic";
import type {ReviewCameraOutcome} from "./TosShiftCameraClockReview";

function CameraLoading({error,retry}:{error?:Error|null;retry?:()=>void}){
 if(error)return <p role="alert">Không tải được camera. <button type="button" onClick={retry}>Thử lại</button></p>;
 return <TosReadSkeleton label="Đang mở camera" shape="card"/>;
}
const TosShiftCameraClockReview=dynamic(()=>import("./TosShiftCameraClockReview").then(module=>module.TosShiftCameraClockReview),{loading:CameraLoading});
const TosShiftCameraCheckin=dynamic(()=>import("./TosShiftCameraCheckin").then(module=>module.TosShiftCameraCheckin),{loading:CameraLoading});
const TosShiftCameraRecovery=dynamic(()=>import("./TosShiftCameraRecovery").then(module=>module.TosShiftCameraRecovery),{loading:CameraLoading});
const TosShiftCheckout=dynamic(()=>import("./TosShiftCheckout").then(module=>module.TosShiftCheckout),{loading:CameraLoading});

function AssignmentNote({row,centerId,showHours=false}:{row:Assignment;centerId:string;showHours?:boolean}){
 const note=assignmentManagerNote(row,centerId);
 if(!note)return null;
 return <div className={styles.assignmentNote}><strong>Ghi chú từ quản lý{showHours?" · "+assignmentHours(row):""}</strong><div>{note}</div></div>;
}
const slot=createSlotKeys(styles);
export type ShiftReadData={assignments:Assignment[];current:TimekeepingSession|null;history:TimekeepingSession[]|null;income:OwnIncomePage|null;dailyIncome?:OwnDailyIncomePage|null;extraTimeHistory?:OwnExtraTimeRequest[]|null;warnings:TosVNextShiftReadWarnings};
type TosVNextShiftProps={authorizedCenters?:readonly ShiftCenter[];data:ShiftReadData;localDate:string;centerId:string;centerName:string;profileLabel:string|null;initialTab?:"today"|"calendar"|"hours"|"pay";localCameraReview?:boolean;runtimeCameraAdmission?:true;runtimeCheckoutAdmission?:true;runtimeCheckoutRecoveryAdmission?:true;onTabChange?:(tab:string)=>void;onInteractionChange?:(held:boolean)=>void};
export function TosVNextShift(props:TosVNextShiftProps){
 const {localCameraReview=false}=props;
 if(localCameraReview&&(typeof window==="undefined"||!isTosCameraLocalReview(location.origin,self.origin,location.pathname,location.search,location.hash)))throw Error("Local camera review only");
 return <TosVNextShiftBody {...props}/>;
}
/** Synthetic presentation only; server-owned admission is required before mounting in Staging. */
export function TosCameraReviewContent(props:Omit<TosVNextShiftProps,"localCameraReview">){
 return <TosVNextShiftBody {...props} localCameraReview/>;
}
function ShiftVerificationRetry({centerId}:{centerId:string}){
 return <div role="alert">
  <p>Chưa xác minh được ca làm. Bạn chưa được ghi nhận giờ vào ca.</p>
  <AppButton onClick={()=>window.location.assign("/tos/shift/today?centerId="+encodeURIComponent(centerId))}>Tải lại và xác minh</AppButton>
 </div>;
}
function TosVNextShiftBody({authorizedCenters,data:inputData,localDate,centerId,centerName,profileLabel,initialTab="today",localCameraReview=false,runtimeCameraAdmission,runtimeCheckoutAdmission,runtimeCheckoutRecoveryAdmission,onTabChange,onInteractionChange}:TosVNextShiftProps){
 const [tab,setTab]=useState<string>(initialTab),[selected,setSelected]=useState(localDate),[weekAnchor,setWeekAnchor]=useState(localDate);
 const [sheet,setSheet]=useState<"camera"|"checkout"|"history"|"adjust"|"unscheduled"|"extraTime"|null>(null);
 const [extraTimeTarget,setExtraTimeTarget]=useState<TimekeepingSession|null>(null);
 const [extraTimeState,setExtraTimeState]=useState<{centerId:string;rows:OwnExtraTimeRequest[]}|null>(null);
 const [mockSession,setMockSession]=useState<TimekeepingSession|null>(null);
 const [mockReason,setMockReason]=useState("");
 const [mockCheckin,setMockCheckin]=useState<ReviewCameraOutcome|null>(null);
 const [mockCheckout,setMockCheckout]=useState<ReviewCameraOutcome|null>(null);
 const mockClosed=localCameraReview&&mockSession?.status==="CLOSED";
 const data=localCameraReview&&mockSession?{...inputData,current:mockSession.status==="OPEN"?mockSession:null,history:[mockSession,...(inputData.history??[]).filter(row=>row.id!==mockSession.id)]}:inputData;
 const [cameraLocked,setCameraLocked]=useState(false);
 const [checkoutSession,setCheckoutSession]=useState<TimekeepingSession|null>(null);
 const [checkinScope,setCheckinScope]=useState<CameraCheckinScope|null>(null);
 const [lockedRecovery,setLockedRecovery]=useState<TimekeepingSession|null>(null);
 const [selectedCheckoutHistory,setSelectedCheckoutHistory]=useState<string|null>(null);
 const [verifiedCurrent,setVerifiedCurrent]=useState<TimekeepingSession|null>(null);
 const [verifiedClosed,setVerifiedClosed]=useState<TimekeepingSession|null>(null);
 const reportedCurrent=data.current??(verifiedCurrent?.centerId===centerId&&verifiedCurrent.workDate===localDate?verifiedCurrent:null);
 const current=reportedCurrent?.id===verifiedClosed?.id?null:reportedCurrent;
 const recentlyClosed=verifiedClosed?.centerId===centerId&&verifiedClosed.workDate===localDate?verifiedClosed:null;
 const checkoutReady=runtimeCheckoutAdmission&&!localCameraReview&&current?.status==="OPEN"&&current.centerId===centerId;
 const otherCenter=!localCameraReview&&current?.status==="OPEN"&&current.centerId!==centerId;
 const destination=otherCenter&&!data.warnings.timekeeping?openShiftDestination(current.centerId,authorizedCenters):null;
 const staleAfterClose=!!recentlyClosed&&!current;
 const recoverySession=lockedRecovery??(runtimeCameraAdmission&&!localCameraReview&&!data.warnings.timekeeping&&current?.status==="OPEN"&&current.centerId===centerId&&current.workDate===localDate&&current.assignmentId&&sheet!=="camera"&&sheet!=="checkout"?current:null);
 const closedRecoveryRows=data.history&&recentlyClosed?[recentlyClosed,...data.history.filter(row=>row.id!==recentlyClosed.id)]:data.history;
 const checkoutRecoveryAllowed=!!runtimeCameraAdmission&&!localCameraReview&&!data.warnings.history&&!data.warnings.timekeeping&&sheet===null;
 const historyCheckoutRecoveryAllowed=!!runtimeCheckoutRecoveryAdmission&&tab==="hours"&&!localCameraReview&&!data.warnings.history&&!data.warnings.timekeeping&&sheet===null;
 const todayCheckoutRecovery=checkoutRecoveryAllowed&&!current&&!lockedRecovery?selectCheckoutRecovery(closedRecoveryRows,centerId,{workDate:localDate}):null;
 const historyCheckoutRecovery=historyCheckoutRecoveryAllowed&&selectedCheckoutHistory?selectCheckoutRecovery(closedRecoveryRows,centerId,{id:selectedCheckoutHistory}):null;
 const historyRecovery=historyCheckoutRecoveryAllowed?(lockedRecovery?.status==="CLOSED"?lockedRecovery:historyCheckoutRecovery):null;
 const todayRecovery=recoverySession??todayCheckoutRecovery;
 const track=useRef<HTMLDivElement>(null);
 const gesture=useRef<{id:number;x:number;y:number;horizontal:boolean}|null>(null);
 const swallowClick=useRef(false),focusWeek=useRef(false);
 const dragAnimation=useRef<Animation|null>(null);
 function setDragOffset(px:number){
  dragAnimation.current?.cancel();
  dragAnimation.current=null;
  if(!px||!track.current?.animate||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const transform="translateX("+px+"px)";
  dragAnimation.current=track.current.animate([{transform},{transform}],{duration:1,fill:"both"});
 }
 useEffect(()=>()=>{dragAnimation.current?.cancel()},[]);
 const [weekResult,setWeekResult]=useState<{centerId:string;start:string;assignments:Assignment[]}|null>(null);
 const [weekError,setWeekError]=useState<{centerId:string;start:string;message:string}|null>(null);
 const days=shiftWeek(weekAnchor),weekStart=days[0].date,weekEnd=days[6].date;
 const weekReady=localCameraReview||weekResult?.centerId===centerId&&weekResult.start===weekStart;
 const weekFailed=weekError?.centerId===centerId&&weekError.start===weekStart;
 const assignments=activeScheduleAssignments(localCameraReview?data.assignments.filter(a=>a.centerId===centerId&&a.workDate>=weekStart&&a.workDate<=weekEnd):weekReady?weekResult?.assignments??[]:[],selected);
 const scopedCamera=runtimeCameraAdmission&&!localCameraReview;
 const activeToday=data.assignments.filter(x=>x.centerId===centerId&&x.workDate===localDate&&x.status==="ACTIVE");
 const ambiguousAssignment=!!scopedCamera&&!current&&activeToday.length>1;
 const currentAssignment=data.assignments.find(x=>x.id===current?.assignmentId)??(scopedCamera?uniqueCameraAssignment(data.assignments,centerId,localDate)??undefined:activeToday[0]);
 const latest=currentIncomePeriod(data.income?.data,localDate);
 const paidMinutes=data.income?.data[0]?.paidMinutes;
 const currentMonthKey=localDate.slice(0,7);
 const prevMonthKey=previousMonthKey(currentMonthKey);
 const [hoursMonthMode,setHoursMonthMode]=useState<"current"|"previous"|"custom">("current");
 const [customMonthKey,setCustomMonthKey]=useState<string>(prevMonthKey);
 const selectedMonthKey=hoursMonthMode==="current"?currentMonthKey:hoursMonthMode==="previous"?prevMonthKey:customMonthKey;
 const selectedMonthRange=shiftMonthRange(selectedMonthKey,localDate);
 const [hoursMonthResult,setHoursMonthResult]=useState<{centerId:string;monthKey:string;rows:TimekeepingSession[]}|null>(null);
 const [hoursMonthError,setHoursMonthError]=useState<{centerId:string;monthKey:string;message:string}|null>(null);
 const isCurrentHoursMonth=selectedMonthRange.isCurrent;
 const hoursMonthReady=isCurrentHoursMonth||localCameraReview||(hoursMonthResult?.centerId===centerId&&hoursMonthResult.monthKey===selectedMonthRange.monthKey);
 const hoursMonthFailed=!isCurrentHoursMonth&&hoursMonthError?.centerId===centerId&&hoursMonthError.monthKey===selectedMonthRange.monthKey;
 const currentHistoryRows=data.history&&recentlyClosed?[recentlyClosed,...data.history.filter(row=>row.id!==recentlyClosed.id)]:data.history;
 const activeHoursRows=isCurrentHoursMonth?currentHistoryRows:hoursMonthReady?(localCameraReview?currentHistoryRows:hoursMonthResult?.rows??[]):null;
 const monthHistory=monthToDateHistory(currentHistoryRows,localDate);
 const hoursSummary=monthHoursSummary(activeHoursRows,selectedMonthRange.monthKey,localDate);
 const hoursStatusMeta=[hoursSummary.readyCount?`${hoursSummary.readyCount} ca đã chốt`:null,hoursSummary.openCount?`${hoursSummary.openCount} đang mở`:null,hoursSummary.pendingCount?`${hoursSummary.pendingCount} chờ đối soát`:null].filter(Boolean).join(" · ")||selectedMonthRange.label;
 // PAP-3259: fetch past months from the Staff-authenticated Core history endpoint; fail-closed per Center/month.
 useEffect(()=>{
  if(tab!=="hours"||isCurrentHoursMonth||localCameraReview)return;
  let live=true;
  setHoursMonthResult(null);
  setHoursMonthError(null);
  void workforceApi.history({centerId,startDate:selectedMonthRange.startDate,endDate:selectedMonthRange.endDate}).then(result=>{
   if(live)setHoursMonthResult({centerId,monthKey:selectedMonthRange.monthKey,rows:result.data});
  }).catch(reason=>{
   if(live){setHoursMonthResult(null);setHoursMonthError({centerId,monthKey:selectedMonthRange.monthKey,message:reason instanceof Error?reason.message:"Không thể tải lịch sử chấm công từ Core."})}
  });
  return()=>{live=false};
 },[centerId,selectedMonthRange.monthKey,selectedMonthRange.startDate,selectedMonthRange.endDate,isCurrentHoursMonth,localCameraReview,tab]);
 function closeSheet(){if(!cameraLocked){setSheet(null);setCheckoutSession(null);setCheckinScope(null);setExtraTimeTarget(null);if(checkinScope||checkoutSession)onInteractionChange?.(false)}}
 // PAP-3263: load Staff-self extra-time history when viewing Giờ công so each card shows inline status.
 useEffect(()=>{
  if(tab!=="hours"||localCameraReview||inputData.extraTimeHistory!=null)return;
  let live=true;
  void extraTimeApi.ownHistory(centerId,undefined,100,0).then(res=>{
   if(live)setExtraTimeState({centerId,rows:res.data.data});
  }).catch(()=>{
   if(live)setExtraTimeState(prev=>prev?.centerId===centerId?prev:{centerId,rows:[]});
  });
  return()=>{live=false};
 },[tab,centerId,localCameraReview,inputData.extraTimeHistory]);
 const allExtraTimeRows:OwnExtraTimeRequest[]=inputData.extraTimeHistory!=null?inputData.extraTimeHistory:(extraTimeState?.centerId===centerId?extraTimeState.rows:[]);
 const [localMockExtraTime,setLocalMockExtraTime]=useState<OwnExtraTimeRequest[]>([]);
 const extraTimeRows=localMockExtraTime.length?[...localMockExtraTime,...allExtraTimeRows]:allExtraTimeRows;
 function finishMockClock(phase:"CHECK_IN"|"CHECK_OUT",outcome:ReviewCameraOutcome){
  if(!localCameraReview)return;
  if(phase==="CHECK_IN"&&!mockSession&&(currentAssignment||mockReason.trim())){setMockSession({id:"PAYROLL-CAMERA-MOCK-001",centerId,assignmentId:currentAssignment?.id??null,workDate:localDate,status:"OPEN",checkInAt:localDate+"T11:00:00.000Z",checkOutAt:null,effective:{checkInAt:localDate+"T11:00:00.000Z",checkOutAt:null,durationSeconds:null}});setMockCheckin(outcome);closeSheet();}
  if(phase==="CHECK_OUT"&&mockSession?.status==="OPEN"){setMockSession({...mockSession,status:"CLOSED",checkOutAt:localDate+"T14:00:00.000Z",effective:{checkInAt:mockSession.checkInAt,checkOutAt:localDate+"T14:00:00.000Z",durationSeconds:10800}});setMockCheckout(outcome);closeSheet();}
 }
 // Every navigated week is read from the Staff-authenticated Core schedule endpoint.
 // A stale/failed request never reuses rows from a different Center or week.
 useEffect(()=>{
  if(tab!=="calendar")return;
  let live=true;
  if(localCameraReview)return;
  void workforceApi.schedule({centerId,startDate:weekStart,endDate:weekEnd}).then(result=>{
   if(live)setWeekResult({centerId,start:weekStart,assignments:result.data});
  }).catch(reason=>{
   if(live){setWeekResult(null);setWeekError({centerId,start:weekStart,message:reason instanceof Error?reason.message:"Không thể tải lịch ca từ Core."})}
  });
  return()=>{live=false};
 },[centerId,weekStart,weekEnd,localCameraReview,tab]);
 function moveWeek(direction:-1|1){const date=shiftWeekOffset(selected,direction);setWeekResult(null);setWeekError(null);setSelected(date);setWeekAnchor(date)}
 useEffect(()=>{if(tab==="calendar"&&focusWeek.current){focusWeek.current=false;track.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()}},[tab,selected]);
 const dateText=new Intl.DateTimeFormat("vi-VN",{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(localDate+"T12:00:00Z"));
 return <main className={styles.shell} data-tos-slot={slot(styles.shell)}><div className={styles.page} data-tos-slot={slot(styles.page)}>
  <div className={styles.content} data-tos-slot={slot(styles.content)}>{localCameraReview&&<p role="status">M1 · Dữ liệu mẫu, không ghi nhận giờ công.</p>}
   {tab==="today"&&<>
    <div className={styles.intro}><span>{dateText}</span><h2>Chào {profileLabel||"bạn"}, sẵn sàng cho ca hôm nay?</h2><p>Thông tin và thao tác chấm công của bạn.</p></div>
    <section className={styles.hero}>
     {otherCenter?<div>
      <span role="status" className={styles.pill}>Ca đang mở ở cơ sở khác</span>
      <h3>{destination?.label??"Cần xác minh cơ sở"}</h3>
      <p>Ngày vào ca {current.workDate.split("-").reverse().join("/")}</p>
      {destination?<><p>Chuyển về cơ sở này để kiểm tra ca và xác nhận giờ ra.</p>
       <AppButton disabled={cameraLocked||!!lockedRecovery} onClick={()=>window.location.assign(destination.href)}>Chuyển đến {destination.label}</AppButton></>
       :<p>Chưa xác minh được quyền truy cập cơ sở của ca này. Vui lòng liên hệ quản lý để kiểm tra giờ ra.</p>}
     </div>:<>
     <div className={styles.row}><span className={styles.pill}>{data.warnings.timekeeping?"Chưa tải được chấm công":current?"Đang trong ca":mockClosed?"Đã kết thúc ca mẫu":staleAfterClose?"Đã kết thúc ca":ambiguousAssignment?"Có nhiều ca cần xác minh":currentAssignment?"Ca được phân công":"Chưa có ca hôm nay"}</span><span>{currentAssignment?assignmentHours(currentAssignment):"—"}</span></div>
     <h3>{currentAssignment?.shift?.displayLabel||"Ca Làm"}</h3><p><FontAwesomeIcon icon={faLocationDot}/> {centerName}</p><p>{currentAssignment?shiftRoleLabel(currentAssignment):ambiguousAssignment?"Chưa xác định duy nhất ca để check-in.":"Chưa có phân công từ Core"}</p>
     {localCameraReview?<button type="button" className={styles.primary} disabled={!!data.warnings.timekeeping||!!mockClosed} onClick={()=>{if(data.current)setSheet("checkout");else{setMockReason("");setSheet(currentAssignment?"camera":"unscheduled");}}}>{data.current||mockClosed?"Check-out":"Check-in"}</button>:
      current&&!checkoutReady&&!data.warnings.timekeeping?<AppButton disabled={cameraLocked||!!lockedRecovery} onClick={()=>window.location.assign("/tos/shift/today?centerId="+encodeURIComponent(centerId))}>Tải lại để xác minh ca</AppButton>:
      !current&&!runtimeCameraAdmission&&currentAssignment&&!staleAfterClose&&!data.warnings.timekeeping?<ShiftVerificationRetry centerId={centerId}/>:
      <TosIntentButton className={styles.primary} actionCode={current?"STAFF_CHECK_OUT":"STAFF_CHECK_IN"} gate={shiftActionGate({warning:!!data.warnings.timekeeping,locked:cameraLocked,current:!!current,checkoutReady:!!checkoutReady,recentlyClosed:staleAfterClose,cameraReady:!!runtimeCameraAdmission,assignmentReady:!!currentAssignment&&currentAssignment.centerId===centerId&&currentAssignment.workDate===localDate&&currentAssignment.status==="ACTIVE",ambiguous:ambiguousAssignment})} onClick={()=>{if(current){if(!checkoutReady)return;onInteractionChange?.(true);setCheckoutSession(current);setSheet("checkout")}else if(runtimeCameraAdmission&&!localCameraReview){if(!currentAssignment||currentAssignment.centerId!==centerId||currentAssignment.workDate!==localDate||currentAssignment.status!=="ACTIVE")return;onInteractionChange?.(true);setCheckinScope({centerId,workDate:localDate,assignmentId:currentAssignment.id});setSheet("camera")}}}>{current?"Check-out":"Check-in"}</TosIntentButton>}
     {!localCameraReview&&!current&&!currentAssignment&&!data.warnings.timekeeping&&!ambiguousAssignment&&!staleAfterClose&&<div className={styles.unscheduledActions}><AppButton variant="secondary" disabled={cameraLocked} onClick={()=>setSheet("unscheduled")}>Yêu cầu check-in ngoài lịch</AppButton></div>}
     {localCameraReview?<small>{data.current?"Check-out yêu cầu ảnh camera trước và kiểm tra nhiệm vụ.":mockClosed?"Đã hoàn thành phiên mô phỏng.":"Check-in yêu cầu bằng chứng ảnh và xác nhận từ Core."}</small>:
      <small>{current?checkoutReady?"Kết thúc ca sau khi xác minh nhiệm vụ.":"Chưa xác minh được quyền kết thúc ca. Giờ ra chưa được ghi nhận.":staleAfterClose?"Đã xác minh Check-out. Tải lại để nhận ca mới từ Core.":runtimeCameraAdmission&&!localCameraReview?"Chụp camera trước; nếu không thể chụp, có thể xác nhận thiếu ảnh.":null}</small>}
     {activeToday.map(row=><AssignmentNote key={row.id} row={row} centerId={centerId} showHours={activeToday.length>1}/>)}
     {localCameraReview&&mockSession&&mockSession.assignmentId===null&&<p role="status">Ngoài lịch · Giờ công chờ Manager đối soát.</p>}
      {localCameraReview&&mockCheckin&&<p role="status">Ảnh Check-in: {mockCheckin==="PHOTO"?"Đã xác nhận mẫu":"Thiếu ảnh · mẫu"}</p>}
     {localCameraReview&&mockCheckout&&<p role="status">Ảnh Check-out: {mockCheckout==="PHOTO"?"Đã xác nhận mẫu":"Thiếu ảnh · mẫu"}</p>}
     </>}
     {data.warnings.timekeeping&&<p role="alert">{data.warnings.timekeeping}</p>}
     {ambiguousAssignment&&<p role="alert">Có nhiều ca đang hiệu lực. Cần xác minh ca trước khi check-in.</p>}
     {todayRecovery&&<TosShiftCameraRecovery key={todayRecovery.id+":"+todayRecovery.status} session={todayRecovery} phase={todayRecovery.status==="CLOSED"?"CHECK_OUT":"CHECK_IN"} onLock={locked=>{onInteractionChange?.(locked);setLockedRecovery(locked?todayRecovery:null);setCameraLocked(locked)}}/>}
    </section>
    <div className={styles.stats}><article><span>Giờ công kỳ gần nhất</span><strong>{paidMinutes==null?"—":new Intl.NumberFormat("vi-VN",{maximumFractionDigits:1}).format(paidMinutes/60)+" giờ"}</strong></article><article><span>Ca tiếp theo</span><strong>{data.assignments.filter(x=>x.workDate>localDate&&x.status==="ACTIVE").sort((a,b)=>a.workDate.localeCompare(b.workDate))[0]?.workDate??"—"}</strong></article></div>
    <AppCard className={styles.card}><h3>Lưu ý trong ca</h3><p>Kiểm tra thông tin ca trước khi bắt đầu. Nếu có sai lệch, gửi yêu cầu điều chỉnh trong Giờ công.</p></AppCard>
   </>}
   {tab==="calendar"&&<>
    <div className={styles.intro}><span>LỊCH LÀM VIỆC</span><h2>{new Intl.DateTimeFormat("vi-VN",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(selected+"T12:00:00Z"))}</h2><p>Chọn ngày để xem hoặc đăng ký ca. Vuốt ngang để chuyển tuần.</p></div>
    <div className={styles.week} role="group" aria-label="Lịch tuần" aria-roledescription="carousel">
     <div className={styles.weekTrack} ref={track}
      onPointerDown={e=>{if(!e.isPrimary||e.button!==0)return;swallowClick.current=false;gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,horizontal:false}}}
      onPointerMove={e=>{const g=gesture.current;if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(!g.horizontal){if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)){gesture.current=null;return}if(Math.abs(dx)<10||Math.abs(dx)<=Math.abs(dy)*1.2)return;g.horizontal=true;swallowClick.current=true;if(e.pointerType==="mouse")e.currentTarget.setPointerCapture(e.pointerId)}setDragOffset(Math.max(-24,Math.min(24,dx*0.22)))}}
      onPointerUp={e=>{const g=gesture.current;gesture.current=null;setDragOffset(0);if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(g.horizontal&&Math.abs(dx)>=36&&Math.abs(dx)>Math.abs(dy)*1.2)moveWeek(dx<0?1:-1)}}
      onPointerCancel={()=>{gesture.current=null;setDragOffset(0)}}
      onLostPointerCapture={e=>{if(e.target===e.currentTarget){gesture.current=null;setDragOffset(0)}}}
      onClickCapture={e=>{if(swallowClick.current&&e.detail>0){swallowClick.current=false;e.preventDefault();e.stopPropagation()}}}
      onKeyDown={e=>{if(e.key==="PageUp"||e.key==="PageDown"){e.preventDefault();focusWeek.current=true;moveWeek(e.key==="PageDown"?1:-1);return}if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;e.preventDefault();const index=days.findIndex(x=>x.date===selected);const next=e.key==="Home"?0:e.key==="End"?6:Math.max(0,Math.min(6,index+(e.key==="ArrowRight"?1:-1)));setSelected(days[next].date);track.current?.querySelectorAll("button")[next]?.focus()}}>
      {days.map(day=><button type="button" key={day.date} aria-label={day.label+", "+day.date} aria-pressed={day.date===selected} className={day.date===selected?styles.selected:""} onClick={()=>setSelected(day.date)}><small>{day.label}</small><strong>{Number(day.date.slice(-2))}</strong></button>)}
     </div>
    </div>
    <AppCard className={styles.card}><div className={styles.row}><h3>Ngày {selected}</h3><span className={styles.pill}>{assignments.length?"Đã phân công":"Chưa có ca"}</span></div>
     {weekFailed&&<p role="alert">{weekError.message}</p>}
     {!weekReady&&!weekFailed&&<TosReadSkeleton label="Đang tải lịch ca" shape="list"/>}
     {weekReady&&assignments.map(row=><div key={row.id}><p><strong>{assignmentHours(row)}</strong> · {centerName}</p><p>{shiftRoleLabel(row)}</p><small>{row.status}</small><AssignmentNote row={row} centerId={centerId}/></div>)}
     {weekReady&&!assignments.length&&<p>Chưa có ca được phân công cho ngày này.</p>}
     {localCameraReview?<p role="status">Đăng ký ca không khả dụng trong phiên review.</p>:<TosVNextAvailability key={centerId+":"+weekStart} centerId={centerId} weekStart={weekStart} weekEnd={weekEnd} selectedDate={selected}/>}
    </AppCard><AppCard className={styles.card}><h3>Quy trình đăng ký</h3><p>Nhân viên đăng ký thời gian có thể làm. Vai trò trong ca do quản lý phân công sau.</p></AppCard>
   </>}
   {tab==="hours"&&<>
    <div className={styles.intro}><span>GIỜ CÔNG</span><h2>Lịch sử chấm công</h2><p>Đối chiếu ca phân công, giờ chấm công và giờ tính công đầu–đuôi theo giờ Việt Nam.</p></div>
    <div className={styles.monthPickerWrap} role="group" aria-label="Chọn tháng xem giờ công">
     <div className={styles.monthPicker}>
      <button type="button" aria-pressed={hoursMonthMode==="current"} className={hoursMonthMode==="current"?`${styles.monthChip} ${styles.monthChipActive}`:styles.monthChip} onClick={()=>setHoursMonthMode("current")}>Tháng này</button>
      <button type="button" aria-pressed={hoursMonthMode==="previous"} className={hoursMonthMode==="previous"?`${styles.monthChip} ${styles.monthChipActive}`:styles.monthChip} onClick={()=>setHoursMonthMode("previous")}>Tháng trước</button>
      <button type="button" aria-pressed={hoursMonthMode==="custom"} className={hoursMonthMode==="custom"?`${styles.monthChip} ${styles.monthChipActive}`:styles.monthChip} onClick={()=>setHoursMonthMode("custom")}>Tháng (chọn)</button>
     </div>
     {hoursMonthMode==="custom"&&<label className={styles.monthInputRow}><span>Chọn tháng</span><input type="month" max={currentMonthKey} value={customMonthKey} onChange={e=>{const val=e.target.value;if(/^\d{4}-(0[1-9]|1[0-2])$/.test(val)&&val<=currentMonthKey)setCustomMonthKey(val)}}/></label>}
    </div>
    <div className={styles.stats} aria-label={`Tổng hợp giờ công ${selectedMonthRange.label}`}>
     <article><span>Tổng giờ tính công</span><strong>{!hoursMonthReady?"—":formatDurationMinutesVi(hoursSummary.payableMinutes)}</strong><small className={styles.hoursSummarySub}>{!hoursMonthReady?(hoursMonthFailed?"Không tải được dữ liệu":"Đang tải…"):hoursSummary.payableMinutes===null&&hoursSummary.rows&&hoursSummary.rows.length>0?"Chờ đồng bộ từ Core":hoursStatusMeta}</small></article>
     <article><span>Thực tế chấm công</span><strong>{!hoursMonthReady?"—":formatDurationMinutesVi(hoursSummary.actualMinutes)}</strong><small className={styles.hoursSummarySub}>{selectedMonthRange.label}</small></article>
    </div>
    <AppCard className={styles.card}><h3>Ca gần đây · {selectedMonthRange.label}</h3>
     {isCurrentHoursMonth&&data.warnings.history&&<p role="alert">{data.warnings.history}</p>}
     {hoursMonthFailed&&<p role="alert">{hoursMonthError.message}</p>}
     {!hoursMonthReady&&!hoursMonthFailed&&<TosReadSkeleton label="Đang tải lịch sử chấm công" shape="list"/>}
     {hoursMonthReady&&hoursSummary.rows&&hoursSummary.rows.length>0&&<div className={styles.hoursList}>{hoursSummary.rows.map(row=>{
      const card=buildHoursSessionCard(row,data.assignments);
      return <article key={row.id} className={styles.hoursCard} aria-label={`${card.dateLabel} · ${card.shiftLabel}`}>
       <div className={styles.hoursCardHead}>
        <div className={styles.hoursTitleWrap}>
         <strong className={styles.hoursTitle}>{card.dateLabel} · {card.shiftLabel}</strong>
         {(card.roleLabel||card.coverageLabel||row.corrected)&&<div className={styles.hoursTags}>
          {card.roleLabel&&<span>{card.roleLabel}</span>}
          {card.coverageLabel&&<span className={styles.hoursTag}>{card.coverageLabel}</span>}
          {row.corrected&&<span className={`${styles.hoursTag} ${styles.hoursTagAdjusted}`}>Đã điều chỉnh</span>}
         </div>}
        </div>
        {card.payableMinutes!==null?<span className={styles.hoursHeadline} aria-label={`Thời lượng tính công ${formatDurationMinutesVi(card.payableMinutes)}`}>{formatDurationMinutesVi(card.payableMinutes)}</span>:<span className={styles.hoursHeadlineMuted}>{card.payableStatusLabel}</span>}
       </div>
       <dl className={styles.hoursGrid}>
        <dt>Phân công</dt>
        <dd>{card.scheduledRange??"Ngoài lịch phân công"}</dd>
        <dt>{row.corrected?"Sau điều chỉnh":"Chấm công"}</dt>
        <dd>{card.effectiveClockRange}{card.rawClockRange&&<span className={styles.hoursSubLine}>Chấm gốc: {card.rawClockRange}</span>}</dd>
        <dt>Tính công</dt>
        <dd className={card.payableRange?styles.hoursPayable:undefined}>{card.payableRange??(card.payableStatus==="UNAVAILABLE"?"Chờ đồng bộ từ Core":card.payableStatusLabel)}</dd>
        <dt>Thời lượng tính</dt>
        <dd>{card.payableMinutes!==null?<><strong className={styles.hoursPayable}>{formatDurationMinutesVi(card.payableMinutes)}</strong>{card.showActualDiff&&card.actualMinutes!==null?<span className={styles.hoursSubLine}>Thực tế: {formatDurationMinutesVi(card.actualMinutes)}</span>:null}</>:"—"}</dd>
       </dl>
       {card.adjustmentNote&&<p className={styles.hoursExplain}>{card.adjustmentNote}</p>}
       {(() => {
        const cardRequests=row.assignmentId?extraTimeRows.filter(r=>r.assignmentId===row.assignmentId&&r.workDate===row.workDate):[];
        return cardRequests.length>0?<div className={styles.extraTimeList} aria-label="Lịch sử yêu cầu tính thêm giờ">
         {cardRequests.map(req=>{
          const meta=extraTimeStatusMeta(req);
          return <div key={req.id} className={styles.extraTimeRow}>
           <span className={meta.tone==="success"?styles.extraTimePillOk:meta.tone==="warning"?styles.extraTimePillWarn:styles.extraTimePillMuted}>{meta.label}</span>
           <span className={styles.extraTimeRange}>{meta.range}</span>
           <small className={styles.extraTimeReason}>{req.review?.reason??req.reason}</small>
          </div>;
         })}
        </div>:null;
       })()}
       <div className={styles.hoursCardActions}>
        <AppButton variant="secondary" disabled={cameraLocked} onClick={()=>{setExtraTimeTarget(row);setSheet("extraTime")}}>Yêu cầu tính thêm giờ</AppButton>
        {historyCheckoutRecoveryAllowed&&selectCheckoutRecovery(closedRecoveryRows,centerId,{id:row.id})&&<AppButton variant="quiet" disabled={cameraLocked} onClick={()=>setSelectedCheckoutHistory(id=>id===row.id?null:row.id)}>Ảnh Check-out</AppButton>}
       </div>
      </article>;
     })}</div>}
     {historyRecovery&&<section aria-label={"Bằng chứng Check-out "+historyRecovery.workDate}><TosShiftCameraRecovery key={historyRecovery.id+":CHECK_OUT"} session={historyRecovery} phase="CHECK_OUT" onLock={locked=>{onInteractionChange?.(locked);setLockedRecovery(locked?historyRecovery:null);setCameraLocked(locked)}}/></section>}
     {hoursMonthReady&&hoursSummary.rows?.length===0&&<p>Chưa có phiên chấm công trong {selectedMonthRange.label.toLowerCase()}.</p>}
    </AppCard><AppCard className={styles.card}><h3>Có sai lệch giờ công?</h3><button type="button" className={styles.secondary} onClick={()=>setSheet("adjust")}>Yêu cầu điều chỉnh</button></AppCard>
   </>}
   {tab==="pay"&&<>
    <div className={styles.intro}><span>THU NHẬP</span><h2>{latest?.name??"Thu nhập của tôi"}</h2><p>Theo dõi thu nhập và lịch sử thanh toán.</p></div>
    <section className={styles.hero}><span className={styles.pill}>{latest?.status??"Chưa có kỳ thu nhập"}</span><p>Thu nhập</p><div className={styles.money}>{formatIncome(latest?.amountMinor)}</div><small>{latest?.startDate} {latest?"–":""} {latest?.endDate}</small></section>
    {data.warnings.income&&<p role="alert">{data.warnings.income}</p>}
    <AppCard className={styles.card}><h3>Chi tiết kỳ này</h3>{!latest&&<p>Chưa có dữ liệu kỳ lương hiện tại.</p>}{incomeBreakdown(latest).map(([label,value])=><div className={styles.moneyRow} key={label}><span>{label}</span><strong>{formatIncome(value)}</strong></div>)}<div className={styles.moneyRow}><span>Trạng thái</span><strong>{latest?.status??"—"}</strong></div>{latest?.warnings.map(w=><p key={w}>{w}</p>)}
     <p>Thu nhập theo ngày · Tháng {localDate.slice(0,7)}</p>
     {data.warnings.dailyIncome&&<p role="alert">{data.warnings.dailyIncome}</p>}
     {data.dailyIncome?.data.map(day=><div className={styles.moneyRow} key={day.workDate}><span>{day.workDate} · {dailyIncomeStatus(day)}</span><strong>{formatIncome(day.amountMinor)}</strong></div>)}
     {data.dailyIncome?.data.length===0&&<p>Chưa có thu nhập theo ngày.</p>}
     {data.dailyIncome==null&&!data.warnings.dailyIncome&&<p>Chưa có dữ liệu thu nhập theo ngày.</p>}
    </AppCard>
    <AppCard className={styles.card}><h3>Kỳ lương trước</h3><button type="button" className={styles.secondary} onClick={()=>setSheet("history")}>Xem tất cả kỳ lương ›</button></AppCard>
   </>}
  </div>
  <AppBottomNav label="Điều hướng Ca Làm" active={tab} onChange={id=>{if(cameraLocked)return;if(onTabChange)onTabChange(id);else setTab(id)}} items={[{id:"today",label:"Hôm nay",icon:<FontAwesomeIcon icon={faCircleCheck}/>},{id:"calendar",label:"Lịch ca",icon:<FontAwesomeIcon icon={faCalendarDays}/>},{id:"hours",label:"Giờ công",icon:<FontAwesomeIcon icon={faClock}/>},{id:"pay",label:"Thu nhập",icon:<FontAwesomeIcon icon={faWallet}/>}]} />
  {localCameraReview&&sheet==="unscheduled"&&<AppSheet title="Check-in ngoài lịch" onClose={closeSheet}><p role="alert">Bạn chưa được phân công ca hôm nay. Check-in vẫn hợp lệ; giờ công sẽ chờ Manager đối soát.</p><label className={styles.label}>Lý do check-in ngoài lịch (bắt buộc)<textarea required maxLength={500} value={mockReason} onChange={e=>setMockReason(e.target.value)} placeholder="Nhập lý do bạn đến làm ngoài lịch"/></label><div className={styles.unscheduledActions}><AppButton disabled={!mockReason.trim()} onClick={()=>setSheet("camera")}>Tiếp tục Check-in</AppButton><AppButton variant="secondary" onClick={closeSheet}>Hủy</AppButton></div></AppSheet>}
  {!localCameraReview&&sheet==="unscheduled"&&<UnscheduledCheckInSheet key={centerId} centerId={centerId} onClose={closeSheet}/>}
   {sheet==="camera"&&<AppSheet title="Chụp bằng chứng Check-in" onClose={closeSheet}>{localCameraReview?<TosShiftCameraClockReview phase="CHECK_IN" onFinish={outcome=>finishMockClock("CHECK_IN",outcome)}/>:checkinScope?<TosShiftCameraCheckin scope={checkinScope} onReadback={setVerifiedCurrent} onLock={setCameraLocked} onFinish={()=>{setCameraLocked(false);setCheckinScope(null);setSheet(null);onInteractionChange?.(false)}}/>:<ShiftVerificationRetry centerId={centerId}/>}</AppSheet>}
  {localCameraReview&&sheet==="checkout"&&mockSession?.status==="OPEN"&&<AppSheet title="Chụp bằng chứng Check-out" onClose={closeSheet}><TosShiftCameraClockReview phase="CHECK_OUT" onFinish={outcome=>finishMockClock("CHECK_OUT",outcome)}/></AppSheet>}
  {!localCameraReview&&sheet==="checkout"&&checkoutSession&&<AppSheet title={runtimeCameraAdmission?"Chụp bằng chứng Check-out":"Xác nhận Check-out"} onClose={closeSheet}><TosShiftCheckout key={checkoutSession.id} session={checkoutSession} cameraAdmission={runtimeCameraAdmission} onLock={setCameraLocked} onClosed={row=>{setVerifiedClosed(row);setVerifiedCurrent(null);setCheckoutSession(null);setCameraLocked(false);setSheet(null);onInteractionChange?.(false);}}/></AppSheet>}
  {sheet==="history"&&<AppSheet title="Thu nhập các kỳ trước" onClose={closeSheet}>{data.warnings.income&&<p role="alert">{data.warnings.income}</p>}<OwnIncomeHistoryRows key={centerId} initial={data.income} centerId={centerId} review={localCameraReview}/></AppSheet>}
  {sheet==="adjust"&&<TimeReviewSheet key={centerId+":"+selectedMonthRange.monthKey} centerId={centerId} rows={hoursSummary.rows??monthHistory.rows??[]} close={closeSheet}/>}
  {sheet==="extraTime"&&extraTimeTarget&&<ExtraTimeCardSheet key={extraTimeTarget.id} session={extraTimeTarget} assignments={data.assignments} existingRequests={extraTimeRows} centerId={centerId} centerName={centerName} mockMode={inputData.extraTimeHistory!=null} onSubmitted={req=>{if(inputData.extraTimeHistory!=null){setLocalMockExtraTime(prev=>[req,...prev])}else{setExtraTimeState(prev=>({centerId,rows:[req,...(prev?.centerId===centerId?prev.rows:[])]}))}}} close={closeSheet}/>}
 </div></main>;
}

/** PAP-3263: native AppSheet locked to the selected card (Center / Staff / assignment / attendance). */
function ExtraTimeCardSheet({session,assignments,existingRequests,centerId,centerName,mockMode,onSubmitted,close}:{session:TimekeepingSession;assignments:readonly Assignment[];existingRequests:readonly OwnExtraTimeRequest[];centerId:string;centerName:string;mockMode:boolean;onSubmitted:(req:OwnExtraTimeRequest)=>void;close:()=>void}){
 const eligibility=computeExtraTimeEligibility(session,assignments,existingRequests);
 const card=buildHoursSessionCard(session,assignments);
 const [pickedIdx,setPickedIdx]=useState(0);
 const picked=eligibility.intervals[pickedIdx]??eligibility.intervals[0]??null;
 const [startTime,setStartTime]=useState(picked?.startTime??"");
 const [endTime,setEndTime]=useState(picked?.endTime??"");
 const [reason,setReason]=useState("");
 const [busy,setBusy]=useState(false);
 const [msg,setMsg]=useState("");
 function pickInterval(idx:number){
  const item=eligibility.intervals[idx];
  if(!item)return;
  setPickedIdx(idx);setStartTime(item.startTime);setEndTime(item.endTime);setMsg("");
 }
 async function submit(){
  if(!picked||!session.assignmentId||busy)return;
  const startAt=vnTimeToIso(session.workDate,startTime);
  const endAt=vnTimeToIso(session.workDate,endTime);
  const trimmed=reason.trim();
  if(!startAt||!endAt){setMsg("Vui lòng chọn giờ bắt đầu và kết thúc hợp lệ.");return}
  if(endAt<=startAt){setMsg("Giờ kết thúc phải sau giờ bắt đầu.");return}
  if(startAt<picked.startAt||endAt>picked.endAt){setMsg(`Chỉ được chọn trong khoảng ${picked.startTime} – ${picked.endTime} (${picked.label}).`);return}
  if(trimmed.length<10||trimmed.length>500){setMsg("Vui lòng nhập lý do từ 10 đến 500 ký tự.");return}
  setBusy(true);setMsg("");
  try{
   if(mockMode){
    const fake:OwnExtraTimeRequest={
     id:`MOCK-ET-${Date.now()}`,centerId,staffMemberId:"MOCK-STAFF",assignmentId:session.assignmentId,
     workDate:session.workDate,startAt,endAt,reason:trimmed,status:"PENDING",
     createdAt:new Date().toISOString(),createdByUserId:"MOCK-USER",review:null,
    };
    onSubmitted(fake);
    setMsg("Đã ghi nhận yêu cầu mẫu (chế độ xem thử M1-A).");
    setReason("");
    setTimeout(close,450);
    return;
   }
   const idem=crypto.randomUUID();
   const created=await extraTimeApi.request({centerId,assignmentId:session.assignmentId,workDate:session.workDate,startAt,endAt,reason:trimmed},idem);
   onSubmitted(created.data);
   close();
  }catch(err){
   const raw=err instanceof Error?err.message:"";
   setMsg(formatExtraTimeErrorVi(raw||"Không thể gửi yêu cầu tính thêm giờ."));
  }finally{
   setBusy(false);
  }
 }
 return <AppSheet title="Yêu cầu tính thêm giờ" onClose={()=>{if(!busy)close()}}>
  <div className={styles.extraSheetMeta}>
   <strong>{card.dateLabel} · {card.shiftLabel}</strong>
   <span>{centerName} · Phân công: {card.scheduledRange??"Ngoài lịch"} · Chấm công: {card.effectiveClockRange}</span>
  </div>
  {!eligibility.eligible?<p role="alert" className={styles.hoursExplain}>{eligibility.reason}</p>:<>
   <p className={styles.hoursSummarySub}>Chọn khoảng chênh lệch ngoài giờ ca phân công (không gửi xuyên giờ chuẩn):</p>
   <div className={styles.extraIntervalGroup} role="group" aria-label="Khoảng thêm giờ hợp lệ">
    {eligibility.intervals.map((item,idx)=><button key={item.kind+":"+item.startAt} type="button" aria-pressed={idx===pickedIdx} className={idx===pickedIdx?`${styles.monthChip} ${styles.monthChipActive}`:styles.monthChip} onClick={()=>pickInterval(idx)}>
     {item.label}: {item.startTime}–{item.endTime} ({item.durationMinutes}p)
    </button>)}
   </div>
   <div className={styles.extraTimeInputGrid}>
    <label className={styles.label}>Từ giờ<input type="time" disabled={busy} min={picked?.startTime} max={picked?.endTime} value={startTime} onChange={e=>setStartTime(e.target.value)}/></label>
    <label className={styles.label}>Đến giờ<input type="time" disabled={busy} min={picked?.startTime} max={picked?.endTime} value={endTime} onChange={e=>setEndTime(e.target.value)}/></label>
   </div>
   <label className={styles.label}>Lý do tính thêm giờ (bắt buộc)<textarea disabled={busy} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Ví dụ: hỗ trợ phụ huynh / dọn lớp sau giờ học"/></label>
   {msg&&<p role="status">{msg}</p>}
   <div className={styles.unscheduledActions}>
    <AppButton disabled={busy||reason.trim().length<10} onClick={()=>void submit()}>{busy?"Đang gửi…":"Gửi yêu cầu"}</AppButton>
    <AppButton variant="secondary" disabled={busy} onClick={close}>Đóng</AppButton>
   </div>
  </>}
 </AppSheet>;
}


/** The approved history sheet keeps its existing rows and controls. Local review never fetches. */
function OwnIncomeHistoryRows({initial,centerId,review}:{initial:OwnIncomePage|null;centerId:string;review:boolean}){
 const [result,setResult]=useState<{initial:OwnIncomePage;page?:OwnIncomePage;error?:string}|null>(null);
 useEffect(()=>{
  if(review||!initial||initial.nextOffset===null)return;
  let active=true;
  void loadRemainingOwnIncome(centerId,initial,()=>active).then(page=>{
   if(active&&page)setResult({initial,page});
  }).catch(error=>{
   if(active)setResult({initial,error:error instanceof Error?error.message:"Không thể tải thêm kỳ lương."});
  });
  return()=>{active=false};
 },[centerId,initial,review]);
 const matched=!review&&result?.initial===initial?result:null;
 const page=matched?.page??initial;
 const loading=!review&&initial?.nextOffset!=null&&!matched;
 return <>{page?.data.map(period=><div className={styles.moneyRow} key={period.periodId}><span>{period.name}</span><strong>{formatIncome(period.amountMinor)}</strong><small>{period.status}</small></div>)}{page?.data.length===0&&<p>Chưa có kỳ thu nhập.</p>}{loading?<TosReadSkeleton label="Đang tải các kỳ lương trước" shape="list"/>:matched?.error?<p role="alert">{matched.error}</p>:null}{page?.nextOffset!=null&&!loading&&<p>Còn kỳ thu nhập chưa tải.</p>}</>;
}

function TimeReviewSheet({centerId,rows,close}:{centerId:string;rows:readonly TimekeepingSession[];close:()=>void}){
 const sessions=rows.filter(r=>r.centerId===centerId&&r.status==="CLOSED");
 const [id,select]=useState(""),[reason,describe]=useState(""),[busy,setBusy]=useState(false);
 const [message,report]=useState("");
 const [receipts,setReceipts]=useState<import("@/lib/workforce-api").TimeReviewReceipt[]>([]);
 const lock=useRef(false);
 const valid=sessions.some(row=>row.id===id);
 useEffect(()=>{
  let active=true;
  setReceipts([]);report("");
  if(valid)void workforceApi.timeReviews(centerId,id).then(({data})=>{if(active&&!lock.current)setReceipts(data)})
   .catch(()=>{if(active&&!lock.current)report("Chưa tải được các yêu cầu đã gửi.")});
  return()=>{active=false};
 },[centerId,id,valid]);
 async function send(){
  const text=reason.trim();
  if(lock.current||!valid||text.length<3||text.length>500)return;
  lock.current=true;setBusy(true);report("");
  try{
   const written=await workforceApi.submitTimeReview(centerId,id,text);
   const receipt=written.data.find(r=>r.reason===text);
   const {data}=await workforceApi.timeReviews(centerId,id);
   if(!receipt||!data.some(r=>r.id===receipt.id&&r.reason===text))throw Error("REVIEW_NOT_CONFIRMED");
   setReceipts(data);describe("");report("Đã ghi nhận yêu cầu. Giờ công chưa thay đổi.");
  }catch{report("Chưa xác nhận được yêu cầu. Kiểm tra lại trước khi gửi tiếp.")}
  finally{lock.current=false;setBusy(false)}
 }
 return <AppSheet title="Yêu cầu điều chỉnh" onClose={()=>{if(!busy)close()}}>
  {!sessions.length?<p>Chưa có phiên đã kết thúc trong tháng này.</p>:<>
   <label className={styles.label}>Phiên chấm công<select disabled={busy} value={id} onChange={e=>{select(e.target.value);describe("");setReceipts([])}}>
    <option value="">Chọn phiên cần điều chỉnh</option>
    {sessions.map(row=><option key={row.id} value={row.id}>{row.workDate} · {new Date(row.checkInAt).toLocaleTimeString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"})}</option>)}
   </select></label>
   <label className={styles.label}>Mô tả yêu cầu<textarea disabled={busy} maxLength={500} value={reason} onChange={e=>describe(e.target.value)} /></label>
   <AppButton disabled={!valid||busy||reason.trim().length<3} onClick={send}>{busy?"Đang xác nhận…":"Gửi yêu cầu"}</AppButton>
   <p role="status">{message}</p>
   {valid&&receipts.length>0&&<><h3>Yêu cầu đã gửi</h3>{receipts.map(r=><p key={r.id}>{new Date(r.createdAt).toLocaleString("vi-VN")} · {r.reason}</p>)}</>}
  </>}
 </AppSheet>
}
