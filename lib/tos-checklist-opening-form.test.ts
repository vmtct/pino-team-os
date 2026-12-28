import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {ChecklistOpeningForm,type ChecklistOpeningFormRow} from "../app/components/tos-vnext/ChecklistOpeningForm";
import {syncChecklistDraft,tickChecklistItem,beginChecklistPhoto,finishChecklistPhoto,checklistDraftView} from "./tos-checklist-runtime-presentation";
import type {Requirements} from "./tos-checklist-opening-contract";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={centerId:id(1),runningClassId:id(2),localDate:"2026-11-30"};
const requirements=[{itemId:id(3),itemVersion:1,label:"Bàn học",mode:"CHECK" as const},{itemId:id(4),itemVersion:2,label:"Học cụ",mode:"CHECK_PHOTO" as const}];
const snapshot:Requirements={...scope,occurrenceKey:scope.runningClassId+":"+scope.localDate,runningClassVersion:1,assignmentVersion:1,requirements,fingerprint:JSON.stringify([scope.centerId,scope.runningClassId,scope.localDate,1,1,requirements.map(i=>[i.itemId,i.itemVersion,i.label,i.mode])])};
const styles=Object.fromEntries(["openPanel","step","photoPicker","openPreview","photoPlaceholder","primaryButtonWide","cancel"].map(s=>[s,s]));
const noop=()=>{};
const props={styles,slot:(value:string|undefined|null)=>value??"",sample:false,admitted:true,busy:false,overCapacity:false,error:"",onTick:noop,onPhoto:noop,onConfirm:noop,onCancel:noop};
function render(rows:readonly ChecklistOpeningFormRow[],patch:Partial<typeof props>={}){return renderToStaticMarkup(createElement(ChecklistOpeningForm,{...props,...patch,rows}));}
const confirmDisabled=(html:string)=>/<button[^>]*data-tos-slot="primaryButtonWide"[^>]*aria-disabled="true"/.test(html);
test("PAP-2439 controlled form preserves native Checklist slots and one sample vs runtime renderer",()=>{
 const draft=syncChecklistDraft(null,scope,snapshot),rows=checklistDraftView(draft).rows;
 const sample=render(rows,{sample:true}),runtime=render(rows);
 for(const html of [sample,runtime]){
  assert.match(html,/data-tos-slot="openPanel"/);assert.match(html,/aria-label="Bàn học"/);assert.match(html,/aria-label="Ảnh Học cụ"/);
  assert.match(html,/Bắt buộc có ảnh riêng/);assert.match(html,/0\/2 yêu cầu đã hoàn thành/);
  assert.equal((html.match(/type="file"/g)??[]).length,1);assert.equal((html.match(/type="checkbox"/g)??[]).length,2);
  assert.equal(confirmDisabled(html),true);assert.doesNotMatch(html,/<button[^>]*data-tos-slot="primaryButtonWide"[^>]*\sdisabled=""/);
 }
 assert.match(sample,/Dữ liệu mẫu, không gửi hệ thống/);assert.doesNotMatch(runtime,/Dữ liệu mẫu/);
 const adapter=readFileSync("app/components/tos-vnext/ClassOpeningChecklistPanel.tsx","utf8");
 assert.match(adapter,/<ChecklistOpeningForm styles=\{styles\} slot=\{slot\} rows=\{rows\} sample admitted/);
 assert.doesNotMatch(adapter,/data-tos-slot=\{slot\(styles.openPanel\)\}/);
});
test("PAP-2439 actual draft controls remain logically blocked but clickable for pending, denial, busy, capacity and invalid photo",()=>{
 let draft=syncChecklistDraft(null,scope,snapshot);
 for(const item of requirements)draft=tickChecklistItem(draft,item.itemId,true);
 const pending=beginChecklistPhoto(draft,id(4));
 assert.match(render(checklistDraftView(pending.draft).rows),/Đang đọc ảnh/);
 assert.equal(confirmDisabled(render(checklistDraftView(pending.draft).rows)),true);
 const invalid=finishChecklistPhoto(pending.draft,pending.selection,null);
 assert.match(render(checklistDraftView(invalid).rows),/Ảnh không hợp lệ/);
 assert.equal(confirmDisabled(render(checklistDraftView(invalid).rows)),true);
 const next=beginChecklistPhoto(invalid,id(4)),ready=finishChecklistPhoto(next.draft,next.selection,"data:image/jpeg;base64,/9j/4A==");
 const rows=checklistDraftView(ready).rows,html=render(rows);
 assert.match(html,/2\/2 yêu cầu đã hoàn thành/);assert.match(html,/alt="Ảnh Học cụ"/);assert.equal(confirmDisabled(html),false);
 for(const patch of [{admitted:false},{busy:true},{overCapacity:true}])assert.equal(confirmDisabled(render(rows,patch)),true);
 assert.match(render(rows,{busy:true}),/<button[^>]*data-tos-slot="cancel"[^>]*aria-disabled="true"/);
 assert.match(render(rows,{overCapacity:true}),/10 MB/);
});
test("PAP-2439 empty admitted requirement list is a real empty form without camera, not an unauthorized shortcut",()=>{
 const html=render([]);
 assert.match(html,/không có yêu cầu Checklist/);assert.doesNotMatch(html,/type="file"/);
 assert.equal(confirmDisabled(html),false);assert.equal(confirmDisabled(render([],{admitted:false})),true);
});
