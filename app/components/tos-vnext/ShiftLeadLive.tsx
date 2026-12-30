"use client";
import {useEffect,useRef,useState} from "react";
import {loadLive,submitDuty,type Live} from "@/lib/shift-lead-live";
import type {ShiftLeadEntryProof} from "@/lib/tos-shift-lead-entry";
import {TosVNextCard,TosVNextHeading,TosVNextButton} from "../tos-ds";
import css from "./shift-lead-workspace.module.css";

const clock=(v:string)=>new Date(v).toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Ho_Chi_Minh"});
export function useShiftLeadLive(scope?:ShiftLeadEntryProof){
 const [data,setData]=useState<Live|null>(null),[busy,setBusy]=useState(!!scope),[error,setError]=useState("");
 const lock=useRef(false);
 useEffect(()=>{
  if(!scope)return;
  const activeScope=scope;
  let active=true;
  const refresh=()=>{
   if(lock.current)return;
   setBusy(true);setData(null);setError("");
   void loadLive(activeScope).then(d=>{if(active)setData(d)}).catch(()=>{if(active)setError("Không xác minh được ca đang mở. Kiểm tra kết nối và quyền Trưởng Ca.")}).finally(()=>{if(active)setBusy(false)});
  };
  refresh();
  return ()=>{active=false};
 },[scope]);
 async function refresh(){
  if(!scope||busy||lock.current)return;
  lock.current=true;setBusy(true);setMessage("");setError("");setData(null);
  try{setData(await loadLive(scope))}
  catch{setError("Không tải được ca. Kiểm tra kết nối và quyền.")}
  finally{setBusy(false);lock.current=false}
 }
 const [note,setNote]=useState(""),[message,setMessage]=useState("");
 async function submit(action:"ack"|"handoff"){
  if(!data||!scope||busy||lock.current)return;
  if(action==="handoff"&&(note.trim().length<3||note.length>500)){
   setMessage("Nhập ghi chú bàn giao từ 3 đến 500 ký tự.");return;
  }
  lock.current=true;setBusy(true);setError("");setMessage("");
  try{
   await submitDuty(data,action,note);
   const updated=await loadLive(scope);
   setData(updated);
   const confirmed=action==="ack"
    ? updated.acknowledged&&updated.briefing?.briefingRef===data.briefing?.briefingRef&&updated.briefing?.revision===data.briefing?.revision
    : updated.handoff.receipt?.note===note.trim();
   if(confirmed&&action==="handoff")setNote("");
   setMessage(confirmed?(action==="ack"?"Đã xác nhận đọc thông tin đầu ca.":"Đã ghi nhận bàn giao ca."):"Chưa xác minh được kết quả. Làm mới để kiểm tra.");
  }catch{
   setData(null);setError("Chưa xác minh được kết quả. Làm mới để kiểm tra ca và quyền trước khi thử lại.");
  }finally{lock.current=false;setBusy(false)}
 }
 return {data,busy,error,refresh,submit,message,note,setNote};
}
export default function ShiftLeadLive({scope,tab,state}:{scope:ShiftLeadEntryProof;tab:string;state:ReturnType<typeof useShiftLeadLive>}){
 const {data,busy,error,refresh,submit,message,note,setNote}=state;
 const day=data?.reception,classes=data?.classes,board=data?.model,home=tab==="overview";
 const url=(path:string)=>path+"?centerId="+encodeURIComponent(scope.centerId);
 return <>
 <div className={css.top}><TosVNextHeading title={({overview:"Tổng quan ca",classes:"Lớp học",reception:"Tiếp tân",handover:"Bàn giao ca"} as Record<string,string>)[tab]??""} meta={scope.workDate}/><TosVNextButton variant="secondary" onClick={()=>void refresh()}>{busy?"Đang tải…":"Làm mới"}</TosVNextButton></div>
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
 {data&&board&&<>
 {home&&<><div className={css.metrics}>{[["Việc cần xử lý",board.summary.pendingCount],["Đang chặn",board.summary.blockingCount],["Đang có mặt",day?Object.keys(day.activeVisits).length:"—"]].map(([label,n])=><TosVNextCard key={label}><small>{label}</small><h2>{n}</h2></TosVNextCard>)}</div>
 <TosVNextCard><strong>Ghi chú ca từ BO</strong><p className={css.shiftNote}>{data.assignment?data.assignment.note?.trim()||"Không có ghi chú.":"Chưa đọc được phân công ca."}</p></TosVNextCard></>}
 {home&&<TosVNextCard>
 {data.briefing&&<><strong>Thông tin đầu ca</strong>{data.briefing.items.map(i=><p key={i.key}>{i.critical?"⚠ ":""}{i.label} · {i.value}</p>)}{data.acknowledged?<p>Đã xác nhận đọc</p>:<TosVNextButton onClick={()=>void submit("ack")}>{busy?"Đang xử lý…":"Xác nhận đã đọc"}</TosVNextButton>}</>}
 <h3>Việc của tôi</h3>{!board.ownDuties.length&&<p>Không có việc được trả về.</p>}{board.ownDuties.map(d=><div key={d.obligationId} className={css.item}><div><strong>{d.type}</strong><small>{d.dueAt?"Hạn "+clock(d.dueAt):d.sourceDomain}</small></div><span>{d.blocking&&["PENDING","BLOCKED"].includes(d.status)?"Đang chặn · ":""}{d.status}</span></div>)}
 {board.handoff.unavailableSources.map(s=><p key={s}>Chưa tải được {s}</p>)}</TosVNextCard>}
 {(home||tab==="classes")&&<TosVNextCard><div className={css.top}><strong>Lớp trong ngày theo quyền xem</strong><a href={url("/tos/classroom")}>Mở Lớp học</a></div>
 {!classes?<p>Không tải được lớp. Kiểm tra quyền hoặc kết nối.</p>:<>
 {classes.occurrences.length===0&&<p>Không có lớp hiển thị.</p>}
 {classes.occurrences.map(c=><div className={css.item} key={c.teachingContextKey}><div><strong>{c.operationalName}</strong><small>{c.occurrence.localInterval?.startsAt} – {c.occurrence.localInterval?.endsAt}</small></div><span>{c.dayStatus?.closedAt?"Đã đóng":c.dayStatus?.openedAt?"Đang mở":"Chưa mở"}</span></div>)}
 {!!(classes.diagnostics.length||classes.suppressed.length)&&<p>Có lịch cần kiểm tra trong Lớp học.</p>}</>}</TosVNextCard>}
 {(home||tab==="reception")&&<TosVNextCard><div className={css.top}><strong>Tiếp tân trong ngày</strong><a href={url("/tos/reception/overview")}>Mở Tiếp tân</a></div>
 {!day?<p>Không tải được lượt đến và về. Kiểm tra quyền hoặc kết nối.</p>:<>
 {day.hasRosterConflict&&<p role="alert">Có xung đột danh sách học viên.</p>}
 {!!day.unresolvedRegistrations&&<p>{day.unresolvedRegistrations} đăng ký cần xử lý</p>}
 {!home&&<><h3>Đang có mặt ({Object.keys(day.activeVisits).length})</h3>{Object.values(day.activeVisits).map(v=><div key={v.id} className={css.item}>{v.displayName}<span>{clock(v.checkedInAt)}</span></div>)}</>}
 <h3>Lượt đến và về</h3>{!day.events.length&&<p>Chưa có lượt nào.</p>}{day.events.slice(0,home?5:undefined).map(e=><div key={e.id} className={css.item}>{e.displayName}<span>{e.kind==="ARRIVAL"?"Đến":"Về"} · {clock(e.occurredAt)}</span></div>)}</>}</TosVNextCard>}
 {tab==="handover"&&<TosVNextCard>{board.handoff.blockers.map((b,i)=><p key={i}>{b.code} · {b.sourceDomain}</p>)}{board.handoff.unavailableSources.map(s=><p key={s}>Chưa tải được {s}</p>)}
 {data.handoff.receipt?<><strong>Đã bàn giao lúc {clock(data.handoff.receipt.recordedAt)}</strong><p>{data.handoff.receipt.note}</p></>:data.handoff.ready?<><label>Ghi chú bàn giao<textarea style={{display:"block",width:"100%",boxSizing:"border-box",font:"inherit"}} rows={3} readOnly={busy} maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label><TosVNextButton onClick={()=>void submit("handoff")}>{busy?"Đang xử lý…":"Xác nhận bàn giao"}</TosVNextButton></>:<p>Ca chưa đủ điều kiện bàn giao.</p>}</TosVNextCard>}
 </>}
 </>;
}
