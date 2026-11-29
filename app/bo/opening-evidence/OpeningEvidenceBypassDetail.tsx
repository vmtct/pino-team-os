"use client";
import {BoFullDetail} from "@/app/bo/components/BoFullDetail";
import {BoProperties} from "@/app/bo/components/BoProperties";
import {OpeningEvidenceBypassAudit} from "./OpeningEvidenceBypassAudit";
import {evidenceTime} from "./OpeningEvidenceStageGate";
import {bypassOnlyDetailModel,type BypassAuditView} from "@/lib/pap2439-opening-bypass-presentation";

/** PAP-2439 local candidate; route admission remains separate. No review or photo command. */
export function OpeningEvidenceBypassDetail({view,centerId,subjectId,activeTab}:{view:BypassAuditView;centerId:string;subjectId:string;activeTab?:string}){
 const detail=bypassOnlyDetailModel(view,centerId,subjectId);
 return <BoFullDetail designVariant="business-v25" title={view.subject.subjectLabel} description="Lớp học · Vào không mở" currentUrl={detail.href} returnTo={detail.returnTo} activeTab={activeTab} tabs={[
  {id:"overview",label:"Tổng quan",content:<BoProperties items={detail.properties.map(p=>({...p,value:p.key==="time"?evidenceTime(p.value):p.value}))}/>},
  {id:"checklist",label:"Checklist",content:<section className="v24-prop-section" aria-label="Checklist chưa gửi"><p role="status">Chưa mở lớp. Chưa có Checklist hoặc ảnh minh chứng để duyệt.</p></section>},
  {id:"history",label:"Lịch sử",content:<OpeningEvidenceBypassAudit view={view} formatTime={evidenceTime}/>},
 ]}/>;
}
