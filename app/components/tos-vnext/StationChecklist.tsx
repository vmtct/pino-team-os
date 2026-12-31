"use client";
import {useEffect,useRef,useState} from "react";
import type {Live} from "@/lib/shift-lead-live";
import {confirmStation,reviewStation,stationMessage,type StationReview} from "@/lib/shift-lead-station";
import {TosVNextButton,TosVNextHeading} from "../tos-ds";
import css from "./shift-lead-workspace.module.css";

export default function StationChecklist({live,locked}:{live:Live;locked:boolean}){
 const dialog=useRef<HTMLDialogElement>(null);
 const running=useRef(false);
 const attempt=useRef<{intent:string;key:string}|null>(null);
 const [review,setReview]=useState<StationReview|null>(null);
 const [answers,setAnswers]=useState<string[]>([]);
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(true);
 const request=useRef(0);
 useEffect(()=>{
  const version=++request.current;
  let active=true;
  reviewStation(live).then(r=>{if(active&&version===request.current)setReview(r)})
   .catch(e=>{if(active&&version===request.current)setMessage(stationMessage(e))})
   .finally(()=>{if(active&&version===request.current)setBusy(false)});
  return ()=>{active=false};
 },[live]);
 async function refresh(){
  if(running.current)return;
  const version=++request.current;
  setBusy(true);setAnswers([]);setMessage("");
  try{const next=await reviewStation(live);if(version===request.current)setReview(next)}
  catch(e){if(version===request.current){setReview(null);setMessage(stationMessage(e))}}
  finally{if(version===request.current)setBusy(false)}
 }
 async function submit(){
  if(busy||running.current||!review?.phase||review.blocked)return;
  if(locked){setMessage("Ca đang cập nhật hoặc đã bàn giao.");return}
  running.current=true;setBusy(true);setMessage("");
  const version=++request.current;
  try{
   const intent=JSON.stringify([review.scope,review.phase,review.stateVersion,review.configVersion,[...answers].sort()]);
   if(attempt.current?.intent!==intent)attempt.current={intent,key:crypto.randomUUID()};
   const next=await confirmStation(live,review,answers,attempt.current.key);
   if(version!==request.current)return;
   setReview(next);setAnswers([]);
   setMessage(next.status==="OPEN"?"Đã mở ca.":"Đã đóng ca.");
  }catch(e){
   if(version!==request.current)return;
   if(!(e instanceof Error&&e.message==="PENDING")){setReview(null);setAnswers([])}
   setMessage(stationMessage(e));
  }finally{running.current=false;if(version===request.current)setBusy(false)}
 }
 const phase=review?.phase==="OPEN"?"open":review?.phase==="CLOSE"?"close":review?.status==="CLOSED"?"closed":"unknown";
 const title=phase==="closed"?"Đã đóng ca":phase==="close"?"Đóng ca":phase==="open"?"Mở ca":"Trạng thái ca";
 return <>
  <TosVNextButton className={css.headerShiftAction} variant={phase==="open"?"primary":"secondary"} data-shift-phase={phase}
   aria-haspopup="dialog" onClick={()=>{dialog.current?.showModal();void refresh()}}>{title}</TosVNextButton>
  <dialog ref={dialog} className={css.checkSheet} aria-label={title}>
   <div className={css.top}><TosVNextHeading title={title} meta={live.model.scope.workDate}/>
    <TosVNextButton variant="secondary" onClick={()=>dialog.current?.close()}>Đóng</TosVNextButton></div>
   <div className={css.body} aria-busy={busy}>
    <p role="status">{busy?"Đang kiểm tra ca…":message}</p>
    {review?.blocked&&<p>Chưa có checklist cho mẫu ca này. Vui lòng liên hệ quản lý.</p>}
    {phase==="close"&&<p>Trưởng ca chấm công ra sau cùng.</p>}
    {review?.checks.map(c=><section key={c.itemId} className={css.checkRow}>
     <label><input type="checkbox" disabled={busy||locked||c.kind==="FACT"}
      checked={c.kind==="FACT"?c.status==="SATISFIED":answers.includes(c.itemId)}
      onChange={e=>{const checked=e.target.checked;setAnswers(a=>checked?[...a,c.itemId]:a.filter(id=>id!==c.itemId))}}/> <strong>{c.label}</strong></label>
     {c.kind==="FACT"&&<small>{c.status==="UNAVAILABLE"?"Chưa đủ dữ liệu":c.status==="SATISFIED"?"Đã đạt":"Chưa đạt"}
      {c.total!==undefined&&c.satisfied!==undefined?" · "+c.satisfied+"/"+c.total:""}</small>}
    </section>)}
   </div>
   <footer><TosVNextButton variant="secondary" onClick={()=>{if(!busy)void refresh()}}>Tải lại</TosVNextButton>
    {review?.phase&&!review.blocked&&<TosVNextButton onClick={()=>void submit()}>Xác nhận {phase==="open"?"mở":"đóng"} ca</TosVNextButton>}</footer>
  </dialog>
 </>
}
