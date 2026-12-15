"use client";
import {useState} from "react";
import {FrontCameraEvidenceContent} from "@/app/check-in/FrontCameraEvidence";
import {AppButton} from "../tos-ds";
import {CameraCheckinFlow,type CameraFlowResult} from "@/lib/workforce-camera-checkin-flow";
import {type CameraChoice} from "@/lib/workforce-camera-checkin-attempt";
import {cameraCheckinDependencies} from "@/lib/workforce-camera-checkin-client";
import {verifyCameraCheckinReadiness,type CameraCheckinScope} from "@/lib/workforce-camera-checkin-readiness";
import {workforceApi,type TimekeepingSession} from "@/lib/workforce-api";
export function TosShiftCameraCheckin({scope,onReadback,onLock,onFinish}:{scope:CameraCheckinScope;onReadback:(row:TimekeepingSession)=>void;onLock:(locked:boolean)=>void;onFinish:()=>void}){
 const [flow]=useState(()=>new CameraCheckinFlow(scope,verifyCameraCheckinReadiness,cameraCheckinDependencies(),async()=>(await workforceApi.currentTimekeeping(scope.centerId)).data,{clock:crypto.randomUUID(),upload:crypto.randomUUID(),missing:crypto.randomUUID()}));
 const [selected,setSelected]=useState<CameraChoice["kind"]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[result,setResult]=useState<CameraFlowResult<TimekeepingSession>|null>(null);
 async function submit(choice?:CameraChoice){
  if(busy)return;
  if(choice)setSelected(choice.kind);
  onLock(true);setBusy(true);setError("");
  try{const next=await flow.submit(choice);setResult(next);if(next.current)onReadback(next.current);onLock(!next.current||next.evidence.status==="AUDIT_PENDING");}
  catch{setError("Chưa xác minh được Check-in. Kiểm tra lại bằng đúng yêu cầu hiện tại.");onLock(flow.clockMayHaveBeenSent);}
  finally{setBusy(false);}
 }
 const done=!!result?.current&&result.evidence.status!=="AUDIT_PENDING";
 return <>
  {!selected?<FrontCameraEvidenceContent showConfirmation allowDesktopUsbCamera onChoice={choice=>void submit(choice)}/>:null}
  {busy&&<p role="status">Đang xác minh giờ công và bằng chứng từ Core…</p>}
  {error&&<p role="alert">{error}</p>}
  {result&&<><p role="status">{result.current?"Core đã xác nhận Check-in.":"Đã nhận biên nhận; chưa xác minh phiên hiện tại."}</p><p role="status">{result.evidence.status==="BOUND"?"Ảnh đã được xác minh.":result.evidence.status==="MISSING_EVIDENCE"?"Đã ghi nhận thiếu bằng chứng.":"Audit bằng chứng chưa xác nhận; cần thử lại."}</p></>}
  {selected&&!busy&&(!done||selected==="photo"&&result?.evidence.status==="MISSING_EVIDENCE")&&<AppButton onClick={()=>void submit()}>Thử lại yêu cầu hiện tại</AppButton>}
  {done&&!busy&&<AppButton onClick={onFinish}>Hoàn tất</AppButton>}
 </>;
}
