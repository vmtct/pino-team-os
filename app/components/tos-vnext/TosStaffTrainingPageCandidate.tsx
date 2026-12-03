"use client";
// PAP-946: independently prepared canonical page component. Shared host and
// server page must independently authorize before mounting this component.
import {useEffect,useState} from "react";
import {TosVNextAppHeader,TosVNextFrame} from "../tos-ds";
import {TosStaffTrainingCandidate,type StaffTrainingHost} from "./TosStaffTrainingCandidate";
import {createStaffTrainingParentCandidate} from "@/lib/tos-staff-training-parent-candidate";
import {workforceApi} from "@/lib/workforce-api";
import {trainingPageNavigation,type TrainingPageProof,type TrainingPageTab} from "@/lib/tos-staff-training-page-candidate";
export function TosStaffTrainingPageCandidate({proof,tab}:{proof:TrainingPageProof;tab:TrainingPageTab}){
 const links=trainingPageNavigation(proof,tab);
 return links?<AdmittedPage key={links.scopeKey} proof={proof} tab={tab} links={links}/>:null;
}
function AdmittedPage({proof,tab,links}:{proof:TrainingPageProof;tab:TrainingPageTab;links:NonNullable<ReturnType<typeof trainingPageNavigation>>}){
 const [state,setState]=useState<{host:StaffTrainingHost;centerName:string}|null>(null);
 const [failed,setFailed]=useState(false);
 const {actorId,staffMemberId,centerId}=proof;
 useEffect(()=>{
  let active=true;
  void workforceApi.context().then(({data})=>{
   if(!active)return;
   const host=createStaffTrainingParentCandidate({actorId,staffMemberId,centerId},data,{selectedCenter:()=>active?centerId:null});
   const center=data.centers.find(c=>c.id===centerId);
   if(!host||!center){setFailed(true);return;}
   setState({host,centerName:center.displayName});
  }).catch(()=>{if(active)setFailed(true);});
  return()=>{active=false;};
 },[actorId,staffMemberId,centerId]);
 return <TosVNextFrame app="training"><TosVNextAppHeader app="training" station={state?.centerName} onHome={()=>window.location.assign(links.home)}/>
 {failed?<p role="alert">Không thể xác minh quyền truy cập Training.</p>:state?<TosStaffTrainingCandidate host={state.host} scopeKey={links.scopeKey} initialTab={tab} onTabChange={next=>window.location.assign(links[next])}/>:<p role="status">Đang xác minh Training…</p>}
 </TosVNextFrame>;
}
