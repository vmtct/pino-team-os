// PAP-2439 / PAP-759: local M1 presentation adapter; no live API DTO or write path.
import {projectFixtureBypass,type BypassClassContext,type BypassLedger,type OpeningFact} from "./pap2439-opening-bypass-fixture";
export type BypassAuditSubject = Readonly<Pick<BypassClassContext,"centerId"|"occurrenceId"|"classId"> & {subjectId:string;subjectLabel:string;centerLabel:string;workDate:string}>;
export function createBypassAuditView(ledger:BypassLedger,subject:BypassAuditSubject,opening:OpeningFact|null) {
 const projection=projectFixtureBypass(ledger,subject,opening);
 if(!projection.hasBypass)return null;
 const history=projection.history.map(event=>({eventId:event.eventId,actorLabel:event.actorLabel,actorId:event.actorId,occurredAt:event.occurredAt,action:"Vào không mở" as const}));
 const latest=history.reduce((a,b)=>Date.parse(a.occurredAt)>=Date.parse(b.occurredAt)?a:b);
 return {subject,openingState:projection.openingState,openedAt:projection.openedAt,openingLabel:projection.openingState==="OPEN"?"Đã mở":"Chưa mở",auditLabel:"Vào không mở" as const,history,latest};
}
export type BypassAuditView = NonNullable<ReturnType<typeof createBypassAuditView>>;
/** Separate local record: no fake receipt, submission or review status. */
export function bypassOnlyTableRecord(view:BypassAuditView) {
 if(view.openingState!=="NOT_OPENED")throw Error("OPENED_SUBJECT_REQUIRES_REAL_EVIDENCE");
 return {id:"BYPASS:"+view.subject.subjectId,name:view.subject.subjectLabel,subjectType:"Lớp học",workDate:view.subject.workDate,submittedBy:"—",status:view.openingLabel+" · "+view.auditLabel,openedAt:"—",createdAt:view.history[0]!.occurredAt,createdBy:view.history[0]!.actorLabel,updatedAt:view.latest.occurredAt,updatedBy:view.latest.actorLabel};
}

/** Local candidate only; never a live receipt ID or an admission decision. */
export const BYPASS_DETAIL_SUBJECT="00000000-0000-7000-8000-000000000006";
export function bypassOnlyDetailModel(view:BypassAuditView,centerId:string,subjectId:string){
 if(view.openingState!=="NOT_OPENED"||centerId!==view.subject.centerId||subjectId!==BYPASS_DETAIL_SUBJECT||subjectId!==view.subject.subjectId)throw Error("BYPASS_DETAIL_SCOPE_DENIED");
 return {href:"/bo/opening-evidence/class/"+subjectId+"?centerId="+encodeURIComponent(centerId),returnTo:"/bo/opening-evidence?centerId="+encodeURIComponent(centerId),properties:[
  {key:"center",label:"Cơ sở",value:view.subject.centerLabel},
  {key:"occurrence",label:"Buổi học",value:view.subject.subjectLabel},
  {key:"date",label:"Ngày",value:view.subject.workDate},
  {key:"status",label:"Trạng thái",value:view.openingLabel+" · "+view.auditLabel},
  {key:"opened",label:"Mở lúc",value:"—"},
  {key:"actor",label:"Người thực hiện",value:view.latest.actorLabel},
  {key:"time",label:"Thời gian",value:view.latest.occurredAt}
 ]};
}
