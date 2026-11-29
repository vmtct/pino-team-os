/** PAP-2439 / PAP-759 — isolated Opening Evidence review fixture. */
import {checklistSeed,checklistFingerprint,requirementsFor,openChecklistFixture,type ChecklistReceipt,type OpeningContext} from "@/lib/pap2439-checklist-fixture";
import type {openingEvidenceApi,EvidenceDetail,OpeningEvidenceRow,EvidenceEvent} from "@/lib/bo-opening-evidence-api";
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
export function createOpeningEvidenceReview():OpeningEvidenceLocalReview{
 const req=requirementsFor(checklistSeed,CHECKLIST_CONTEXT);
 const fixture=openChecklistFixture(checklistSeed,CHECKLIST_CONTEXT,{fingerprint:checklistFingerprint(req),answers:req.map(item=>({itemId:item.id,checked:true,...(item.mode==="CHECK_PHOTO"?{photo:{id:assetId,occurrenceId:CHECKLIST_CONTEXT.occurrenceId,centerId:CHECKLIST_CENTER,actorId:CHECKLIST_CONTEXT.openerId,itemId:item.id}}:{})}))},CHECKLIST_CONTEXT);
 // Generated synthetic visual, not an actual classroom or private user photo.
 const canvas=document.createElement("canvas");canvas.width=480;canvas.height=280;
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Cannot render synthetic photo");
 ctx.fillStyle="#e4eadf";ctx.fillRect(0,0,480,280);ctx.fillStyle="#777f75";ctx.fillRect(20,160,440,120);
 ctx.fillStyle="#c79a6d";for(let i=0;i<3;i++){ctx.fillRect(40+i*150,90,105,45);ctx.fillRect(48+i*150,135,9,80);ctx.fillRect(128+i*150,135,9,80);}
 ctx.fillStyle="#283a2b";ctx.font="bold 20px sans-serif";ctx.fillText("SYNTHETIC · M1",20,30);
 const photos=Object.freeze({[assetId]:canvas.toDataURL("image/png")});
 let row:OpeningEvidenceRow={subjectType:"CLASS",openingReceiptId:CHECKLIST_EVIDENCE,centerId:CHECKLIST_CENTER,workDate:"2026-11-30",subjectLabel:"Piano · Thứ hai",openedAt:started,submittedByLegalFullName:"Nhân viên mẫu",status:"PENDING",latestRoundId:eventId,version:1,lastModifiedAt:started,lastModifiedByLegalFullName:"Nhân viên mẫu",canReview:true};
 let history:EvidenceEvent[]=[{eventId,version:1,kind:"SUBMISSION",roundId:eventId,actorLegalFullName:"Nhân viên mẫu",occurredAt:started,privateAssetId:assetId,privateAssetIds:[assetId],note:"Ảnh minh chứng Checklist mẫu",verdict:null,reason:null}];
 const verify=(center:string,type?:string,id?:string)=>{if(center!==CHECKLIST_CENTER||(type!==undefined&&type!=="CLASS")||(id!==undefined&&id!==CHECKLIST_EVIDENCE))throw Error("Không có quyền xem bản ghi mẫu.");};
 const provider:OpeningEvidenceProvider={
  async list(scope,signal){signal?.throwIfAborted();verify(scope.centerId);const matches=(!scope.status||scope.status===row.status)&&(!scope.subjectType||scope.subjectType===row.subjectType)&&(!scope.startDate||scope.startDate<=row.workDate)&&(!scope.endDate||scope.endDate>=row.workDate)&&(!scope.search||[row.subjectLabel,row.submittedByLegalFullName].some(s=>s?.toLowerCase().includes(scope.search!.toLowerCase())));return {rows:matches&&scope.offset===0?[{...row}]:[],total:matches?1:0};},
  async detail(center,type,id,signal):Promise<EvidenceDetail>{signal?.throwIfAborted();verify(center,type,id);return structuredClone({row,history});},
  async review(input,verdict,reason,_requestKey){verify(input.centerId,input.subjectType,input.openingReceiptId);if(!row.canReview||row.version!==input.version||row.latestRoundId!==input.latestRoundId||verdict==="REJECTED"&&reason.trim().length<8)throw Error("Không đủ điều kiện duyệt.");const at=new Date().toISOString();row={...row,status:verdict,canReview:false,version:2,lastModifiedAt:at,lastModifiedByLegalFullName:"Quản lý mẫu"};history=[...history,{eventId:"00000000-0000-7000-8000-000000000005",version:2,kind:"REVIEW",roundId:eventId,actorLegalFullName:"Quản lý mẫu",occurredAt:at,privateAssetId:null,verdict,reason:reason.trim()}];}
 };
 return {provider,receipt:fixture.receipts[0]!,photos};
}
