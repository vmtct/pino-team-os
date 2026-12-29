"use client";
import ShiftChecks from "./ShiftChecks";
import {useEffect,useRef,useState} from "react";
import {loadLive,submitDuty,type Live} from "@/lib/shift-lead-live";
import type {ShiftLeadEntryProof} from "@/lib/tos-shift-lead-entry";
import {TosVNextCard,TosVNextHeading,TosVNextButton} from "../tos-ds";
import css from "./shift-lead-workspace.module.css";

const clock=(v:string)=>new Date(v).toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Ho_Chi_Minh"});
export default function ShiftLeadLive({scope,tab}:{scope:ShiftLeadEntryProof;tab:string}){
 const [data,setData]=useState<Live|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(""),[note,setNote]=useState("");
 const lock=useRef(false);
 useEffect(()=>{
  let active=true;
  const refresh=()=>{
   if(lock.current)return;
   setBusy(true);setData(null);setError("");
   void loadLive(scope).then(d=>{if(active)setData(d)}).catch(()=>{if(active)setError("Không xác minh được ca đang mở. Kiểm tra kết nối và quyền Trưởng Ca.")}).finally(()=>{if(active)setBusy(false)});
  };
  refresh();
  return ()=>{active=false};
 },[scope]);
 async function run(action:"refresh"|"ack"|"handoff"){
  if(busy||lock.current)return;
  if(action==="handoff"&&(note.trim().length<3||note.length>500)){setError("Nội dung bàn giao cần 3–500 ký tự.");return}
  if(action==="handoff"&&!window.confirm("Xác nhận ghi bàn giao cho ca này?"))return;
  lock.current=true;setBusy(true);setError("");
  try{
   if(action!=="refresh"&&data)await submitDuty(data,action,note);
   const fresh=await loadLive(scope);
   setData(fresh);
   if((action==="ack"&&!fresh.acknowledged)||(action==="handoff"&&fresh.handoff.receipt?.note!==note.trim()))setError("Chưa xác minh được kết quả. Hãy làm mới trước khi thao tác tiếp.");
   if(fresh.handoff.receipt?.note===note.trim())setNote("");
  }catch{
   setData(null);setError(action==="refresh"?"Không tải được ca. Kiểm tra kết nối và quyền.":"Chưa xác minh được kết quả. Làm mới để kiểm tra trước khi thử lại.");
  }finally{setBusy(false);lock.current=false}
 }
 const day=data?.reception,classes=data?.classes,board=data?.model,home=tab==="overview";
 const url=(path:string)=>path+"?centerId="+encodeURIComponent(scope.centerId);
 return <>
 <div className={css.top}><TosVNextHeading title={({overview:"Tổng quan ca",classes:"Lớp học",reception:"Tiếp tân",checks:"Checklist",handover:"Bàn giao ca"} as Record<string,string>)[tab]??""} meta={scope.workDate}/><TosVNextButton variant="secondary" onClick={()=>void run("refresh")}>{busy?"Đang tải…":"Làm mới"}</TosVNextButton></div>
 {error&&<p role="alert">{error}</p>}
 {data&&board&&<>{(home||tab==="checks")&&<ShiftChecks sample={false} live={data} locked={busy||!!data.handoff.receipt}/> }
 {home&&<><div className={css.metrics}>{[["Việc cần xử lý",board.summary.pendingCount],["Đang chặn",board.summary.blockingCount],["Đang có mặt",day?Object.keys(day.activeVisits).length:"—"]].map(([label,n])=><TosVNextCard key={label}><small>{label}</small><h2>{n}</h2></TosVNextCard>)}</div>
 <TosVNextCard><strong>Ghi chú ca từ BO</strong><p style={{whiteSpace:"pre-wrap"}}>{data.assignment?data.assignment.note?.trim()||"Không có ghi chú.":"Chưa đọc được phân công ca."}</p></TosVNextCard></>}
 {(home||tab==="checks")&&<TosVNextCard>
 {data.briefing&&<><strong>Thông tin đầu ca</strong>{data.briefing.items.map(i=><p key={i.key}>{i.critical?"⚠ ":""}{i.label} · {i.value}</p>)}{data.acknowledged?<p>Đã xác nhận đọc</p>:<TosVNextButton onClick={()=>void run("ack")}>Xác nhận đã đọc</TosVNextButton>}</>}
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
 {data.handoff.receipt?<><strong>Đã bàn giao lúc {clock(data.handoff.receipt.recordedAt)}</strong><p>{data.handoff.receipt.note}</p></>:data.handoff.ready?<><TosVNextHeading title="Nội dung bàn giao"/><textarea aria-label="Nội dung bàn giao" rows={4} maxLength={500} style={{width:"100%"}} value={note} onChange={e=>setNote(e.target.value)}/><TosVNextButton onClick={()=>void run("handoff")}>Xác nhận bàn giao</TosVNextButton></>:<p>Ca chưa đủ điều kiện bàn giao.</p>}</TosVNextCard>}
 </>}
 </>;
}
