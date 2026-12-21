"use client";
import {useEffect,useState} from "react";
import {useSearchParams} from "next/navigation";
import {useBoCenterSelection} from "@/app/bo/components/registration/BoCenterSelection";
import {verifyCameraStageClient,type CameraReviewProof} from "@/lib/pap1612-camera-stage-client";
import type {BoEvidenceRuntimeProof} from "@/lib/pap1432-bo-evidence-admission.server";
import {unscheduledReviewUrl} from "@/lib/pap2906-unscheduled-stage";
import {createTimekeepingCameraReview} from "./timekeeping-camera-local-review";
import {TimekeepingReviewContent,TimekeepingView} from "./TimekeepingView";
export function TimekeepingCameraStageReview({proof}:{proof:CameraReviewProof}){
 const center=useBoCenterSelection(),query=useSearchParams();
 const queryMatches=proof.canonical?(!query.has("centerId")||query.get("centerId")===proof.centerId):query.get("centerId")===proof.centerId&&query.get("cameraReview")==="1";
 const allowed=!!center&&!center.loading&&!center.error&&center.selected===proof.centerId&&queryMatches;
 if(center?.loading)return <p role="status">Đang xác thực cơ sở…</p>;
 if(!allowed&&proof.canonical)return <TimekeepingView/>;
 if(!allowed)return <p role="alert">Phiên xem mẫu không còn đúng cơ sở. Mở lại liên kết review được cấp quyền.</p>;
 return <AdmittedReview key={proof.actorId+":"+proof.centerId} proof={proof}/>;
}
function AdmittedReview({proof}:{proof:CameraReviewProof}){
 const [state,setState]=useState<"pending"|"ready"|"denied">("pending");
 const [review]=useState(createTimekeepingCameraReview);
 useEffect(()=>{
  const controller=new AbortController();
  void verifyCameraStageClient("BO",new URL(location.href),proof,controller.signal).then(()=>{if(!controller.signal.aborted)setState("ready");}).catch(()=>{if(!controller.signal.aborted)setState("denied");});
  return ()=>controller.abort();
 },[proof]);
 if(state==="denied")return <p role="alert">Không thể xác thực quyền xem chấm công mẫu.</p>;
 if(state!=="ready")return <p role="status">Đang xác thực quyền xem chấm công mẫu…</p>;
 return <TimekeepingReviewContent review={review}/>;
}

/** Distinct read-only PAP-2906 fixture. No live attendance is written or represented as sample. */
export function UnscheduledTimekeepingStageReview({proof}:{proof:BoEvidenceRuntimeProof}){
 const center=useBoCenterSelection(),query=useSearchParams();
 if(center?.loading)return <p role="status">Đang xác thực cơ sở…</p>;
 if(!center||center.error||center.selected!==proof.centerId||query.size!==2||query.get("unscheduledReview")!=="pap2906"||query.get("centerId")!==proof.centerId)return <TimekeepingView runtimeEvidence={proof}/>;
 return <AdmittedUnscheduledReview key={proof.actorId+":"+proof.centerId} proof={proof}/>;
}
function AdmittedUnscheduledReview({proof}:{proof:BoEvidenceRuntimeProof}){
 const [status,setStatus]=useState<"pending"|"ready"|"denied">("pending");
 useEffect(()=>{
  const controller=new AbortController();
  const url=unscheduledReviewUrl(new URL(location.href));
  if(!url||url.searchParams.get("centerId")!==proof.centerId){setStatus("denied");return;}
  void verifyCameraStageClient("BO",url,{actorId:proof.actorId,centerId:proof.centerId,canonical:true},controller.signal).then(()=>{if(!controller.signal.aborted)setStatus("ready");}).catch(()=>{if(!controller.signal.aborted)setStatus("denied");});
  return ()=>controller.abort();
 },[proof]);
 const [review]=useState(()=>{
  const base=createTimekeepingCameraReview();
  const record={checkInAt:proof.workDate+"T11:00:00.000Z",checkOutAt:proof.workDate+"T14:00:00.000Z",durationSeconds:10800};
  const displayDate=proof.workDate.split("-").reverse().join("/"), inLabel=displayDate+" · 18:00", outLabel=displayDate+" · 21:00";
  return {...base,evidence:{...base.evidence,assignment:"Ngoài lịch",workDate:displayDate,checkInAt:inLabel,checkOutAt:outLabel,checkInCapturedAt:inLabel,checkoutEvidence:{state:"BOUND" as const,capturedAt:outLabel,missingReason:null}},center:{id:proof.centerId,displayName:"Center QA · Mẫu",timeZone:"Asia/Ho_Chi_Minh"},session:{...base.session,...record,centerId:proof.centerId,workDate:proof.workDate,assignmentId:null,assignment:null,recorded:record,effective:record,unscheduled:{reason:"Hỗ trợ lớp ngoài lịch",payableStatus:"PENDING_REVIEW" as const}}};
 });
 if(status==="denied")return <TimekeepingView runtimeEvidence={proof}/>;
 if(status!=="ready")return <p role="status">Đang xác thực quyền xem chấm công mẫu…</p>;
 return <><p role="status">Bản xem mẫu · chỉ dùng dữ liệu giả lập, không ghi giờ công.</p><TimekeepingReviewContent review={review}/></>;
}
