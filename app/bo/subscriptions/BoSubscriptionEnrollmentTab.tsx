"use client";
import {useCallback,useEffect,useMemo,useRef,useState,type FormEvent} from "react";
import {BoApiError} from "@/lib/bo-api";
import {scopedEnrollmentClient} from "@/lib/bo-subscription-enrollment-client";
import {readSubscriptionCenterDetail} from "@/lib/bo-subscription-center-detail-client";
import {assertCenterDetail,loadSubscriptionEnrollmentCatalog} from "@/lib/pap1334-native-subscription-read";
import type {BoLearnerSubscription,BoRunningClass,BoCenter} from "@/lib/bo-model";
import {BoDataGrid,BoDataGridCanonicalId,BoDataGridStatus,type BoDataGridColumn} from "@/app/bo/components/data-grid";
import {useBoDialog} from "@/app/bo/components/registration/useBoDialog";
import {BoQuickView} from "@/app/bo/components/registration/BoQuickView";
import {subscriptionModule} from "@/app/bo/components/registration/BoStudentSubscriptionRelation";
import {enrollmentStatus,todayInHouseTimeZone,isEligibleClass,isActiveCenter,type BoEnrollmentRecord,type BoEnrollmentPlacementState,type BoEnrollmentCapacity} from "@/lib/bo-enrollment-contract";
import styles from "./subscription-enrollment.module.css";
import {PropertySections} from "@/app/components/workspace-renderer/Properties";
import {useBoEditPermission} from "@/app/bo/components/useBoEditPermission";
import type {BoField} from "@/lib/bo-registration";
type Ready={state:"ready";subscription:BoLearnerSubscription;enrollments:BoEnrollmentRecord[];placement:BoEnrollmentPlacementState;classes:BoRunningClass[];centers:BoCenter[]};
type Load=Ready|{state:"loading"}|{state:"error"|"permission";message:string};
type Action="attach"|"transfer";
type Pending={action:Action|"schedule";rowId?:string;classId?:string;date:string;reason:string;time?:string;minutes?:number;key:string;policyEffectiveAt:string};
const enrollmentModule={...subscriptionModule,label:"Enrollment",fields:subscriptionModule.fields.filter(f=>f.key==="id").map(f=>({...f,label:"Enrollment ID"}))};
function enrollmentProperties(editing:boolean):BoField[]{
 const fields:BoField[]=[
  {key:"runningClass",label:"Running Class",type:"text",icon:"▦",w:160,readonly:true},
  {key:"classWindow",label:"Khung giờ ca",type:"text",icon:"◷",w:160,readonly:true},
  {key:"effectiveFrom",label:"Hiệu lực từ",type:"text",icon:"▦",w:160,readonly:true},
  {key:"effectiveUntil",label:"Đến trước ngày",type:"text",icon:"▦",w:160,readonly:true},
  {key:"predecessor",label:"Enrollment trước",type:"text",icon:"#",w:160,readonly:true},
  {key:"transition",label:"Chuyển tiếp",type:"text",icon:"↗",w:160,readonly:true},
  {key:"version",label:"Version",type:"text",icon:"#",w:160,readonly:true},
  {key:"personalStart",label:"Giờ vào lớp",type:"text",icon:"◷",w:160},
  {key:"personalEnd",label:"Giờ kết thúc",type:"text",icon:"◷",w:160}
 ];
 if(editing)fields.push({key:"scheduleEffective",label:"Áp dụng từ",type:"date",icon:"▦",w:160});
 return fields;
}
function localMinute(value:string|null|undefined):number|null {
 if(!value||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return null;
 return Number(value.slice(0,2))*60+Number(value.slice(3));
}
function clock(value:number):string{
 if(!Number.isInteger(value)||value<0||value>=1440)return "";
 return String(Math.floor(value/60)).padStart(2,"0")+":"+String(value%60).padStart(2,"0");
}
function enrollmentTimes(r:BoEnrollmentRecord,cls?:BoRunningClass):[string,string]{
 if(cls&&cls.deliveryTopology!=="FLEXIBLE_STUDIO")return [cls.startLocalTime??"—",cls.endLocalTime??"—"];
 const start=localMinute(r.plannedEntryLocalTime),duration=r.plannedDurationMinutes;
 if(start===null||typeof duration!=="number"||!Number.isInteger(duration)||duration<=0)return ["—","—"];
 const finish=clock(start+duration);
 return finish?[r.plannedEntryLocalTime!,finish]:["—","—"];
}
function nextLocalDate(date:string):string{
 const instant=new Date(date+"T00:00:00Z");instant.setUTCDate(instant.getUTCDate()+1);return instant.toISOString().slice(0,10);
}
function defaultTimes(cls:BoRunningClass|undefined):[string,string]{
 if(cls?.deliveryTopology!=="FLEXIBLE_STUDIO")return ["",""];
 const start=localMinute(cls.startLocalTime),end=localMinute(cls.endLocalTime);
 if(start===null||end===null||end<=start)return ["",""];
 const duration=cls.defaultParticipationMinutes??90;
 return [cls.startLocalTime,clock(Math.min(end,start+duration))];
}
function problem(error:unknown){if(error instanceof BoApiError&&[401,403].includes(error.status))return "Không đủ quyền trên Path/Center (401/403).";if(error instanceof BoApiError&&error.status===409)return "Core trả 409: dữ liệu, capacity hoặc version đã thay đổi.";return error instanceof Error?error.message:"Không thể xử lý Enrollment.";}
export function BoSubscriptionEnrollmentTab({subscriptionId,centerId,onChanged}:{subscriptionId:string;centerId?:string;onChanged?:()=>void}){
 if(!centerId)return <p role="status">Gói học chưa được xác thực theo cơ sở.</p>;
 return <ScopedEnrollmentTab key={subscriptionId+":"+centerId} subscriptionId={subscriptionId} centerId={centerId} onChanged={onChanged}/>;
}
function ScopedEnrollmentTab({subscriptionId,centerId,onChanged}:{subscriptionId:string;centerId:string;onChanged?:()=>void}){
 const client=useMemo(()=>scopedEnrollmentClient({subscriptionId,centerId}),[subscriptionId,centerId]);
 const [asOf]=useState(()=>todayInHouseTimeZone()),[tick,setTick]=useState(0);
 const [loadResult,setLoadResult]=useState<{tick:number;load:Load}|null>(null),[active,setActive]=useState<BoEnrollmentRecord|null>(null);
 const [action,setAction]=useState<Action|null>(null),[classId,setClassId]=useState(""),[date,setDate]=useState(()=>todayInHouseTimeZone());
 const [time,setTime]=useState(""),[endTime,setEndTime]=useState(""),[reason,setReason]=useState("");
 const [capacityResult,setCapacityResult]=useState<{key:string;state:"ready"|"error";value?:BoEnrollmentCapacity;message?:string}|null>(null);
 const [pending,setPending]=useState<Pending|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [schedule,setSchedule]=useState<{rowId:string;start:string;end:string;date:string}|null>(null);
 const lock=useRef(false),panel=useRef<HTMLElement>(null);
 const close=()=>{if(!busy){setAction(null);setActive(null);}};
 useBoDialog(Boolean(action),close,panel);
 const refresh=useCallback(()=>setTick(n=>n+1),[]);
 useEffect(()=>{const ctl=new AbortController();
 const setLoad=(load:Load)=>{if(!ctl.signal.aborted)setLoadResult({tick,load});};void Promise.all([
   readSubscriptionCenterDetail(subscriptionId,centerId,ctl.signal),client.list(ctl.signal),
   client.placement(asOf,ctl.signal),loadSubscriptionEnrollmentCatalog(centerId,ctl.signal)
 ]).then(([subscription,enrollments,placement,scope])=>{
   if(ctl.signal.aborted)return;
   const canonical=assertCenterDetail(subscription,subscriptionId,centerId);
   const centers=scope.centers.filter(c=>c.id===centerId&&isActiveCenter(c));
   if(centers.length!==1)throw new Error("Cơ sở chưa được xác thực.");
   setLoad({state:"ready",subscription:canonical,enrollments,placement,classes:scope.classes.filter(c=>c.centerId===centerId&&c.pathProgramId===canonical.pathProgramId),centers});
 }).catch(e=>{if(!ctl.signal.aborted)setLoad({state:e instanceof BoApiError&&[401,403].includes(e.status)?"permission":"error",message:problem(e)});});
 return()=>{ctl.abort();};},[subscriptionId,centerId,client,asOf,tick]);
 const load:Load=loadResult?.tick===tick?loadResult.load:{state:"loading"};
 const ready=load.state==="ready"?load:null;
 const clsById=useMemo(()=>new Map(ready?.classes.map(c=>[c.id,c])??[]),[ready]);
 const center=ready?centerId:undefined;
 const available=ready?.classes.filter(c=>c.centerId===centerId&&isEligibleClass(c,ready.subscription.pathProgramId,centerId))??[];
 const chosen=clsById.get(classId),flex=chosen?.deliveryTopology==="FLEXIBLE_STUDIO";
 const activeClass=active?clsById.get(active.runningClassId):undefined;
 const earliestScheduleDate=nextLocalDate(asOf);
 const canManageEnrollment=useBoEditPermission("membership.subscription.manage");
 const scheduleEligible=canManageEnrollment&&!!active&&!!ready&&activeClass?.deliveryTopology==="FLEXIBLE_STUDIO"&&isEligibleClass(activeClass,ready.subscription.pathProgramId,centerId)&&enrollmentStatus(active,asOf)==="CURRENT"&&["DRAFT","ACTIVE"].includes(ready.subscription.lifecycle)&&(!active.effectiveUntilExclusiveLocalDate||earliestScheduleDate<active.effectiveUntilExclusiveLocalDate);
 const scheduleStart=localMinute(schedule?.start),scheduleEnd=localMinute(schedule?.end),classStart=localMinute(activeClass?.startLocalTime),classEnd=localMinute(activeClass?.endLocalTime);
 const scheduleValid=!!schedule&&scheduleEligible&&schedule.rowId===active?.id&&scheduleStart!==null&&scheduleEnd!==null&&classStart!==null&&classEnd!==null&&scheduleStart>=classStart&&scheduleEnd<=classEnd&&scheduleStart<scheduleEnd&&/^\d{4}-\d{2}-\d{2}$/.test(schedule.date)&&schedule.date>=earliestScheduleDate&&schedule.date>active.effectiveFromLocalDate&&(!active.effectiveUntilExclusiveLocalDate||schedule.date<active.effectiveUntilExclusiveLocalDate)&&(schedule.start!==active.plannedEntryLocalTime||scheduleEnd-scheduleStart!==active.plannedDurationMinutes);
 function beginSchedule(){if(!scheduleEligible||!active||busy||pending)return;const [start,end]=enrollmentTimes(active,activeClass);setSchedule({rowId:active.id,start,end,date:earliestScheduleDate});setError("");}
 function saveSchedule(){if(!scheduleValid||!schedule||!active||busy||pending||scheduleStart===null||scheduleEnd===null)return;void execute({action:"schedule",rowId:active.id,classId:active.runningClassId,date:schedule.date,reason:"Điều chỉnh giờ học cá nhân",time:schedule.start,minutes:scheduleEnd-scheduleStart,key:crypto.randomUUID(),policyEffectiveAt:new Date().toISOString()});}
 const startMinute=localMinute(time),endMinute=localMinute(endTime);
 const windowStart=localMinute(chosen?.startLocalTime),windowEnd=localMinute(chosen?.endLocalTime);
 const minutes=startMinute!==null&&endMinute!==null?endMinute-startMinute:0;
 const validTime=!flex||(startMinute!==null&&endMinute!==null&&windowStart!==null&&windowEnd!==null&&startMinute>=windowStart&&endMinute<=windowEnd&&minutes>0);
 function selectClass(id:string){setClassId(id);const [from,to]=defaultTimes(clsById.get(id));setTime(from);setEndTime(to);setCapacityResult(null);setError("");}
 const columns:readonly BoDataGridColumn<BoEnrollmentRecord>[]=[
  {key:"runningClassId",header:"Running Class",sticky:true,width:225,render:r=>{
    const cls=clsById.get(r.runningClassId);
    const weekday=cls?.recurrenceWeekdays?.map(d=>["CN","T2","T3","T4","T5","T6","T7"][d===7?0:d]??String(d)).join(", ");
    return <span className={styles.classIdentity}><strong>{cls?.name??r.runningClassId}</strong>
      {cls?<small>{weekday?weekday+" · ":""}{cls.startLocalTime}–{cls.endLocalTime}</small>:null}</span>;
  }},
  {key:"plannedEntryLocalTime",header:"Giờ vào lớp",width:120,render:r=>enrollmentTimes(r,clsById.get(r.runningClassId))[0]},
  {key:"plannedEndLocalTime",header:"Giờ kết thúc",width:125,render:r=>enrollmentTimes(r,clsById.get(r.runningClassId))[1]},
  {key:"id",header:"Enrollment ID",width:180,render:r=><BoDataGridCanonicalId value={r.id}/>},
  {key:"effectiveFromLocalDate",header:"Hiệu lực từ",width:145,render:r=>r.effectiveFromLocalDate},
  {key:"effectiveUntilExclusiveLocalDate",header:"Đến trước ngày",width:160,render:r=>r.effectiveUntilExclusiveLocalDate??"—"},
  {key:"predecessorEnrollmentId",header:"Enrollment trước",width:180,render:r=>r.predecessorEnrollmentId?<BoDataGridCanonicalId value={r.predecessorEnrollmentId}/>: "—"},
  {key:"version",header:"Version",width:80,render:r=>r.version},
  {key:"actions",header:"Thao tác",width:145,render:r=>enrollmentStatus(r,asOf)==="CURRENT"
   ? <button type="button" className="secondary-btn" disabled={busy||!!pending} onClick={()=>open("transfer",r)}>Chuyển lớp</button>
   : <span aria-label="Không có thao tác">—</span>}
 ];
 function open(next:Action,row?:BoEnrollmentRecord){
  if(pending||busy)return;setActive(row??null);setAction(next);setError("");setNotice("");
  const first=available.find(c=>c.id!==row?.runningClassId);
  selectClass(first?.id??"");setDate(asOf);setReason("");
 }
 const readyId=ready?.subscription.id;
 const capacityKey=JSON.stringify([action,classId,date,readyId,tick,flex,time,endTime,minutes]);
 const capacity=capacityResult?.key===capacityKey?capacityResult:{state:"loading" as const,value:undefined,message:undefined};
 useEffect(()=>{if(!action||!classId||!date||!readyId||!validTime)return;
  const ctl=new AbortController();let alive=true;
  void client.capacity({runningClassId:classId,targetLocalDate:date,
   ...(flex?{plannedEntryLocalTime:time,plannedDurationMinutes:Number(minutes)}:{})},ctl.signal)
  .then(v=>{if(alive)setCapacityResult({key:capacityKey,state:"ready",value:v});}).catch(e=>{if(alive)setCapacityResult({key:capacityKey,state:"error",message:problem(e)});});
  return()=>{alive=false;ctl.abort();};
 },[action,classId,date,client,readyId,flex,time,minutes,validTime,capacityKey]);
 function createAttempt():Pending|null{
  if(!ready||!action)return null;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){setError("Ngày hiệu lực không hợp lệ.");return null;}
  if(!chosen||!isEligibleClass(chosen,ready.subscription.pathProgramId,center)||classId===active?.runningClassId||
    capacity?.state!=="ready"||capacity.value?.status==="HARD_BLOCKED"){setError("Chọn Running Class ACTIVE cùng Path/Center và chờ Core capacity hợp lệ.");return null;}
  if(!validTime){setError("Giờ học phải nằm trong khung giờ lớp; giờ kết thúc phải sau giờ vào.");return null;}
  if(action==="transfer"&&(!active||!reason.trim()||date<=active.effectiveFromLocalDate||
   active.effectiveUntilExclusiveLocalDate!==null&&date>=active.effectiveUntilExclusiveLocalDate)){setError("Cần lý do và ngày chuyển lớp thuộc hiệu lực Enrollment.");return null;}
  if(action==="attach"&&ready.placement.effectiveEnrollmentCount>=ready.placement.weeklySessionCommitment){setError("Đã đủ số lớp; không được over-place.");return null;}
  return{action,rowId:active?.id,classId,date,reason:reason.trim(),
    ...(flex?{time,minutes:Number(minutes)}:{}),key:crypto.randomUUID(),policyEffectiveAt:new Date().toISOString()};
 }
 async function execute(attempt:Pending){
  if(lock.current)return;lock.current=true;setBusy(true);setError("");setNotice("");
  try{
   // Only Core's idempotency receipt confirms this command; matching rows alone are not proof.
   if(pending)await client.list();
   const context={commandEffectiveLocalDate:attempt.date,policyEffectiveAt:attempt.policyEffectiveAt};
   if(attempt.action==="attach")await client.attach({
    runningClassId:attempt.classId!,effectiveFromLocalDate:attempt.date,
    ...(attempt.time?{plannedEntryLocalTime:attempt.time,plannedDurationMinutes:attempt.minutes}:{}),...context
   },attempt.key);
   if(attempt.action==="transfer"||attempt.action==="schedule")await client.transfer(attempt.rowId!,{
    destinationRunningClassId:attempt.classId!,transferLocalDate:attempt.date,reason:attempt.reason,
    ...(attempt.time?{plannedEntryLocalTime:attempt.time,plannedDurationMinutes:attempt.minutes}:{}),...context
   },attempt.key);
   if(attempt.action==="schedule"){
    const rows=await client.list(),successors=rows.filter(r=>r.predecessorEnrollmentId===attempt.rowId&&r.runningClassId===attempt.classId&&r.effectiveFromLocalDate===attempt.date&&r.plannedEntryLocalTime===attempt.time&&r.plannedDurationMinutes===attempt.minutes);
    if(successors.length!==1)throw new Error("Chưa xác minh được lịch học mới.");
    setActive(successors[0]!);setSchedule(null);setNotice("Đã lưu giờ học mới, áp dụng từ "+attempt.date+".");
   }else{setActive(null);setNotice("Core đã xác nhận Enrollment.");}
   setPending(null);setAction(null);refresh();onChanged?.();
  }catch(e){
   if(attempt.action==="schedule"&&e instanceof BoApiError&&[400,401,403,409,422].includes(e.status)){setPending(null);setError(problem(e));}
   else{setPending(attempt);setError(problem(e)+" Không tạo key mới: đọc lại Core và thử lại cùng lệnh.");}
   refresh();
  }
  finally{lock.current=false;setBusy(false);}
 }
 function submit(e:FormEvent){e.preventDefault();if(!action||busy||pending)return;const cmd=createAttempt();if(cmd)void execute(cmd);}
 return <section data-bo-s3-enrollment="core" className={styles.root} aria-label="Subscription Enrollment">
  <div className={styles.heading}>
   <div>
    <h3>Enrollment {ready?<span className={styles.count}>{ready.placement.effectiveEnrollmentCount} / {ready.placement.weeklySessionCommitment} lớp</span>:null}</h3>
    {ready?<div className={styles.summary}>
      <BoDataGridStatus value={ready.placement.placementState==="PLACED"?"Đã phân lớp":ready.placement.placementState==="PARTIALLY_PLACED"?"Phân lớp một phần":"Chưa phân lớp"}
       tone={ready.placement.placementState==="PLACED"?"success":ready.placement.placementState==="PARTIALLY_PLACED"?"warning":"neutral"}/>
    </div>:null}
   </div>
   <div className={styles.buttons}>
    <button className="primary-btn" type="button" disabled={!ready||!center||busy||!!pending||!["DRAFT","ACTIVE"].includes(ready.subscription.lifecycle)||ready.placement.effectiveEnrollmentCount>=ready.placement.weeklySessionCommitment} onClick={()=>open("attach")}>＋ Gắn lớp</button>
   </div>
  </div>
  {notice?<p role="status">{notice}</p>:null}
  {error?<p role="alert" className={styles.alert}>{error}</p>:null}
  <BoDataGrid caption="Subscription Enrollments" rows={ready?.enrollments??[]} rowKey={r=>r.id} columns={columns}
    state={load.state==="ready"?"ready":load.state} stateMessage={load.state==="error"||load.state==="permission"?load.message:undefined}
    rowsAlreadyFiltered quickViewOpener onRowOpen={row=>{if(!busy&&!pending){setSchedule(null);setError("");setActive(row);}}} selectedRowKey={active?.id}
    onRefresh={refresh} resultLabel={ready?ready.enrollments.length+" Enrollment":undefined}
    emptyTitle="Chưa có Enrollment" emptyMessage="Chọn Gắn lớp để chọn Running Class hợp lệ."/>
  {active&&!action?<BoQuickView module={enrollmentModule} record={{id:active.id,name:clsById.get(active.runningClassId)?.name??active.runningClassId}}
    onClose={()=>{if(!busy&&!pending){setSchedule(null);setActive(null);}}} hideDetailAction
    extraSection={<>
      <PropertySections variant="drawer" fields={enrollmentProperties(schedule?.rowId===active.id)} record={{
        id:active.id,name:activeClass?.name??active.runningClassId,runningClass:activeClass?.name??active.runningClassId,
        classWindow:activeClass?activeClass.startLocalTime+"–"+activeClass.endLocalTime:"—",
        effectiveFrom:active.effectiveFromLocalDate,effectiveUntil:active.effectiveUntilExclusiveLocalDate??"—",
        predecessor:active.predecessorEnrollmentId??"—",transition:active.transitionKind??"—",version:String(active.version),
        personalStart:enrollmentTimes(active,activeClass)[0],personalEnd:enrollmentTimes(active,activeClass)[1],scheduleEffective:schedule?.date??""
      }} sections={[{id:"enrollment",label:"Thông tin Enrollment",fields:enrollmentProperties(schedule?.rowId===active.id).map(f=>f.key)}]}
        canEdit={field=>scheduleEligible&&(["personalStart","personalEnd"].includes(field.key)||field.key==="scheduleEffective"&&!!schedule)}
        onEdit={()=>beginSchedule()}
        directControl={field=>schedule?.rowId===active.id?(
          field.key==="personalStart"?<input className="property-control edit-input" aria-label="Giờ vào lớp" type="time" value={schedule.start} min={activeClass?.startLocalTime} max={activeClass?.endLocalTime} disabled={busy||!!pending} onChange={e=>setSchedule({...schedule,start:e.target.value})}/>:
          field.key==="personalEnd"?<input className="property-control edit-input" aria-label="Giờ kết thúc" type="time" value={schedule.end} min={activeClass?.startLocalTime} max={activeClass?.endLocalTime} disabled={busy||!!pending} onChange={e=>setSchedule({...schedule,end:e.target.value})}/>:
          field.key==="scheduleEffective"?<input className="property-control edit-input" aria-label="Áp dụng từ" type="date" min={earliestScheduleDate} value={schedule.date} disabled={busy||!!pending} onChange={e=>setSchedule({...schedule,date:e.target.value})}/>:undefined):undefined}/>
      <section className="property-section">
      {schedule?.rowId===active.id&&scheduleEligible?<><p role="status">Giữ nguyên lịch sử và Running Class. Giờ học mới có hiệu lực từ ngày đã chọn.</p>
        <div className={styles.buttons}><button type="button" className="secondary-btn" disabled={busy||!!pending} onClick={()=>{setSchedule(null);setError("");}}>Hủy</button><button type="button" className="primary-btn" disabled={!scheduleValid||busy||!!pending} onClick={saveSchedule}>Lưu giờ học</button></div></>:null}{error?<p role="alert" className={styles.alert}>{error}</p>:null}
      {pending?.action==="schedule"?<button type="button" className="secondary-btn" disabled={busy} onClick={()=>void execute(pending)}>Đọc lại Core / thử lại cùng key</button>:null}
      {enrollmentStatus(active,asOf)==="CURRENT"&&!schedule?<div className={styles.buttons}>
        <button type="button" className="secondary-btn" disabled={!!pending||busy} onClick={()=>open("transfer",active)}>Chuyển lớp</button>
      </div>:null}
    </section></>}
    />:null}
  {action?<><div className="drawer-scrim visible" aria-hidden="true" onClick={close}/>
    <aside className="drawer open" ref={panel} role="dialog" aria-modal="true" aria-labelledby="s3-title">
      <div className="drawer-top"><div className="drawer-header-copy"><span className="drawer-path">Subscription · Enrollment</span>
       <h2 id="s3-title" className="drawer-record-title">{action==="attach"?"Gắn lớp":"Chuyển lớp"}</h2>
      </div><button type="button" className="drawer-close" aria-label="Đóng" disabled={busy||!!pending} onClick={close}>×</button></div>
      <form id="s3-form" className="drawer-content" onSubmit={submit}>
       {action?<><div className="property-row"><label htmlFor="s3-class">Running Class</label>
         <select id="s3-class" className="edit-input" value={classId} disabled={busy||!!pending} onChange={e=>selectClass(e.target.value)}>
           <option value="">Chọn Running Class</option>
           {available.filter(c=>c.id!==active?.runningClassId).map(c=><option key={c.id} value={c.id}>{c.name} · {c.startLocalTime}–{c.endLocalTime}</option>)}
         </select></div>
         <div className="property-row"><label htmlFor="s3-date">{action==="transfer"?"Ngày chuyển lớp":"Hiệu lực từ"}</label>
          <input id="s3-date" className="edit-input" type="date" value={date} disabled={busy||!!pending} onChange={e=>setDate(e.target.value)}/></div></>:null}
       {flex?<><div className="property-row"><label htmlFor="s3-class-window">Khung giờ lớp</label><output id="s3-class-window">{chosen?.startLocalTime}–{chosen?.endLocalTime}</output></div>
         <div className="property-row"><label htmlFor="s3-time">Giờ vào</label>
         <input id="s3-time" className="edit-input" type="time" value={time} required min={chosen?.startLocalTime} max={chosen?.endLocalTime} onChange={e=>setTime(e.target.value)} disabled={busy||!!pending} aria-invalid={!validTime} aria-describedby="s3-time-summary"/></div>
         <div className="property-row"><label htmlFor="s3-end-time">Giờ kết thúc</label>
         <input id="s3-end-time" className="edit-input" type="time" value={endTime} required min={chosen?.startLocalTime} max={chosen?.endLocalTime} onChange={e=>setEndTime(e.target.value)} disabled={busy||!!pending} aria-invalid={!validTime} aria-describedby="s3-time-summary"/></div>
         <div className="property-row"><label htmlFor="s3-time-summary">Thời lượng</label><output id="s3-time-summary" aria-live="polite">{validTime?time+"–"+endTime+" · "+minutes+" phút":"Giờ học phải nằm trong khung giờ lớp và giờ kết thúc phải sau giờ vào."}</output></div></>:null}
       {action==="transfer"?<div className="property-row"><label htmlFor="s3-reason">Lý do chuyển lớp</label>
         <textarea id="s3-reason" className="edit-input" value={reason} required disabled={busy||!!pending} onChange={e=>setReason(e.target.value)}/></div>:null}
       {action?<p role="status">Core capacity: {!validTime?"Chờ giờ học hợp lệ":capacity?.state==="ready"?capacity.value?.status:capacity?.state==="error"?capacity.message:capacity?.state==="loading"?"Đang kiểm tra…":"Chọn lớp/ngày"}</p>:null}
       {error?<p role="alert" className={styles.alert}>{error}</p>:null}
      </form>
      <div className="drawer-footer"><div className="lab-bottom">
       <button className="secondary-btn" type="button" disabled={busy||!!pending} onClick={close}>Hủy</button>
       <button className="primary-btn" type="submit" form="s3-form" disabled={busy||!!pending||!validTime||(capacity?.state!=="ready"||capacity.value?.status==="HARD_BLOCKED")}>Xác nhận qua Core</button>
       {pending?<button className="secondary-btn" type="button" disabled={busy} onClick={()=>void execute(pending)}>Đọc lại Core / thử lại cùng key</button>:null}
      </div></div>
    </aside></>:null}
  {pending&&!action&&pending.action!=="schedule"?<button type="button" className="secondary-btn" disabled={busy} onClick={()=>void execute(pending)}>Kiểm tra lệnh chưa xác nhận</button>:null}
 </section>;
}
