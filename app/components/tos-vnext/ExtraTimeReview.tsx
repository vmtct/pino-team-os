"use client";
import {useEffect,useRef,useState} from "react";
import {AppButton,AppSheet} from "../tos-ds";
import {extraTimeApi,formatVietnamTime,type OwnExtraTimeRequest} from "@/lib/tos-payroll-extra-time-api";
import {overtimeEligibility,ownCardRequests,buildCardOvertimePayload,overtimeStatus} from "@/lib/tos-card-overtime";
import type {Assignment,TimekeepingSession} from "@/lib/workforce-api";
import styles from "./shift.module.css";

type HistoryState={centerId:string;version:number;ready:boolean;rows:OwnExtraTimeRequest[];error?:string};
export function useOwnOvertimeHistory(centerId:string,enabled:boolean){
 const [version,setVersion]=useState(0),[state,setState]=useState<HistoryState|null>(null);
 useEffect(()=>{
  if(!enabled||!centerId)return;
  let active=true;
  void (async()=>{
   const rows:OwnExtraTimeRequest[]=[];let offset=0;
   for(let i=0;i<20;i++){
    const {data}=await extraTimeApi.ownHistory(centerId,undefined,50,offset);
    if(data.data.some(r=>r.centerId!==centerId))throw Error("Dữ liệu lịch sử không đúng cơ sở.");
    rows.push(...data.data);
    if(data.nextOffset===null){if(active)setState({centerId,version,ready:true,rows});return}
    if(data.nextOffset<=offset)throw Error("Không xác minh được phân trang lịch sử.");
    offset=data.nextOffset;
   }
   throw Error("Lịch sử quá dài, chưa thể xác minh đầy đủ.");
  })().catch(e=>{if(active)setState({centerId,version,ready:false,rows:[],error:e instanceof Error?e.message:"Không thể tải lịch sử thêm giờ."})});
  return ()=>{active=false};
 },[centerId,enabled,version]);
 return {state:enabled&&state?.centerId===centerId&&state.version===version?state:null,reload:()=>setVersion(v=>v+1)};
}
const range=(a:string,b:string)=>a+" – "+b;
const mins=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
export function OvertimeHistory({requests}:{requests:readonly OwnExtraTimeRequest[]}){
 return requests.length>0?<div aria-label="Lịch sử yêu cầu thêm giờ">{requests.map(r=><div key={r.id} className={styles.hoursExplain}><strong>{range(formatVietnamTime(r.startAt),formatVietnamTime(r.endAt))} · {overtimeStatus(r)}</strong>{r.review?.approvedStartAt&&r.review.approvedEndAt&&<small className={styles.hoursSubLine}>Được duyệt: {range(formatVietnamTime(r.review.approvedStartAt),formatVietnamTime(r.review.approvedEndAt))}</small>}<span className={styles.hoursSubLine}>{r.reason}</span>{r.review?.reason&&<span className={styles.hoursSubLine}>Phản hồi: {r.review.reason}</span>}</div>)}</div>:null;
}
export default function ExtraTimeReview({row,rows,assignments,centerId,centerName,history,historyWarning,onClose,onReload,onLock}:{row:TimekeepingSession;rows:readonly TimekeepingSession[];assignments:readonly Assignment[];centerId:string;centerName:string;history:HistoryState|null;historyWarning?:boolean;onClose:()=>void;onReload:()=>void;onLock:(locked:boolean)=>void}){
 const eligibility=overtimeEligibility(row,rows,assignments,centerId);
 const [idx,setIdx]=useState(0),[start,setStart]=useState(eligibility.parts[0]?.start??""),[end,setEnd]=useState(eligibility.parts[0]?.end??""),[reason,setReason]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const flight=useRef(false),retry=useRef<{body:string;key:string}|null>(null),alive=useRef(true),lockRef=useRef(onLock);
 useEffect(()=>{lockRef.current=onLock},[onLock]);
 useEffect(()=>{alive.current=true;return ()=>{alive.current=false;if(flight.current)lockRef.current(false)}},[]);
 const part=eligibility.parts[idx],requests=ownCardRequests(row,rows,history?.rows??[]);
 async function send(){
  if(flight.current)return;
  if(!part||!start||!end||start<part.start||end>part.end||start>=end){setMessage("Khoảng yêu cầu phải nằm hoàn toàn trong phần ngoài phân công.");return}
  if(historyWarning||!history?.ready){setMessage("Chưa xác minh đầy đủ lịch sử; vui lòng tải lại.");return}
  try{
   const payload=buildCardOvertimePayload(part,centerId,start,end,reason,requests);
   const body=JSON.stringify(payload);
   if(retry.current?.body!==body)retry.current={body,key:crypto.randomUUID()};
   flight.current=true;setBusy(true);onLock(true);setMessage("");
   const {data}=await extraTimeApi.request(payload,retry.current.key);
   if(data.centerId!==centerId||data.assignmentId!==row.assignmentId||data.workDate!==row.workDate||Date.parse(data.startAt)!==Date.parse(payload.startAt)||Date.parse(data.endAt)!==Date.parse(payload.endAt))throw Error("Chưa xác minh được yêu cầu đã gửi.");
   retry.current=null;
   if(alive.current){setMessage(data.status==="PENDING"?"Đã gửi yêu cầu. Giờ công và thu nhập chưa thay đổi khi đang chờ duyệt.":"Yêu cầu đã được ghi nhận: "+overtimeStatus(data)+".");setReason("");onReload()}
  }catch(e){if(alive.current)setMessage(e instanceof Error?e.message:"Không thể gửi yêu cầu. Vui lòng thử lại.")}
  finally{flight.current=false;if(alive.current){setBusy(false);onLock(false)}}
 }
 const unavailable=historyWarning?"Lịch sử chấm công chưa đầy đủ; vui lòng tải lại.":eligibility.reason;
 return <AppSheet title="Yêu cầu tính thêm giờ" onClose={()=>{if(!flight.current)onClose()}}>
 <div className={styles.hoursExplain}><strong>{centerName} · {row.workDate}</strong><p>Ca {row.assignmentSummary?.displayLabel??"ngoài phân công"} · {row.assignmentSummary?.startLocalTime??"—"} – {row.assignmentSummary?.endLocalTime??"—"}</p><p>Chấm công: {row.effective?.checkInAt?formatVietnamTime(row.effective.checkInAt):"—"} – {row.effective?.checkOutAt?formatVietnamTime(row.effective.checkOutAt):"Chưa ra ca"}</p></div>
 {part&&!unavailable?<><h3>Khoảng có thể yêu cầu</h3><div className={styles.hoursCardActions}>{eligibility.parts.map((v,i)=><AppButton key={v.label} disabled={busy} variant={idx===i?"primary":"quiet"} onClick={()=>{setIdx(i);setStart(v.start);setEnd(v.end);setMessage("")}}>{v.label} · {range(v.start,v.end)}</AppButton>)}</div>
 <label className={styles.label}>Từ <input type="time" disabled={busy} aria-label="Từ giờ" min={part.start} max={part.end} value={start} onChange={e=>{setStart(e.target.value);setMessage("")}}/></label>
 <label className={styles.label}>Đến <input type="time" disabled={busy} aria-label="Đến giờ" min={part.start} max={part.end} value={end} onChange={e=>{setEnd(e.target.value);setMessage("")}}/></label>
 <p>Thời lượng yêu cầu: {start&&end&&mins(end)>mins(start)?mins(end)-mins(start):0} phút</p>
 <label className={styles.label}>Lý do<textarea aria-label="Lý do" disabled={busy} maxLength={1000} placeholder="Ví dụ: Hỗ trợ khách hàng sau ca" value={reason} onChange={e=>{setReason(e.target.value);setMessage("")}}/></label>
 <AppButton disabled={busy} onClick={()=>void send()}>{busy?"Đang gửi…":"Gửi yêu cầu"}</AppButton>
 </>:<p role="alert">{unavailable}</p>}
 {history?.error?<p role="alert">{history.error} <AppButton variant="quiet" onClick={onReload}>Tải lại</AppButton></p>:!history?.ready?<p role="status">Đang tải lịch sử…</p>:null}
 {message&&<p role="status" aria-live="polite">{message}</p>}<OvertimeHistory requests={requests}/>
 </AppSheet>
}