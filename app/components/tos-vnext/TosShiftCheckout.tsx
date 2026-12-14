"use client";
import {useRef,useState} from "react";
import {FrontCameraEvidenceContent} from "@/app/check-in/FrontCameraEvidence";
import {CameraCheckoutAttempt,type CameraCheckoutResult} from "@/lib/workforce-camera-checkout-attempt";
import type {CameraChoice} from "@/lib/workforce-camera-checkin-attempt";
import {AppButton} from "../tos-ds";
import {ShiftCheckoutAttempt,shiftCheckoutDependencies} from "@/lib/workforce-shift-checkout";
import type {TimekeepingSession} from "@/lib/workforce-api";
type CheckoutProps={session:TimekeepingSession;onLock:(locked:boolean)=>void;onClosed:(row:TimekeepingSession)=>void};
export function TosShiftCheckout({cameraAdmission,...props}:CheckoutProps&{cameraAdmission?:true}){
 return cameraAdmission?<CameraCheckout {...props}/>:<LegacyCheckout {...props}/>;
}
function LegacyCheckout({session,onLock,onClosed}:CheckoutProps){
 const attempt=useRef<ShiftCheckoutAttempt|null>(null);
 const running=useRef(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[retry,setRetry]=useState(false);
 async function confirm(){
  if(running.current)return;
  running.current=true;setBusy(true);setError("");onLock(true);
  try{attempt.current??=new ShiftCheckoutAttempt(session,crypto.randomUUID(),shiftCheckoutDependencies(session));const row=await attempt.current.submit();onLock(false);onClosed(row);}
  catch(cause){const message=cause instanceof Error?cause.message:"";const unresolved=attempt.current?.mayHaveSent===true;setRetry(unresolved);onLock(unresolved);setError(message==="Checkout duties unresolved"?"Còn nhiệm vụ chưa hoàn tất hoặc chưa có ngoại lệ được duyệt.":unresolved?"Chưa xác minh được kết quả. Thử lại đúng yêu cầu hiện tại.":"Chưa xác minh được điều kiện Check-out. Kiểm tra lại ca và nhiệm vụ.");}
  finally{running.current=false;setBusy(false);}
 }
 return <><p>Xác nhận kết thúc ca {session.workDate}. Ứng dụng kiểm tra nhiệm vụ từ Core trước khi gửi yêu cầu kết thúc đúng phiên chấm công.</p>
 <p>Thiếu ảnh Check-in không ngăn kết thúc ca.</p>
 {error&&<p role="alert">{error}</p>}
 {busy&&<p role="status">Đang xác minh Check-out từ Core…</p>}
 <AppButton disabled={busy} onClick={()=>void confirm()}>{retry?"Thử lại Check-out":"Xác nhận Check-out"}</AppButton></>;
}

/** Same camera-first, two-step confirmation as the approved native review.
 * Closing the sheet is locked from the first possible clock write until confirmed evidence and explicit finish. */
function CameraCheckout({session,onLock,onClosed}:{session:TimekeepingSession;onLock:(locked:boolean)=>void;onClosed:(row:TimekeepingSession)=>void}){
 const attempt=useRef<CameraCheckoutAttempt|null>(null);
 const running=useRef(false),choiceRef=useRef<CameraChoice|null>(null);
 const [choice,setChoice]=useState<CameraChoice["kind"]|null>(null);
 const [generation,setGeneration]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [result,setResult]=useState<CameraCheckoutResult|null>(null),[sent,setSent]=useState(false);
 function choose(value:CameraChoice){if(running.current||attempt.current?.mayHaveSent)return;choiceRef.current=value;setChoice(value.kind);setError("");}
 function retake(){if(running.current||attempt.current?.mayHaveSent)return;attempt.current=null;choiceRef.current=null;setChoice(null);setGeneration(n=>n+1);setError("");}
 async function confirm(){
  if(running.current||!choiceRef.current)return;
  running.current=true;setBusy(true);setError("");onLock(true);
  try{
   attempt.current??=new CameraCheckoutAttempt(session,choiceRef.current,{clock:crypto.randomUUID(),upload:crypto.randomUUID(),missing:crypto.randomUUID()});
   const next=await attempt.current.submit();setResult(next);setSent(true);
   // Keep the exact session pinned until the user acknowledges the verified closure.
   onLock(true);
  }catch(cause){
   const unresolved=attempt.current?.mayHaveSent===true;setSent(unresolved);onLock(unresolved);
   const message=cause instanceof Error?cause.message:"";
   setError(message==="Checkout duties unresolved"?"Còn nhiệm vụ chưa hoàn tất hoặc chưa có ngoại lệ được duyệt.":unresolved?"Chưa xác minh được kết quả. Thử lại đúng yêu cầu hiện tại.":"Chưa xác minh được điều kiện Check-out. Kiểm tra lại ca và nhiệm vụ.");
  }finally{running.current=false;setBusy(false);}
 }
 function finish(){if(running.current||!result||result.status==="AUDIT_PENDING")return;choiceRef.current=null;attempt.current=null;onClosed(result.closed);}
 const done=!!result&&result.status!=="AUDIT_PENDING";
 return <>
  <p>Core kiểm tra nhiệm vụ trước khi xác nhận kết thúc ca {session.workDate}.</p>
  {!choice&&<FrontCameraEvidenceContent key={generation} showConfirmation allowDesktopUsbCamera phase="CHECK_OUT" onChoice={choose}/>}
  {choice&&!result&&!sent&&<p role="status">{choice==="photo"?"Ảnh đã được xác nhận.":"Sẽ ghi nhận thiếu ảnh và lý do; có thể bổ sung sau."}</p>}
  {error&&<p role="alert">{error}</p>}
  {busy&&<p role="status">Đang xác minh Check-out và bằng chứng từ Core…</p>}
  {result&&<><p role="status">Core đã xác nhận Check-out.</p><p role="status">{result.status==="BOUND"?"Ảnh đã được xác minh.":result.status==="MISSING_EVIDENCE"?"Đã ghi nhận thiếu bằng chứng.":result.status==="DELETED"?"Ảnh đã hết thời hạn lưu trữ.":"Audit bằng chứng chưa xác nhận; cần thử lại."}</p></>}
  {choice&&!busy&&!sent&&!result&&<AppButton variant="secondary" onClick={retake}>Chụp lại</AppButton>}
  {choice&&!busy&&(!done||choice==="photo"&&result?.status==="MISSING_EVIDENCE")&&<AppButton onClick={()=>void confirm()}>{sent||result?"Thử lại yêu cầu hiện tại":"Xác nhận Check-out"}</AppButton>}
  {done&&!busy&&<AppButton onClick={finish}>Hoàn tất</AppButton>}
 </>;
}
