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
