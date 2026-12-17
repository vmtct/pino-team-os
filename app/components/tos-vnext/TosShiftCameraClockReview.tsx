"use client";
import {useState} from "react";
import {CameraReviewContent} from "@/app/check-in/FrontCameraEvidence";
import {AppButton} from "../tos-ds";
import styles from "./camera-clock-review.module.css";

export type ReviewCameraOutcome="PHOTO"|"MISSING";
/** Isolated M1 presentation only; no Core, camera, upload, storage or clock command. */
export function TosShiftCameraClockReview({phase,onFinish}:{phase:"CHECK_IN"|"CHECK_OUT";onFinish:(outcome:ReviewCameraOutcome)=>void}){
 const label=phase==="CHECK_IN"?"Check-in":"Check-out";
 const [choice,setChoice]=useState<ReviewCameraOutcome|null>(null);
 const [failed,setFailed]=useState(false);
 const [generation,setGeneration]=useState(0);
 return <>
  {phase==="CHECK_OUT"&&<p>Core kiểm tra nhiệm vụ trước khi xác nhận kết thúc ca. Phiên này chỉ mô phỏng giao diện.</p>}
  {!failed&&!choice&&<CameraReviewContent key={generation} onConfirm={()=>phase==="CHECK_IN"?onFinish("PHOTO"):setChoice("PHOTO")}/>}
  {typeof window!=="undefined"&&["localhost","127.0.0.1","[::1]"].includes(window.location.hostname)&&!failed&&!choice&&<AppButton variant="quiet" onClick={()=>setFailed(true)}>Mô phỏng camera không khả dụng</AppButton>}
  {failed&&!choice&&<>
   <p role="alert">Không thể mở camera trước. Dữ liệu mẫu: CAMERA_UNAVAILABLE.</p>
   <div className={styles.actions}><AppButton variant="secondary" onClick={()=>{setFailed(false);setGeneration(n=>n+1);}}>Thử lại camera</AppButton>
   <AppButton onClick={()=>phase==="CHECK_IN"?onFinish("MISSING"):setChoice("MISSING")}>{label} không có ảnh</AppButton></div>
  </>}
  {choice&&<>
   <p role="status">{choice==="PHOTO"?"Ảnh mẫu đã được xác nhận.":"Mẫu: ghi nhận thiếu ảnh và lý do CAMERA_UNAVAILABLE; có thể bổ sung sau."}</p>
   <div className={styles.actions}><AppButton variant="secondary" onClick={()=>{setChoice(null);setFailed(false);setGeneration(n=>n+1);}}>Chụp lại</AppButton>
   <AppButton onClick={()=>onFinish(choice)}>Xác nhận {label}</AppButton></div>
  </>}
 </>;
}