"use client";
import {useEffect,useState,type ReactNode} from "react";
import {verifyChecklistStageClient,type ChecklistStageProof} from "@/lib/pap2451-checklist-stage-client";
import {useBoCenterSelection} from "@/app/bo/components/registration/BoCenterSelection";

/** A real Center selection, never a synthetic Center context. Discard the fixture on scope loss. */
export function ChecklistStageBoundary({proof,children}:{proof:ChecklistStageProof;children:ReactNode}){
 const center=useBoCenterSelection();
 const allowed=proof.surface==="HO"||Boolean(center&&!center.loading&&!center.error&&center.selected===proof.centerId&&center.centers.some(c=>c.id===proof.centerId));
 if(!allowed)return <p role={center?.loading?"status":"alert"}>{center?.loading?"Đang xác thực cơ sở…":"Chọn cơ sở được cấp quyền xem Checklist mẫu."}</p>;
 const key=proof.surface==="BO"?proof.actorId+":"+proof.centerId+":"+proof.module:proof.actorId;
 return <Admitted key={key} proof={proof}>{children}</Admitted>;
}
function Admitted({proof,children}:{proof:ChecklistStageProof;children:ReactNode}){
 const [state,setState]=useState<"pending"|"ready"|"denied">("pending");
 useEffect(()=>{
  let request:AbortController|undefined;
  const check=()=>{
   request?.abort();const ctl=new AbortController();request=ctl;
   void verifyChecklistStageClient(proof,location.origin,ctl.signal).then(()=>{if(!ctl.signal.aborted)setState("ready");}).catch(()=>{if(!ctl.signal.aborted)setState("denied");});
  };
  const visibility=()=>{if(document.visibilityState==="visible")check();};
  check();window.addEventListener("focus",check);document.addEventListener("visibilitychange",visibility);
  return()=>{request?.abort();window.removeEventListener("focus",check);document.removeEventListener("visibilitychange",visibility);};
 },[proof]);
 if(state!=="ready")return <p role={state==="denied"?"alert":"status"}>{state==="denied"?"Không thể xác minh quyền xem Checklist mẫu.":"Đang xác thực quyền xem Checklist mẫu…"}</p>;
 return <div data-checklist-stage-review={proof.surface}>{children}</div>;
}
