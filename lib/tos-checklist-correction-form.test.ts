import test from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {readFileSync} from "node:fs";
import {ChecklistCorrectionForm} from "../app/components/tos-vnext/ChecklistCorrectionForm";
import {newCorrectionDraft,beginCorrectionPhoto,finishCorrectionPhoto,removeCorrectionPhoto,correctionDraftPhotos,correctionDraftView,correctionPresentationMode} from "./tos-checklist-runtime-presentation";
import type {OriginalChecklist} from "./tos-checklist-opening-contract";
import {classroomEntryWithoutOpening} from "./tos-classroom-mission-entry";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={centerId:id(1),runningClassId:id(2),localDate:"2026-11-30"},at="2026-11-30T01:00:00.000Z";
const a={itemId:id(3),itemVersion:2,label:"Bàn học",mode:"CHECK" as const,checked:true as const,privateAssetId:null};
const b={itemId:id(4),itemVersion:3,label:"Học cụ",mode:"CHECK_PHOTO" as const,checked:true as const,privateAssetId:id(8)};
const c={...b,itemId:id(5),label:"Ánh sáng",privateAssetId:id(9)};
const proof:OriginalChecklist={...scope,openingReceiptId:id(6),roundId:id(7),openedAt:at,runningClassVersion:1,assignmentVersion:1,version:1,items:[a,b,c],history:[{kind:"SUBMISSION",eventId:id(7),roundId:id(7),version:1,occurredAt:at,note:"",items:[{itemId:b.itemId,itemVersion:b.itemVersion,privateAssetId:b.privateAssetId},{itemId:c.itemId,itemVersion:c.itemVersion,privateAssetId:c.privateAssetId}]}]};
const data="data:image/jpeg;base64,/9j/4A==",bad=/CHECKLIST_OPENING_UNVERIFIED/;
test("PAP-2439 correction draft only exposes original photo items, preserves order, receipt and version",()=>{
 let draft=newCorrectionDraft(scope,proof);
 assert.deepEqual(draft.rows.map(row=>row.itemId),[b.itemId,c.itemId]);
 assert.equal(correctionDraftView(draft).ready,false);
 assert.throws(()=>beginCorrectionPhoto(draft,a.itemId,1),bad);
 draft=beginCorrectionPhoto(draft,c.itemId,2);assert.equal(correctionDraftView(draft).pending,true);
 draft=finishCorrectionPhoto(draft,draft.key,c.itemId,2,data);
 draft=beginCorrectionPhoto(draft,b.itemId,3);draft=finishCorrectionPhoto(draft,draft.key,b.itemId,3,data);
 assert.deepEqual(correctionDraftPhotos(draft,scope,proof),[{itemId:b.itemId,itemVersion:3,photo:data},{itemId:c.itemId,itemVersion:3,photo:data}]);
 assert.throws(()=>correctionDraftPhotos(draft,scope,{...proof,openingReceiptId:id(12)}),bad);
 assert.throws(()=>correctionDraftPhotos(draft,scope,{...proof,version:2,history:[...proof.history,proof.history[0]!]}),bad);
 assert.throws(()=>correctionDraftPhotos(draft,{...scope,centerId:id(20)},proof),bad);
});
test("PAP-2439 late correction photo cannot mutate replaced, removed or newly opened draft",()=>{
 const original=newCorrectionDraft(scope,proof),old=beginCorrectionPhoto(original,b.itemId,1),next=beginCorrectionPhoto(old,b.itemId,2);
 assert.equal(finishCorrectionPhoto(next,old.key,b.itemId,1,data),next);
 const removed=removeCorrectionPhoto(next,b.itemId);
 assert.equal(finishCorrectionPhoto(removed,next.key,b.itemId,2,data),removed);
 const reopened=beginCorrectionPhoto(newCorrectionDraft(scope,proof),b.itemId,3);
 assert.equal(finishCorrectionPhoto(reopened,old.key,b.itemId,1,data),reopened);
 const invalid=finishCorrectionPhoto(reopened,reopened.key,b.itemId,3,"data:image/svg+xml;base64,AA==");
 assert.equal(correctionDraftView(invalid).invalid,true);assert.equal(correctionDraftView(invalid).ready,false);
 assert.equal(correctionDraftView(removeCorrectionPhoto(invalid,b.itemId)).dirty,false);
});
test("PAP-2439 correction form preserves native slots, item labels and admission guard",()=>{
 const initial=newCorrectionDraft(scope,proof),pending=beginCorrectionPhoto(initial,b.itemId,1),ready=finishCorrectionPhoto(pending,pending.key,b.itemId,1,data);
 const styles=Object.fromEntries(["proofComposer","step","photoPicker","openPreview","cancel","field","primaryButtonWide"].map(k=>[k,k])),noop=()=>{};
 const props={styles,slot:(v:string|undefined|null)=>v??"",draft:ready,admitted:true,busy:false,note:"Cập nhật",rejected:true,onPhoto:noop,onRemove:noop,onNote:noop,onSubmit:noop,onCancel:noop};
 const render=(patch:Partial<typeof props>={})=>renderToStaticMarkup(createElement(ChecklistCorrectionForm,{...props,...patch}));
 const disabled=(html:string)=>/<button[^>]*data-tos-slot="primaryButtonWide"[^>]*disabled=""/.test(html);
 assert.match(render(),/Ảnh bổ sung Học cụ/);assert.match(render(),/Ảnh bổ sung Ánh sáng/);assert.doesNotMatch(render(),/Bàn học/);
 assert.match(render(),/Gửi bổ sung để duyệt lại/);assert.equal(disabled(render()),false);
 for(const patch of [{draft:initial},{draft:pending},{busy:true},{admitted:false}])assert.equal(disabled(render(patch)),true);
 const parent=readFileSync("app/components/tos-vnext/ClassroomV4Presentation.tsx","utf8");
 assert.match(parent,/await appendChecklistClassOpening\(scope,\{\.\.\.prior,\.\.\.contract\},photos,key,draftNote\)/);
 // Opening and correction authority stay independent of the Mission-only navigation.
 assert.match(parent,/const correctionAdmitted=correctionMode==="CHECKLIST"&&!!correctionDraft/);
 assert.match(parent,/const canWriteExistingDiary=diaryHostAdmitted&&skipConfirmed&&!readOnly/);
 assert.match(parent,/mode==="MISSION_ONLY"\)\{setConfirmedSkipClassId\(""\);setConfirmedMissionEntryClassId\(opening\);\}/);
 const checklist={opening:null,canConfirm:true,checklistContract:{requirements:null,checklist:null}};
 assert.equal(classroomEntryWithoutOpening(checklist,false),"MISSION_ONLY");
 assert.equal(classroomEntryWithoutOpening(null,false),"MISSION_ONLY");
 assert.equal(classroomEntryWithoutOpening(checklist,true),"UNAVAILABLE");
 assert.equal(classroomEntryWithoutOpening({opening:null,canConfirm:true},false),"LEGACY_SKIP");
 assert.match(parent,/correctionDraft&&correctionDraftView\(correctionDraft\).dirty/);
});

test("PAP-2439 refresh cannot downgrade an active Checklist correction to legacy or silently rebind it",()=>{
 const opening={receiptId:proof.openingReceiptId,version:proof.version,openedAt:proof.openedAt,canAppend:true,openedBy:"Staff",image:"",fileName:""};
 const snapshot={opening,canConfirm:false,checklistContract:{requirements:null,checklist:proof}};
 const initial=newCorrectionDraft(scope,proof),pending=beginCorrectionPhoto(initial,b.itemId,1),draft=finishCorrectionPhoto(pending,pending.key,b.itemId,1,data);
 assert.equal(correctionPresentationMode(scope,snapshot,opening,draft,true),"CHECKLIST");
 assert.equal(correctionPresentationMode(scope,snapshot,opening,null,true),"CHECKLIST");
 const old={opening,canConfirm:false};
 const legacy={...old,checklistContract:{requirements:null,checklist:null}};
 for(const altered of [undefined,old,legacy,{...snapshot,opening:null},{...snapshot,opening:{...opening,canAppend:false}},{...snapshot,checklistContract:{...snapshot.checklistContract,checklist:{...proof,centerId:id(20)}}},{...snapshot,checklistContract:{...snapshot.checklistContract,checklist:{...proof,version:2}}}]){
  assert.equal(correctionPresentationMode(scope,altered,opening,draft,true),"UNAVAILABLE");
 }
 assert.equal(correctionPresentationMode(scope,snapshot,undefined,draft,true),"UNAVAILABLE");
 assert.equal(correctionPresentationMode(scope,snapshot,{...opening,version:2},draft,true),"UNAVAILABLE");
 assert.equal(correctionPresentationMode(scope,snapshot,opening,draft,false),"UNAVAILABLE");
 assert.equal(correctionPresentationMode(scope,old,opening,null,true),"LEGACY");
 assert.equal(correctionPresentationMode(scope,legacy,opening,null,true),"LEGACY");
 assert.equal(correctionDraftView(draft).dirty,true);
 const parent=readFileSync("app/components/tos-vnext/ClassroomV4Presentation.tsx","utf8");
 assert.match(parent,/correctionDraft\|\|correctionMode!=="LEGACY"/);
 assert.match(parent,/!proofChecklist&&!correctionDraft&&correctionMode==="LEGACY"/);
 assert.match(parent,/appendOpen&&correctionDraft&&\(!proofOpening\|\|!proofClass\)/);
 assert.match(parent,/if\(isPhotoDirty\)\{requestPhotoDiscard\("close"\);return;\}const c=classes.find/);
});
