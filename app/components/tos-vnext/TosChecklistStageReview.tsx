"use client";
import {useEffect,useMemo,useState,useRef} from "react";
import {TosVNextFrame,TosVNextAppHeader} from "../tos-ds";
import ClassroomV4Presentation from "./ClassroomV4Presentation";
import styles from "./checklist-stage-review.module.css";
import {CHECKLIST_CONTEXT} from "@/app/bo/opening-evidence/checklist-local-review";
import {createTosChecklistReviewState,tosChecklistReviewModel,recordTosChecklistBypass} from "@/lib/pap2451-tos-checklist-review-model";
import {verifyTosChecklistStageClient,type TosChecklistStageProof} from "@/lib/pap2451-tos-checklist-stage-client";
import {tosVNextScopedHref} from "@/lib/tos-vnext-canonical-entry";
/** Protected synthetic review only. The real route proof never enters the fixture model. */
export function TosChecklistStageReview({proof}:{proof:TosChecklistStageProof}){
 const [status,setStatus]=useState<"pending"|"ready"|"denied">("pending");
 const [admitted,setAdmitted]=useState(false);
 const [state,setState]=useState(createTosChecklistReviewState);
 const [detail,setDetail]=useState(false);
 const bypassLedger=useRef<import("@/lib/pap2439-opening-bypass-fixture").BypassLedger>([]);
 const bypassSequence=useRef(0);
 const onBypass=(classId:string,occurrenceId:string)=>{
  bypassLedger.current=recordTosChecklistBypass(state,bypassLedger.current,classId,occurrenceId,{confirmed:true,eventId:"CHECKLIST-STAGE-BYPASS-"+(++bypassSequence.current),occurredAt:new Date().toISOString()});
 };
 const model=useMemo(()=>tosChecklistReviewModel(state),[state]);
 useEffect(()=>{
  let controller:AbortController|undefined;
  const check=()=>{controller?.abort();const next=new AbortController();controller=next;setStatus("pending");
   void verifyTosChecklistStageClient(new URL(location.href),proof,next.signal).then(()=>{if(!next.signal.aborted){setAdmitted(true);setStatus("ready")}}).catch(()=>{if(!next.signal.aborted){setAdmitted(false);setState(createTosChecklistReviewState());bypassLedger.current=[];bypassSequence.current=0;setDetail(false);setStatus("denied")}});
  };
  check();
  const visible=()=>{if(document.visibilityState==="visible")check()};
  window.addEventListener("focus",check);document.addEventListener("visibilitychange",visible);
  return()=>{controller?.abort();window.removeEventListener("focus",check);document.removeEventListener("visibilitychange",visible)};
 },[proof]);
 if(!admitted||status==="denied")return status==="denied"?<p role="alert">Không thể xác thực quyền xem Checklist mẫu.</p>:<p role="status">Đang xác thực quyền xem Checklist mẫu…</p>;
 const goBack=()=>{window.location.assign(tosVNextScopedHref("/tos/classroom",proof.centerId));return true};
 return <>{status==="pending"&&<p role="status">Đang xác thực quyền xem Checklist mẫu…</p>}<div hidden={status!=="ready"} inert={status!=="ready"} className={status==="ready"?styles.ready:undefined}><TosVNextFrame app="classroom">{!detail&&<TosVNextAppHeader app="classroom" station="Cần Thơ · Mẫu" onHome={()=>{goBack()}}/>}<ClassroomV4Presentation model={model} initialView={{openingClassId:CHECKLIST_CONTEXT.occurrenceId}} readOnly onDetailChange={setDetail} onLauncherNavigate={goBack} stagingChecklistReview={{proof,fixture:state.fixture,context:CHECKLIST_CONTEXT,onBypass,onOpened:(fixture,photos)=>setState({fixture,photos,openedAt:new Date().toISOString()})}}/></TosVNextFrame></div></>;
}
