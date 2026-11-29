"use client";
import {useRef,useState} from "react";
import {AppButton} from "../tos-ds";
import {ShiftCheckoutAttempt,shiftCheckoutDependencies} from "@/lib/workforce-shift-checkout";
import type {TimekeepingSession} from "@/lib/workforce-api";
export function TosShiftCheckout({session,onLock,onClosed}:{session:TimekeepingSession;onLock:(locked:boolean)=>void;onClosed:(row:TimekeepingSession)=>void}){
 const [attempt]=useState(()=>new ShiftCheckoutAttempt(session,crypto.randomUUID(),shiftCheckoutDependencies(session)));
 const running=useRef(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[retry,setRetry]=useState(false);
 async function confirm(){
  if(running.current)return;
  running.current=true;setBusy(true);setError("");onLock(true);
  try{const row=await attempt.submit();onLock(false);onClosed(row);}
  catch(cause){const message=cause instanceof Error?cause.message:"";setRetry(attempt.mayHaveSent);onLock(attempt.mayHaveSent);setError(message==="Checkout duties unresolved"?"Còn nhiệm vụ chưa hoàn tất hoặc chưa có ngoại lệ được duyệt.":attempt.mayHaveSent?"Chưa xác minh được kết quả. Thử lại đúng yêu cầu hiện tại.":"Chưa xác minh được điều kiện Check-out. Kiểm tra lại ca và nhiệm vụ.");}
  finally{running.current=false;setBusy(false);}
 }
 return <><p>Xác nhận kết thúc ca {session.workDate}. Ứng dụng kiểm tra nhiệm vụ từ Core trước khi gửi yêu cầu kết thúc đúng phiên chấm công.</p>
 <p>Thiếu ảnh Check-in không ngăn kết thúc ca.</p>
 {error&&<p role="alert">{error}</p>}
 {busy&&<p role="status">Đang xác minh Check-out từ Core…</p>}
 <AppButton disabled={busy} onClick={()=>void confirm()}>{retry?"Thử lại Check-out":"Xác nhận Check-out"}</AppButton></>;
}
