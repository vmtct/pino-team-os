/** PAP-2451: shared isolated TOS Checklist review projection. No live identifiers or transport. */
import {checklistSeed,type ChecklistFixture} from "./pap2439-checklist-fixture";
import {recordFixtureBypass,type BypassClassContext,type BypassLedger} from "./pap2439-opening-bypass-fixture";
import type {ClassroomV4ViewModel,OpeningRecord} from "./tos-classroom-v4-view-model";
import {CHECKLIST_CONTEXT,CHECKLIST_CENTER} from "@/app/bo/opening-evidence/checklist-local-review";
export type TosChecklistReviewState={fixture:ChecklistFixture;photos:Readonly<Record<string,string>>;openedAt:string};
export function createTosChecklistReviewState():TosChecklistReviewState{return {fixture:structuredClone(checklistSeed),photos:{},openedAt:""};}
/** Local confirmation only; no new opening, transport or persistence. */
export function recordTosChecklistBypass(state:TosChecklistReviewState,ledger:BypassLedger,classId:string,occurrenceId:string,input:Readonly<{confirmed:boolean;eventId:string;occurredAt:string}>):BypassLedger {
 const authorized:BypassClassContext={centerId:CHECKLIST_CONTEXT.centerId,classId:CHECKLIST_CONTEXT.classId,occurrenceId:CHECKLIST_CONTEXT.occurrenceId,actorId:CHECKLIST_CONTEXT.openerId,actorLabel:"Nhân viên mẫu"};
 const context={...authorized,classId,occurrenceId};
 const receipt=state.fixture.receipts.find(r=>r.context.occurrenceId===occurrenceId);
 const opening=receipt?{centerId:receipt.context.centerId,classId:receipt.context.classId,occurrenceId:receipt.context.occurrenceId,openedAt:state.openedAt}:null;
 return recordFixtureBypass(ledger,context,authorized,input,opening);
}
export function tosChecklistReviewModel(state:TosChecklistReviewState):ClassroomV4ViewModel{
 const base:ClassroomV4ViewModel={centerId:CHECKLIST_CENTER,today:"2026-11-30",staffLabel:"Nhân viên mẫu",classes:[{id:CHECKLIST_CONTEXT.occurrenceId,runningClassId:checklistSeed.assignment.classId,eligibleStudentIds:[],name:"Piano · Thứ hai",subject:"piano",path:"Piano Nghệ Thuật",time:"18:00–19:30",room:"Piano Studio",staff:["Nhân viên mẫu"],expected:[]}],data:{students:[],participants:{[CHECKLIST_CONTEXT.occurrenceId]:[]},openings:{},diaries:[],sequence:0},missions:[],diaryReadState:"LOADED",missionReadState:"LOADED",openingReadState:"LOADED",conflictStudentIds:[]};
 const receipt=state.fixture.receipts.find(r=>r.context.occurrenceId===CHECKLIST_CONTEXT.occurrenceId);
 if(!receipt)return base;
 const images=[...receipt.answers.flatMap(answer=>answer.photo?[answer.photo]:[]),...(receipt.setupPhoto?[receipt.setupPhoto]:[])].map(photo=>({id:photo.id,fileName:receipt.requirements.find(item=>item.id===photo.itemId)?.label??"Ảnh setup",preview:state.photos[photo.id]??"",uploadedAt:state.openedAt,uploadedBy:base.staffLabel}));
 const opening:OpeningRecord={openedAt:state.openedAt,openedBy:base.staffLabel,image:images[0]?.preview??"",fileName:images[0]?.fileName??"",version:1,canAppend:false,rounds:[{id:"local-checklist-round",submittedAt:state.openedAt,submittedBy:base.staffLabel,note:"Checklist mẫu",photos:images,status:"PENDING"}]};
 return {...base,data:{...base.data,openings:{[CHECKLIST_CONTEXT.occurrenceId]:opening}}};
}
