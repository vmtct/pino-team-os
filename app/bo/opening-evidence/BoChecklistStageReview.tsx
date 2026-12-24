"use client";
import {useMemo} from "react";
import {BoRegistrationWorkspace,type BoWorkspaceSource} from "@/app/bo/components/registration/BoRegistrationWorkspace";
import {useBoStagingUser} from "@/app/bo/components/registration/BoRuntimeBoundary";
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {ChecklistStageBoundary} from "@/app/shared/checklist/ChecklistStageBoundary";
import type {ChecklistStageProof} from "@/lib/pap2451-checklist-stage-client";
import {classTableModule} from "@/app/bo/running-classes/running-class-presentation";
import {createRunningClassReview} from "@/app/bo/running-classes/running-class-review";
import {OpeningEvidenceStageGate} from "./OpeningEvidenceStageGate";
import {OpeningEvidenceBypassDetail} from "./OpeningEvidenceBypassDetail";
import {BYPASS_DETAIL_SUBJECT} from "@/lib/pap2439-opening-bypass-presentation";
import OpeningEvidenceDetail from "./[subjectType]/[receiptId]/OpeningEvidenceDetail";
import {CHECKLIST_EVIDENCE,createOpeningEvidenceReview,createOpeningBypassReview} from "./checklist-local-review";
import school from "@/public/bo-authority-source/school-adapters.js";
type Proof=Extract<ChecklistStageProof,{surface:"BO"}>;
export function BoChecklistStageReview({proof,detail=false,bypass=false,tab}:{proof:Proof;detail?:boolean;bypass?:boolean;tab?:string}){
 return <ChecklistStageBoundary proof={proof}><Fixture key={proof.actorId+":"+proof.centerId+":"+proof.module} proof={proof} detail={detail} bypass={bypass} tab={tab}/></ChecklistStageBoundary>;
}
function Fixture({proof,detail,bypass,tab}:{proof:Proof;detail:boolean;bypass:boolean;tab?:string}){
 const user=useBoStagingUser();
 const classReview=useMemo(()=>createRunningClassReview({checklist:true,centerId:proof.centerId}),[proof.centerId]);
 const evidenceReview=useMemo(()=>createOpeningEvidenceReview(proof.centerId),[proof.centerId]);
 const bypassView=useMemo(()=>createOpeningBypassReview(proof.centerId),[proof.centerId]);
 const source=useMemo<BoWorkspaceSource>(()=>({
  ephemeral:true,modules:{...school.modules,classes:classTableModule(school.modules.classes)},runningClassReview:classReview,
  routeForModule:key=>key==="classes"?"/bo/running-classes":"#unavailable-review-module",
  scopeLabel:()=>"M1 · Dữ liệu mẫu — không ghi vào hệ thống",
  load:async key=>{if(key!=="classes")throw Error("Review module only");return classReview.list();}
 }),[classReview]);
 if(!user)return <p role="alert">Không thể xác minh phiên BO.</p>;
 return <TddPreferencePolicy.Provider value="ephemeral">{proof.module==="class"?<BoRegistrationWorkspace source={source} moduleKey="classes" currentUser={{displayName:"M1 · Dữ liệu mẫu"}}/>:<><p role="status">M1 · Dữ liệu mô phỏng, không ghi hệ thống.</p>{detail?bypass?(bypassView?<OpeningEvidenceBypassDetail view={bypassView} centerId={proof.centerId} subjectId={BYPASS_DETAIL_SUBJECT} activeTab={tab}/>:<p role="alert">Không thể xem bản ghi mẫu.</p>):<OpeningEvidenceDetail subjectType="CLASS" receiptId={CHECKLIST_EVIDENCE} activeTab={tab} localReview={evidenceReview}/>:<OpeningEvidenceStageGate localReview={evidenceReview} localBypass={bypassView}/>}</>}</TddPreferencePolicy.Provider>;
}
