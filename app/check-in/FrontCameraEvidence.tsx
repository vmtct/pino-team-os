"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createCameraStreamLease } from "@/lib/pap1612-camera-stream";
import { recoverDesktopUsbCamera } from "@/lib/pap1431-desktop-camera";
import styles from "./front-camera-evidence.module.css";
import type {CameraChoice,CameraMissingReason} from "@/lib/workforce-camera-checkin-attempt";
import {cameraReviewTransition,isTosCameraLocalReview,type CameraReviewAction,type CameraReviewStep} from "@/lib/pap1612-tos-camera-review";

type CameraChoiceCallback=(choice:CameraChoice)=>void;
function LiveFrontCameraEvidenceContent({ showConfirmation = false,onChoice,allowFallback=true,allowDesktopUsbCamera=false,phase="CHECK_IN" }: { showConfirmation?: boolean;onChoice?:CameraChoiceCallback;allowFallback?:boolean;allowDesktopUsbCamera?:boolean;phase?:"CHECK_IN"|"CHECK_OUT" }) {
  const video = useRef<HTMLVideoElement>(null);
  const [lease] = useState(() => createCameraStreamLease<MediaStream>());
  const [photo, setPhoto] = useState("");
  const [error, setError] = useState("");
  const [reason,setReason]=useState<Exclude<CameraMissingReason,"UPLOAD_FAILED">>("CAPTURE_CANCELLED");
  const checkoutWarning = useRef<HTMLDialogElement>(null);
  const chosen=useRef(false);
  const desktopCompat=allowDesktopUsbCamera&&!!onChoice;
  const stop = useCallback(() => { lease.release(); if (video.current) video.current.srcObject = null; }, [lease]);
  const start = useCallback(async () => {
    stop(); const token = lease.begin();
    await Promise.resolve();
    if (!lease.isCurrent(token)) return;
    setError("");setReason("CAPTURE_CANCELLED");
    if (!navigator.mediaDevices?.getUserMedia) {
      setReason("CAMERA_UNAVAILABLE");setError("Camera cần HTTPS hoặc localhost. Không thể dùng ảnh thư viện.");
      return;
    }
    try {
      let media:MediaStream;
      try { media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: "user" } }, audio: false }); }
      catch (failure) {
        const hints=(navigator as Navigator & {userAgentData?:{mobile?:boolean;platform?:string}}).userAgentData;
        media=await recoverDesktopUsbCamera(failure,{enabled:desktopCompat,origin:location.origin,secure:isSecureContext,mobile:hints?.mobile,platform:hints?.platform,maxTouchPoints:navigator.maxTouchPoints},navigator.mediaDevices,()=>lease.isCurrent(token));
      }
      if (!lease.accept(token, media)) return;
      if (!video.current) { stop(); return; }
      video.current.srcObject = media;
      await video.current.play();
    } catch (failure) { if (lease.isCurrent(token)) { stop();setReason(failure instanceof DOMException&&failure.name==="NotAllowedError"?"CAMERA_DENIED":"CAMERA_UNAVAILABLE"); setError("Không thể mở camera trước. Kiểm tra quyền camera và thử lại."); } }
  }, [lease, stop, desktopCompat]);
  useEffect(() => { let live = true; queueMicrotask(() => { if (live) void start(); }); return () => { live = false; stop(); }; }, [start, stop]);
  function capture() {
    if (!video.current?.srcObject || !video.current.videoWidth || !video.current.videoHeight) { setError("Camera chưa sẵn sàng."); return; }
    const canvas = document.createElement("canvas");
    const width = video.current.videoWidth; const height = video.current.videoHeight;
    const cropWidth = Math.min(width, height * 3 / 4);
    const cropHeight = Math.min(height, width * 4 / 3);
    canvas.width = 720; canvas.height = 960;
    const context = canvas.getContext("2d");
    if (!context) { setError("Không thể chụp ảnh. Vui lòng thử lại."); return; }
    context.drawImage(video.current, (width - cropWidth) / 2, (height - cropHeight) / 2, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    let captured="";for(const quality of [0.86,0.72,0.58,0.44]){const encoded=canvas.toDataURL("image/jpeg",quality);const payload=encoded.split(",")[1];if(payload&&atob(payload).length<=358400){captured=encoded;break;}}
    if(!captured){setError("Ảnh vượt giới hạn. Vui lòng chụp lại.");return;}
    setError(""); setPhoto(captured); stop();
  }
  function retake() { setPhoto(""); void start(); }
  function choose(choice:CameraChoice){if(!onChoice||chosen.current)return;chosen.current=true;stop();onChoice(choice);}
  function confirm(){if(!photo||!onChoice)return;const payload=photo.split(",")[1];if(!payload)return;const bytes=Uint8Array.from(atob(payload),v=>v.charCodeAt(0));if(bytes.byteLength<128||bytes.byteLength>358400){setError("Ảnh không hợp lệ. Vui lòng chụp lại.");return;}choose({kind:"photo",bytes:bytes.buffer,mimeType:"image/jpeg"});}
  return <>
    <p>Đưa khuôn mặt và một phần không gian PINO vào cùng khung hình. Chỉ chụp trực tiếp bằng camera trước.</p>
    <video ref={video} autoPlay muted playsInline aria-label="Camera trước trực tiếp" className={photo ? styles.hiddenVideo : styles.video} />
    {/* eslint-disable-next-line @next/next/no-img-element -- device-only data URI preview must not use the image optimizer or network cache */}
    {photo && <img src={photo} alt="Ảnh vừa chụp" className={styles.preview} />}
    {error && <p role="alert">{error}</p>}
    <div className={styles.actions}>
      {!photo ? <button type="button" className={styles.primary} onClick={capture}>Chụp ảnh</button> : <button type="button" className={styles.primary} onClick={retake}>Chụp lại</button>}
      {error && !photo && <button type="button" className={styles.secondary} onClick={() => void start()}>Thử lại camera</button>}
      {showConfirmation && <button type="button" className={styles.secondary} disabled={!onChoice||!photo} title={!onChoice?"Chưa xác minh kết nối Core":undefined} onClick={confirm}>Xác nhận ảnh</button>}
      {onChoice && allowFallback && !photo && <>
        <button type="button" className={styles.secondary} onClick={() => {
          if (phase === "CHECK_OUT") checkoutWarning.current?.showModal();
          else choose({kind:"fallback",reason});
        }}>{phase==="CHECK_OUT"?"Check-out":"Check-in"} không có ảnh</button>
        {phase === "CHECK_OUT" && (
          <dialog className={styles.checkoutWarning} ref={checkoutWarning} role="alertdialog"
            aria-labelledby="checkout-warning-title" aria-describedby="checkout-warning-copy"
            onKeyDown={event => { if (event.key === "Escape") event.stopPropagation(); }}>
            <svg aria-hidden="true" width="42" height="42" viewBox="0 0 42 42">
              <circle cx="21" cy="21" r="21" fill="#ffedcf"/>
              <path d="M21 10 33 31H9Z M21 18v5m0 4v.2" fill="none" stroke="#98450d" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round"/>
            </svg>
            <h2 id="checkout-warning-title">Bạn chưa chụp ảnh checkout</h2>
            <p id="checkout-warning-copy">Bạn chưa cung cấp bằng chứng checkout. Nếu tiếp tục, quản lý sẽ được thông báo về việc này và ca làm của bạn có thể không hợp lệ.</p>
            <button type="button" className={styles.primary} onClick={() => checkoutWarning.current?.close()}>Chụp ảnh</button>
            <button type="button" className={styles.checkoutLink} onClick={() => {
              checkoutWarning.current?.close();
              choose({kind:"fallback",reason});
            }}>Checkout không ảnh</button>
          </dialog>
        )}
      </>}
    </div>
    {photo && <p role="status">Ảnh chỉ được xem trước trên thiết bị. Chưa gửi bằng chứng hoặc ghi nhận giờ công.</p>}
  </>;
}

export function CameraReviewContent({onConfirm}:{onConfirm?:()=>void}={}){
 const [step,setStep]=useState<CameraReviewStep>("framing");

 function act(action:CameraReviewAction){
  const next=cameraReviewTransition(step,action);
  setStep(next);
  if(next==="confirmed"&&step!=="confirmed")onConfirm?.();
 }
 return <>
  <p>Đưa khuôn mặt và một phần không gian PINO vào cùng khung hình. Chỉ chụp trực tiếp bằng camera trước.</p>
  <div className={styles.video} role="img" aria-label="Khung hình camera mẫu" style={{display:"grid",placeItems:"center",color:"white",textAlign:"center"}}><span>{step==="framing"?"Khung hình mẫu camera trước":"Khung hình mẫu đã chụp"}</span></div>
  <p role="status">{step==="confirmed"?"Đã xác nhận trong phiên review. Không ghi nhận giờ công hoặc ảnh thật.":"Khung hình mô phỏng — camera thật cần kết nối HTTPS."}</p>
  <div className={styles.actions}>
   {step==="framing"?<button type="button" className={styles.primary} onClick={()=>act("capture")}>Chụp ảnh</button>:step==="preview"?<button type="button" className={styles.primary} onClick={()=>act("retake")}>Chụp lại</button>:null}
   <button type="button" className={styles.secondary} disabled={step!=="preview"} onClick={()=>act("confirm")}>Xác nhận ảnh</button>
  </div>
 </>;
}
function LocalFrontCameraEvidence({onConfirm}:{onConfirm?:()=>void}){
 if(typeof window==="undefined"||!isTosCameraLocalReview(location.origin,self.origin,location.pathname,location.search,location.hash))throw Error("Local camera review only");
 return <CameraReviewContent onConfirm={onConfirm}/>;
}
export function FrontCameraEvidenceContent({showConfirmation=false,localReview,onChoice,allowFallback=true,allowDesktopUsbCamera=false,phase="CHECK_IN"}:{showConfirmation?:boolean;localReview?:{onConfirm?:()=>void};onChoice?:CameraChoiceCallback;allowFallback?:boolean;allowDesktopUsbCamera?:boolean;phase?:"CHECK_IN"|"CHECK_OUT"}){
 return localReview?<LocalFrontCameraEvidence onConfirm={localReview.onConfirm}/>:<LiveFrontCameraEvidenceContent showConfirmation={showConfirmation} onChoice={onChoice} allowFallback={allowFallback} allowDesktopUsbCamera={allowDesktopUsbCamera} phase={phase}/>;
}
export default function FrontCameraEvidence({ onClose }: { onClose: () => void }) {
  return <div role="dialog" aria-modal="true" aria-label="Ảnh bằng chứng Check-in" className={styles.backdrop}>
    <section className={styles.sheet}>
      <h2>Ảnh bằng chứng Check-in</h2>
      <FrontCameraEvidenceContent />
      <button type="button" className={styles.secondary} onClick={onClose}>Đóng</button>
    </section>
  </div>;
}