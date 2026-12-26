"use client";
import TosReadSkeleton from "./TosReadSkeleton";
import {useEffect,useRef,useState} from "react";
import {FrontCameraEvidenceContent} from "@/app/check-in/FrontCameraEvidence";
import {AppButton,AppSheet} from "../tos-ds";
import {CameraRecapture,readCameraPhotoState,type PhotoState} from "@/lib/workforce-camera-recapture";
import {cameraCheckinDependencies} from "@/lib/workforce-camera-checkin-client";
import {CameraCheckoutRecapture} from "@/lib/workforce-camera-checkout-recovery";
import {workforceApi,type TimekeepingSession} from "@/lib/workforce-api";
import type {CameraChoice} from "@/lib/workforce-camera-checkin-attempt";
export function TosShiftCameraRecovery({session,onLock,phase="CHECK_IN"}:{session:TimekeepingSession;onLock:(locked:boolean)=>void;phase?:"CHECK_IN"|"CHECK_OUT"}){
 const label=phase==="CHECK_OUT"?"Check-out":"Check-in";
 const [state,setState]=useState<PhotoState|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[epoch,setEpoch]=useState(0),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[started,setStarted]=useState(false),[pending,setPending]=useState(false);
 const attempt=useRef<CameraRecapture|CameraCheckoutRecapture|null>(null),running=useRef(false);
 const [hasAttempt,setHasAttempt]=useState(false);
 useEffect(()=>{let live=true;void readCameraPhotoState(session.id,fetch,phase==="CHECK_OUT"?phase:undefined).then(value=>{if(live){setState(value);setError("");}}).catch(()=>{if(live){setState(null);setError("Chưa xác minh được bằng chứng ảnh.");}}).finally(()=>{if(live)setLoading(false);});return()=>{live=false};},[session.id,epoch,phase]);
 function refresh(){setState(null);setLoading(true);setEpoch(v=>v+1);}
 // Release the parent refresh fence only after the user explicitly closes a settled sheet.
 function close(){if(running.current||pending)return;setOpen(false);setStarted(false);setHasAttempt(false);attempt.current=null;refresh();onLock(false);}
 async function submit(choice?:CameraChoice){
  if(running.current)return;
  if(!attempt.current){
   if(choice?.kind!=="photo"||state?.photoEvidenceStatus!=="MISSING_EVIDENCE")return;
   try{
    if(phase==="CHECK_OUT")attempt.current=new CameraCheckoutRecapture(session,choice,{upload:crypto.randomUUID(),missing:crypto.randomUUID()});
    else{
     const {upload,missing}=cameraCheckinDependencies();
     attempt.current=new CameraRecapture(session,choice,{upload:crypto.randomUUID(),missing:crypto.randomUUID()},{upload,missing,current:async()=>(await workforceApi.currentTimekeeping(session.centerId)).data,status:readCameraPhotoState});
    }
   }catch{setStarted(true);setError("Không thể chuẩn bị ảnh. Đóng rồi mở lại để chụp.");return;}
  }
  running.current=true;setHasAttempt(true);setStarted(true);setBusy(true);setError("");onLock(true);
  try{const result=await attempt.current.submit();setState(result.state);const unresolved=result.outcome==="AUDIT_PENDING";setPending(unresolved);if(unresolved)setError("Chưa xác minh được audit. Thử lại cùng yêu cầu.");}
  catch{const unresolved=attempt.current.mayHaveSent;setPending(unresolved);setError(unresolved?"Chưa xác minh được kết quả. Thử lại cùng yêu cầu.":"Chưa xác minh được phiên chấm công. Đóng và kiểm tra lại ca.");}
  finally{running.current=false;setBusy(false);}
 }
 return <>
  {loading?<TosReadSkeleton label="Đang kiểm tra ảnh" shape="line"/>:state?<p role="status">{state.photoEvidenceStatus==="BOUND"?"Ảnh đã được xác minh.":state.photoEvidenceStatus==="DELETED"?"Ảnh đã hết thời hạn lưu trữ.":"Thiếu bằng chứng ảnh."}</p>:<><p role="alert">{error}</p><AppButton variant="secondary" disabled={open||busy||pending} onClick={refresh}>Kiểm tra lại</AppButton></>}
  {state?.photoEvidenceStatus==="MISSING_EVIDENCE"&&!open&&<AppButton variant="secondary" onClick={()=>{setError("");setOpen(true);}}>Bổ sung ảnh{phase==="CHECK_OUT"?" Check-out":""}</AppButton>}
  {open&&<AppSheet title={"Chụp bằng chứng "+label} onClose={close}>
   {!started&&state?.photoEvidenceStatus==="MISSING_EVIDENCE"&&<FrontCameraEvidenceContent showConfirmation allowDesktopUsbCamera allowFallback={false} phase={phase} onChoice={choice=>void submit(choice)}/>}
   {busy&&<p role="status">Đang xác nhận ảnh chấm công…</p>}
   {error&&<p role="alert">{error}</p>}
   {started&&!busy&&hasAttempt&&(pending||state?.photoEvidenceStatus==="MISSING_EVIDENCE")&&<AppButton onClick={()=>void submit()}>Thử lại ảnh hiện tại</AppButton>}
   {started&&!busy&&!pending&&<AppButton variant="secondary" onClick={close}>Hoàn tất</AppButton>}
  </AppSheet>}
 </>;
}
