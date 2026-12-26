"use client";
import TosReadSkeleton from "./TosReadSkeleton";
import {useEffect,useRef,useState} from "react";
import {AppButton} from "../tos-ds";
import {workforceApi,type Availability,type ShiftTemplate,type WorkforceWindowDecision} from "@/lib/workforce-api";
import {shiftWeek} from "@/lib/tos-vnext-shift-view-model";
import styles from "./shift.module.css";

type ReadState={centerId:string;weekStart:string;weekId:string|null;window:WorkforceWindowDecision|null;submission:Availability|null};
type EditState={centerId:string;weekId:string;submission:Availability;templates:ShiftTemplate[];window:WorkforceWindowDecision};
function errorText(cause:unknown){return cause instanceof Error&&/not permitted|403|chưa được cấp quyền/i.test(cause.message)?"Bạn chưa có quyền đăng ký ca tại cơ sở này.":cause instanceof Error?cause.message:"Không thể tải dữ liệu đăng ký."}

/** PAP-1136: staff-own registration, never an assigned shift. All Center and week IDs are Core-authorized. */
export function TosVNextAvailability({centerId,weekStart,weekEnd,selectedDate}:{
 centerId:string;weekStart:string;weekEnd:string;selectedDate:string
}){
 const [read,setRead]=useState<ReadState|null>(null);
 const [readError,setReadError]=useState("");
 const [edit,setEdit]=useState<EditState|null>(null);
 const [editDate,setEditDate]=useState(selectedDate);
 const [open,setOpen]=useState(false);
 const [busy,setBusy]=useState(false);
 const [actionError,setActionError]=useState("");
 const [actionNotice,setActionNotice]=useState("");
 const scoped=read?.centerId===centerId&&read.weekStart===weekStart?read:null;
 const editable=Boolean(scoped?.weekId&&scoped.window?.state==="OPEN"&&scoped.window.availabilityRegistrationOpen&&scoped.submission?.status!=="VOIDED");
 const editScope=edit?.centerId===centerId&&edit.weekId===scoped?.weekId?edit:null;
 const dialog=useRef<HTMLDialogElement>(null);
 const trigger=useRef<HTMLButtonElement|null>(null);
 const [sending,setSending]=useState(false);
 const [retry,setRetry]=useState(0);
 const [editingSubmitted,setEditingSubmitted]=useState(false);
 const [confirmed,setConfirmed]=useState(false);
 const confirmationTitle=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  if(confirmed)confirmationTitle.current?.focus();
 },[confirmed]);
 const visible=open&&Boolean(editScope);
 useEffect(()=>{
  const node=dialog.current;
  if(!visible||!node)return;
  const root=document.documentElement;
  const overflow=root.style.overflow;
  node.showModal();
  root.style.overflow="hidden";
  return()=>{
   node.close();
   root.style.overflow=overflow;
   trigger.current?.focus({preventScroll:true});
  };
 },[visible]);
 function close(){
  if(!busy){setOpen(false);setConfirmed(false);setActionError("");setActionNotice("")}
 }
 const dates=shiftWeek(weekStart);
 useEffect(()=>{
  let live=true;setReadError("");
  async function load(){
   try{
    const [context,weeks]=await Promise.all([workforceApi.context(),workforceApi.availabilityWeeks(centerId)]);
    if(!live)return;
    if(!context.data.staffMemberId||!context.data.centers.some(c=>c.id===centerId))throw new Error("Tài khoản chưa được cấp quyền đăng ký tại cơ sở này.");
    const matched=context.data.termWeeks.find(w=>w.startDate===weekStart&&w.endDate===weekEnd&&weeks.data.includes(w.id));
    if(!matched){setRead({centerId,weekStart,weekId:null,window:null,submission:null});return}
    const [window,submission]=await Promise.all([workforceApi.availabilityWindow(centerId,matched.id),workforceApi.availability(centerId,matched.id)]);
    if(live)setRead({centerId,weekStart,weekId:matched.id,window:window.data,submission:submission.data});
   }catch(e){if(live){setRead(null);setReadError(errorText(e))}}
  }
  void load();
  return()=>{live=false};
 },[centerId,weekStart,weekEnd,retry]);
 async function begin(){
  if(!scoped?.weekId||!editable||busy)return;
  setBusy(true);setActionError("");setActionNotice("");
  try{
   const result=await workforceApi.availabilityDraft(centerId,scoped.weekId);
   const {submission,templates,window}=result.data;
   if(submission.centerId!==centerId||submission.termWeekId!==scoped.weekId||submission.status==="VOIDED"||window.state!=="OPEN")throw new Error("Đăng ký không còn khả dụng trong tuần và cơ sở này.");
   setEditingSubmitted(scoped.submission?.status==="SUBMITTED"||submission.status==="SUBMITTED");
   setEdit({centerId,weekId:scoped.weekId,submission,templates,window});
   setRead({...scoped,submission,window});setEditDate(selectedDate);setOpen(true);
  }catch(e){setActionError(errorText(e))}
  finally{setBusy(false)}
 }
 async function toggle(templateId:string){
  if(!editScope||!editable||busy||editScope.window.state!=="OPEN"||editScope.submission.status==="VOIDED")return;
  const existing=editScope.submission.items;
  const items=existing.some(x=>x.workDate===editDate&&x.shiftTemplateId===templateId)
   ? existing.filter(x=>!(x.workDate===editDate&&x.shiftTemplateId===templateId))
   : [...existing,{workDate:editDate,shiftTemplateId:templateId}];
  setBusy(true);setActionError("");setActionNotice("");
  try{
   const result=await workforceApi.replaceAvailability({centerId,termWeekId:editScope.weekId,submissionId:editScope.submission.id,expectedVersion:editScope.submission.version,items});
   if(result.data.id!==editScope.submission.id||result.data.centerId!==centerId||result.data.termWeekId!==editScope.weekId)throw new Error("Core trả về đăng ký không khớp ngữ cảnh.");
   setEdit({...editScope,submission:result.data});setRead({...scoped!,submission:result.data});setActionNotice("Đã lưu thay đổi.");
  }catch(e){setActionError(errorText(e))}
  finally{setBusy(false)}
 }
 async function submit(){
  if(!editScope||!editable||busy||editScope.submission.status==="VOIDED"||!editScope.submission.items.length)return;
  setBusy(true);setActionError("");setActionNotice("");
  try{
   setSending(true);
   const result=await workforceApi.submitAvailability({centerId,termWeekId:editScope.weekId,submissionId:editScope.submission.id,expectedVersion:editScope.submission.version});
   if(result.data.id!==editScope.submission.id||result.data.centerId!==centerId||result.data.termWeekId!==editScope.weekId||result.data.status!=="SUBMITTED")throw new Error("Core chưa xác nhận trạng thái SUBMITTED.");
   setEdit({...editScope,submission:result.data});setRead({...scoped!,submission:result.data});setConfirmed(true);
  }catch(e){setActionError(errorText(e))}
  finally{setBusy(false);setSending(false)}
 }
 const formatDate=(iso:string)=>iso.split("-").reverse().join("/");
 const weekLabel=formatDate(weekStart).slice(0,weekStart.slice(0,7)===weekEnd.slice(0,7)?2:weekStart.slice(0,4)===weekEnd.slice(0,4)?5:10)+"–"+formatDate(weekEnd);
 const count=editScope?.submission.items.length??0;
 const submitted=editScope?.submission.status==="SUBMITTED";
 const status=scoped?.submission?.status;
 return <>
  {readError&&<p role="alert">{readError} <AppButton variant="quiet" onClick={()=>setRetry(n=>n+1)}>Thử lại</AppButton></p>}
  {!scoped&&!readError&&<TosReadSkeleton label="Đang kiểm tra đăng ký ca" shape="card"/>}
  {scoped&&!scoped.weekId&&<p>Tuần này chưa mở đăng ký ca cho nhân sự tại cơ sở.</p>}
  {scoped?.weekId&&<p role="status">Đăng ký tuần: {status==="VOIDED"?"Đã hủy":status==="SUBMITTED"?"Đã gửi đăng ký":status==="DRAFT"?"Bản nháp":"Chưa đăng ký"} · {scoped.window?.state==="OPEN"?"Đang mở":"Đã khóa"}</p>}
  {scoped?.weekId&&!editable&&<p>Đăng ký không thể chỉnh trong trạng thái hiện tại.</p>}
  {scoped?.weekId&&<AppButton disabled={!editable||busy} onClick={event=>{trigger.current=event.currentTarget;void begin()}}>{busy?"Đang tải danh sách ca…":status==="SUBMITTED"?"Chỉnh đăng ký ca":"Đăng ký ca"}</AppButton>}
  {actionError&&!open&&<p role="alert">{actionError}</p>}
  {visible&&editScope&&<dialog ref={dialog} className={styles.registration} aria-labelledby="registration-title"
   onCancel={event=>{event.preventDefault();close()}}>
   {confirmed?<div className={styles.registrationFooter}>
    <h2 id="registration-title" tabIndex={-1} ref={confirmationTitle}>
     {editingSubmitted?"Đã cập nhật đăng ký ca":"Đã gửi đăng ký ca"}
    </h2>
    <p>Tuần {weekLabel} · {count} ca</p>
    <p>Quản lý sẽ xác nhận lịch làm việc sau.</p>
    <AppButton onClick={close}>Đóng lại</AppButton>
   </div>:<>
   <div className={styles.registrationTop}>
    <div><h2 id="registration-title">Đăng ký ca làm</h2><p>Tuần {weekLabel}</p></div>
    <AppButton variant="quiet" aria-label="Đóng" disabled={busy} onClick={close}>×</AppButton>
   </div>
   <div className={styles.registrationBody}>
    <p>Chọn các ca bạn có thể làm trong tuần. Quản lý sẽ xác nhận lịch làm việc sau.</p>
    <div className={styles.registrationDays} role="group" aria-label="Ngày đăng ký ca">
     {dates.map(day=>{
      const picked=editScope.submission.items.some(item=>item.workDate===day.date);
      return <AppButton key={day.date} variant={editDate===day.date?"primary":"quiet"}
       aria-pressed={editDate===day.date} data-picked={picked}
       aria-label={day.label+" "+formatDate(day.date)+(picked?", đã chọn ca":"")}
       disabled={busy} onClick={()=>setEditDate(day.date)}>
       <span>{day.label}</span><strong>{day.date.slice(-2)}</strong>
      </AppButton>
     })}
    </div>
    <h3>{["Thứ Hai","Thứ Ba","Thứ Tư","Thứ Năm","Thứ Sáu","Thứ Bảy","Chủ nhật"][dates.findIndex(day=>day.date===editDate)]}, {formatDate(editDate).slice(0,5)}</h3>
    {!editScope.templates.length&&<p>Ngày này chưa có ca để đăng ký. Hãy chọn ngày khác.</p>}
    {editScope.templates.map(t=>{
     const selected=editScope.submission.items.some(x=>x.workDate===editDate&&x.shiftTemplateId===t.id);
     return <AppButton key={t.id} variant={selected?"primary":"secondary"} aria-pressed={selected}
      disabled={busy||!editable} onClick={()=>void toggle(t.id)}>
      <span>{selected?"✓ ":""}{t.displayLabel} · {t.startLocalTime}–{t.endLocalTime}</span>
     </AppButton>
    })}
   </div>
   <div className={styles.registrationFooter}>
    <p role="status">{submitted?"Đã gửi đăng ký":"Bản nháp"} · {count?"Đã chọn "+count+" ca trong tuần":"Chưa chọn ca nào"}</p>
    {actionNotice&&!submitted&&<p role="status">{actionNotice}</p>}
    {actionError&&<p role="alert">{actionError}</p>}
    <AppButton disabled={busy||!editable||!count} onClick={()=>void submit()}>
     {sending?"Đang gửi…":busy?"Đang lưu…":editingSubmitted?"Gửi lại đăng ký":"Gửi đăng ký"}
    </AppButton>
   </div>
   </>}
  </dialog>}
 </>;
}
