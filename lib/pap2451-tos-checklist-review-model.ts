/** PAP-2451: shared isolated TOS Checklist review projection. No live identifiers or transport. */
import {checklistSeed,type ChecklistFixture} from "./pap2439-checklist-fixture";
import type {ClassroomV4ViewModel,OpeningRecord} from "./tos-classroom-v4-view-model";
import {CHECKLIST_CONTEXT,CHECKLIST_CENTER} from "@/app/bo/opening-evidence/checklist-local-review";
export type TosChecklistReviewState={fixture:ChecklistFixture;photos:Readonly<Record<string,string>>;openedAt:string};
export function createTosChecklistReviewState():TosChecklistReviewState{return {fixture:structuredClone(checklistSeed),photos:{},openedAt:""};}
export function tosChecklistReviewModel(state:TosChecklistReviewState):ClassroomV4ViewModel{
 const base:ClassroomV4ViewModel={centerId:CHECKLIST_CENTER,today:"2026-11-30",staffLabel:"Nhân viên mẫu",classes:[{id:CHECKLIST_CONTEXT.occurrenceId,runningClassId:checklistSeed.assignment.classId,eligibleStudentIds:[],name:"Piano · Thứ hai",subject:"piano",path:"Piano Nghệ Thuật",time:"18:00–19:30",room:"Piano Studio",staff:["Nhân viên mẫu"],expected:[]}],data:{students:[],participants:{[CHECKLIST_CONTEXT.occurrenceId]:[]},openings:{},diaries:[],sequence:0},missions:[],diaryReadState:"LOADED",missionReadState:"LOADED",openingReadState:"LOADED",conflictStudentIds:[]};
 const receipt=state.fixture.receipts.find(r=>r.context.occurrenceId===CHECKLIST_CONTEXT.occurrenceId);
 if(!receipt)return base;
 const images=[...receipt.answers.flatMap(answer=>answer.photo?[answer.photo]:[]),...(receipt.setupPhoto?[receipt.setupPhoto]:[])].map(photo=>({id:photo.id,fileName:receipt.requirements.find(item=>item.id===photo.itemId)?.label??"Ảnh setup",preview:state.photos[photo.id]??"",uploadedAt:state.openedAt,uploadedBy:base.staffLabel}));
 const opening:OpeningRecord={openedAt:state.openedAt,openedBy:base.staffLabel,image:images[0]?.preview??"",fileName:images[0]?.fileName??"",version:1,canAppend:false,rounds:[{id:"local-checklist-round",submittedAt:state.openedAt,submittedBy:base.staffLabel,note:"Checklist mẫu",photos:images,status:"PENDING"}]};
 return {...base,data:{...base.data,openings:{[CHECKLIST_CONTEXT.occurrenceId]:opening}}};
}
