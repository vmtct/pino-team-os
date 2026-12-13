"use client";
/** Authenticated M1B wrapper; not a route or an authority by itself. */
import {useEffect,useState} from "react";
import {StudentHouseReviewPresentation} from "./StudentHouseReviewPresentation";
import {verifyStudentHouseStageClient} from "@/lib/pap2768-student-house-stage-client";
import type {StudentHouseStageProof} from "@/lib/pap2768-student-house-stage-contract";
export function StudentHouseStageReview({proof}:{proof:StudentHouseStageProof}){
 const [status,setStatus]=useState<"pending"|"ready"|"denied">("pending");
 const [epoch,setEpoch]=useState(0); const [admitted,setAdmitted]=useState(false);
 useEffect(()=>{
  let ctl:AbortController|undefined;
  const check=()=>{
   ctl?.abort();const c=new AbortController();ctl=c;setStatus("pending");
   void verifyStudentHouseStageClient(new URL(window.location.href),proof,c.signal).then(()=>{if(!c.signal.aborted){setAdmitted(true);setStatus("ready");}}).catch(()=>{if(!c.signal.aborted){setAdmitted(false);setEpoch(n=>n+1);setStatus("denied");}});
  };
  const visible=()=>{if(document.visibilityState==="visible")check();};
  check();window.addEventListener("focus",check);document.addEventListener("visibilitychange",visible);
  return()=>{ctl?.abort();window.removeEventListener("focus",check);document.removeEventListener("visibilitychange",visible);};
 },[proof]);
 if(!admitted||status==="denied")return status==="denied"?<p role="alert">Không thể xác thực quyền xem quà check-in mẫu.</p>:<p role="status">Đang xác thực quyền xem quà check-in mẫu…</p>;
 return <>{status==="pending"&&<p role="status">Đang xác thực quyền xem quà check-in mẫu…</p>}<div hidden={status!=="ready"} inert={status!=="ready"}><StudentHouseReviewPresentation key={epoch} surface={proof.surface} milestone="M1B" onHome={()=>window.location.assign("/tos?"+new URLSearchParams({centerId:proof.centerId}))}/></div></>;
}
