/** PAP-2439 / PAP-759 — isolated Opening Evidence review fixture. */
import {checklistSeed,checklistFingerprint,requirementsFor,openChecklistFixture,type ChecklistReceipt,type OpeningContext} from "@/lib/pap2439-checklist-fixture";
import type {openingEvidenceApi,EvidenceDetail,OpeningEvidenceRow,EvidenceEvent} from "@/lib/bo-opening-evidence-api";
import {checklistMockMedia} from "./checklist-mock-media";
import {recordFixtureBypass,type BypassClassContext} from "@/lib/pap2439-opening-bypass-fixture";
import {createBypassAuditView,BYPASS_DETAIL_SUBJECT,type BypassAuditSubject} from "@/lib/pap2439-opening-bypass-presentation";
export const CHECKLIST_CENTER="00000000-0000-7000-8000-000000000002";
export const CHECKLIST_EVIDENCE="00000000-0000-7000-8000-000000000001";
export const CHECKLIST_EVIDENCE_ROUTE="/bo/opening-evidence/class/"+CHECKLIST_EVIDENCE;
export const CHECKLIST_CONTEXT:OpeningContext={classId:checklistSeed.assignment.classId,occurrenceId:"occurrence-01",centerId:CHECKLIST_CENTER,openerId:"CHECKLIST-STAFF-MOCK",diaryOnly:false};
const assetId="00000000-0000-7000-8000-000000000003",eventId="00000000-0000-7000-8000-000000000004";
const started="2026-11-30T11:00:00.000Z";
export type OpeningEvidenceProvider=Pick<typeof openingEvidenceApi,"list"|"detail"|"review">;
export type OpeningEvidenceLocalReview={
 provider:OpeningEvidenceProvider;
 receipt:ChecklistReceipt;
 photos:Readonly<Record<string,string>>;
};
export function createOpeningEvidenceReview(centerId=CHECKLIST_CENTER):OpeningEvidenceLocalReview{
 const context:OpeningContext={...CHECKLIST_CONTEXT,centerId};
 const req=requirementsFor(checklistSeed,context);
 const fixture=openChecklistFixture(checklistSeed,context,{fingerprint:checklistFingerprint(req),answers:req.map(item=>({itemId:item.id,checked:true,...(item.mode==="CHECK_PHOTO"?{photo:{id:assetId,occurrenceId:context.occurrenceId,centerId:centerId,actorId:context.openerId,itemId:item.id}}:{})}))},context);
 // Public R2-origin fixture only; same bytes for thumbnail and viewer.
 const photos=Object.freeze({[assetId]:checklistMockMedia.src});
 let row:OpeningEvidenceRow={subjectType:"CLASS",openingReceiptId:CHECKLIST_EVIDENCE,centerId:centerId,workDate:"2026-11-30",subjectLabel:"Piano · Thứ hai",openedAt:started,submittedByLegalFullName:"Nhân viên mẫu",status:"PENDING",latestRoundId:eventId,version:1,lastModifiedAt:started,lastModifiedByLegalFullName:"Nhân viên mẫu",canReview:true};
 let history:EvidenceEvent[]=[{eventId,version:1,kind:"SUBMISSION",roundId:eventId,actorLegalFullName:"Nhân viên mẫu",occurredAt:started,privateAssetId:assetId,privateAssetIds:[assetId],note:"Ảnh minh chứng Checklist mẫu",verdict:null,reason:null}];
 const verify=(center:string,type?:string,id?:string)=>{if(center!==centerId||(type!==undefined&&type!=="CLASS")||(id!==undefined&&id!==CHECKLIST_EVIDENCE))throw Error("Không có quyền xem bản ghi mẫu.");};
 const provider:OpeningEvidenceProvider={
  async list(scope,signal){signal?.throwIfAborted();verify(scope.centerId);const matches=(!scope.status||scope.status===row.status)&&(!scope.subjectType||scope.subjectType===row.subjectType)&&(!scope.startDate||scope.startDate<=row.workDate)&&(!scope.endDate||scope.endDate>=row.workDate)&&(!scope.search||[row.subjectLabel,row.submittedByLegalFullName].some(s=>s?.toLowerCase().includes(scope.search!.toLowerCase())));return {rows:matches&&scope.offset===0?[{...row}]:[],total:matches?1:0};},
  async detail(center,type,id,signal):Promise<EvidenceDetail>{signal?.throwIfAborted();verify(center,type,id);return structuredClone({row,history});},
  async review(input,verdict,reason,_requestKey){verify(input.centerId,input.subjectType,input.openingReceiptId);if(!row.canReview||row.version!==input.version||row.latestRoundId!==input.latestRoundId||verdict==="REJECTED"&&reason.trim().length<8)throw Error("Không đủ điều kiện duyệt.");const at=new Date().toISOString();row={...row,status:verdict,canReview:false,version:2,lastModifiedAt:at,lastModifiedByLegalFullName:"Quản lý mẫu"};history=[...history,{eventId:"00000000-0000-7000-8000-000000000005",version:2,kind:"REVIEW",roundId:eventId,actorLegalFullName:"Quản lý mẫu",occurredAt:at,privateAssetId:null,verdict,reason:reason.trim()}];}
 };
 return {provider,receipt:fixture.receipts[0]!,photos};
}

/** Same isolated bypass subject for local and authenticated Staging review. */
export function createOpeningBypassReview(centerId=CHECKLIST_CENTER){
 const context:BypassClassContext={centerId,classId:CHECKLIST_CONTEXT.classId,occurrenceId:"occurrence-02",actorId:"CHECKLIST-STAFF-MOCK",actorLabel:"Nhân viên mẫu"};
 const subject:BypassAuditSubject={centerId,classId:context.classId,occurrenceId:context.occurrenceId,subjectId:BYPASS_DETAIL_SUBJECT,subjectLabel:"Piano · Thứ hai (buổi chưa mở)",centerLabel:"Cần Thơ · Mẫu",workDate:"2026-11-30"};
 return createBypassAuditView(recordFixtureBypass([],context,context,{confirmed:true,eventId:"CHECKLIST-BYPASS-EVENT-002",occurredAt:"2026-11-30T12:00:00.000Z"},null),subject,null)??undefined;
}
