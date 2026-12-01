import {test} from "node:test";
import assert from "node:assert/strict";
import {syncChecklistDraft,clearChecklistDraft,tickChecklistItem,beginChecklistPhoto,finishChecklistPhoto,checklistDraftView,checklistDraftAnswers,checklistProofPresentation} from "./tos-checklist-runtime-presentation";
import {parseChecklistClassOpening,type ClassOpeningScope} from "./tos-class-opening-client";
import type {Requirement,Requirements} from "./tos-checklist-opening-contract";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={centerId:id(1),runningClassId:id(2),localDate:"2026-11-30"},other={...scope,runningClassId:id(3)},at="2026-11-30T01:00:00.000Z";
const check:Requirement={itemId:id(10),itemVersion:1,label:"Bàn học",mode:"CHECK"};
const photo:Requirement={itemId:id(11),itemVersion:2,label:"Học cụ",mode:"CHECK_PHOTO"};
const data="data:image/jpeg;base64,/9j/4A==",second="data:image/png;base64,AA==",fail=/CHECKLIST_OPENING_UNVERIFIED/;
function requirements(items:readonly Requirement[],s:ClassOpeningScope=scope,version=1):Requirements{
 return {...s,occurrenceKey:s.runningClassId+":"+s.localDate,runningClassVersion:1,assignmentVersion:version,requirements:items,fingerprint:JSON.stringify([s.centerId,s.runningClassId,s.localDate,1,version,items.map(i=>[i.itemId,i.itemVersion,i.label,i.mode])])};
}
test("PAP-2439 draft requires each real item, ordered answers and exact current fingerprint",()=>{
 const req=requirements([check,photo]);
 let draft=syncChecklistDraft(null,scope,req);
 assert.equal(checklistDraftView(draft).ready,false);
 draft=tickChecklistItem(tickChecklistItem(draft,photo.itemId,true),check.itemId,true);
 assert.equal(checklistDraftView(draft).complete,1);
 assert.throws(()=>checklistDraftAnswers(draft,scope,req),fail);
 assert.throws(()=>beginChecklistPhoto(draft,check.itemId),fail);
 const selecting=beginChecklistPhoto(draft,photo.itemId);
 assert.equal(checklistDraftView(selecting.draft).pending,true);
 assert.equal(checklistDraftView(selecting.draft).ready,false);
 draft=finishChecklistPhoto(selecting.draft,selecting.selection,data);
 assert.deepEqual(checklistDraftAnswers(draft,scope,req),[{itemId:check.itemId,checked:true},{itemId:photo.itemId,checked:true,photo:data}]);
 assert.equal(checklistDraftView(draft).ready,true);
 assert.equal(syncChecklistDraft(draft,scope,req),draft);
 assert.throws(()=>checklistDraftAnswers(draft,other,requirements([check,photo],other)),fail);
 assert.throws(()=>checklistDraftAnswers(draft,scope,requirements([check,photo],scope,2)),fail);
 const reset=syncChecklistDraft(draft,scope,requirements([check,photo],scope,2));
 assert.equal(checklistDraftView(reset).complete,0);
 assert.throws(()=>syncChecklistDraft(draft,scope,{...req,fingerprint:"stale"}),fail);
});
test("PAP-2439 stale image callback cannot finish replacement, cancellation or A-B-A occurrence switch",()=>{
 const req=requirements([photo]),initial=syncChecklistDraft(null,scope,req);
 const old=beginChecklistPhoto(initial,photo.itemId),fresh=beginChecklistPhoto(old.draft,photo.itemId);
 assert.equal(finishChecklistPhoto(fresh.draft,old.selection,data),fresh.draft);
 const ready=finishChecklistPhoto(fresh.draft,fresh.selection,second);
 assert.equal(checklistDraftView(ready).rows[0]?.photoPreview,second);
 const reset=clearChecklistDraft(old.draft),again=beginChecklistPhoto(reset,photo.itemId);
 assert.equal(finishChecklistPhoto(again.draft,old.selection,data),again.draft);
 const switched=syncChecklistDraft(old.draft,other,requirements([photo],other));
 const returned=syncChecklistDraft(switched,scope,req),selected=beginChecklistPhoto(returned,photo.itemId);
 assert.equal(finishChecklistPhoto(selected.draft,old.selection,data),selected.draft);
 const invalid=finishChecklistPhoto(selected.draft,selected.selection,"data:image/svg+xml;base64,AA==");
 assert.equal(checklistDraftView(invalid).rows[0]?.invalidPhoto,true);
 assert.equal(checklistDraftView(invalid).rows[0]?.photoPreview,null);
 const failed=beginChecklistPhoto(invalid,photo.itemId);
 assert.equal(checklistDraftView(finishChecklistPhoto(failed.draft,failed.selection,null)).pending,false);
});
test("PAP-2439 empty and CHECK-only drafts never generate photos; byte caps are explicit",()=>{
 const empty=requirements([],scope,0);
 assert.deepEqual(checklistDraftAnswers(syncChecklistDraft(null,scope,empty),scope,empty),[]);
 const checkOnly=requirements([check]);
 assert.deepEqual(checklistDraftAnswers(tickChecklistItem(syncChecklistDraft(null,scope,checkOnly),check.itemId,true),scope,checkOnly),[{itemId:check.itemId,checked:true}]);
 const items=Array.from({length:6},(_,n)=>({...photo,itemId:id(30+n)})),req=requirements(items);
 let draft=syncChecklistDraft(null,scope,req);
 const large="data:image/png;base64,"+"A".repeat(2*1024*1024);
 for(const item of items){
  draft=tickChecklistItem(draft,item.itemId,true);
  const selecting=beginChecklistPhoto(draft,item.itemId);
  draft=finishChecklistPhoto(selecting.draft,selecting.selection,large);
 }
 assert.equal(checklistDraftView(draft).ready,true);
 const exactMax="data:image/png;base64,"+"A".repeat(Math.floor(2*1024*1024/3)*4)+"AAA=";
 for(const item of items){
  const selecting=beginChecklistPhoto(draft,item.itemId);
  draft=finishChecklistPhoto(selecting.draft,selecting.selection,exactMax);
 }
 assert.equal(checklistDraftView(draft).overCapacity,true);
 assert.throws(()=>checklistDraftAnswers(draft,scope,req),fail);
 const selecting=beginChecklistPhoto(draft,items[0]!.itemId);
 const oversized=finishChecklistPhoto(selecting.draft,selecting.selection,exactMax+"AAAA");
 assert.equal(checklistDraftView(oversized).rows[0]?.invalidPhoto,true);
});
function opened(){
 const roundId=id(21),receiptId=id(20),asset=id(22),nextRound=id(23),nextAsset=id(24),reviewId=id(25),later="2026-11-30T01:01:00.000Z";
 const initial={eventId:roundId,roundId,version:1,occurredAt:at,kind:"SUBMISSION",actorLegalFullName:null,privateAssetId:asset,privateAssetIds:[asset],note:"",verdict:null,reason:null};
 const review={eventId:reviewId,roundId,version:2,occurredAt:later,kind:"REVIEW",actorLegalFullName:null,privateAssetId:null,privateAssetIds:[],note:"",verdict:"REJECTED",reason:"Cần ảnh rõ hơn"};
 const append={...initial,eventId:nextRound,roundId:nextRound,version:3,occurredAt:later,privateAssetId:nextAsset,privateAssetIds:[nextAsset],note:"Bổ sung"};
 const original={kind:"CHECKLIST",openingReceiptId:receiptId,roundId,...scope,runningClassVersion:1,assignmentVersion:1,openedAt:at,items:[{...check,checked:true,privateAssetId:null},{...photo,checked:true,privateAssetId:asset}]};
 const event={eventId:roundId,roundId,version:1,occurredAt:at,staffId:id(26),userId:null,kind:"SUBMISSION",note:"",items:[{itemId:photo.itemId,itemVersion:photo.itemVersion,privateAssetId:asset}]};
 return parseChecklistClassOpening({...scope,state:"OPENED",canConfirm:false,canAppend:true,openedByLegalFullName:null,receipt:{kind:"CLASS_FIRST_OPENED",source:"DELIVERY_COMMITTED_OPEN",receiptId,...scope,occurrenceKey:scope.runningClassId+":"+scope.localDate,openedAt:at},history:[initial,review,append],requirements:null,checklist:{kind:"CHECKLIST",original,version:3,history:[event,{eventId:reviewId,roundId,version:2,occurredAt:later,staffId:id(27),userId:null,kind:"REVIEW",verdict:"REJECTED",reason:"Cần ảnh rõ hơn"},{...event,eventId:nextRound,roundId:nextRound,version:3,occurredAt:later,note:"Bổ sung",items:[{...event.items[0],privateAssetId:nextAsset}]}]}},scope);
}
test("PAP-2439 proof presentation uses actual immutable item names, no fabricated photo or review",()=>{
 const snapshot=opened(),result=checklistProofPresentation(scope,snapshot);
 assert.equal(result?.receiptId,id(20));assert.equal(result?.fileName,photo.label);
 assert.deepEqual(result?.rounds?.map(r=>({status:r.status,photos:r.photos.map(p=>[p.id,p.fileName])})),[{status:"REJECTED",photos:[[id(22),photo.label]]},{status:"PENDING",photos:[[id(24),photo.label]]}]);
 assert.equal(snapshot.opening?.rounds?.[0]?.photos[0]?.fileName,"Ảnh setup");
 assert.throws(()=>checklistProofPresentation(other,snapshot),fail);
 assert.throws(()=>checklistProofPresentation(scope,{...snapshot,opening:{...snapshot.opening!,version:4}}),fail);
 assert.throws(()=>checklistProofPresentation(scope,{...snapshot,opening:{...snapshot.opening!,rounds:snapshot.opening!.rounds!.map((r,n)=>n===1?{...r,photos:[{...r.photos[0]!,id:id(99)}]}:r)}}),fail);
 assert.equal(checklistProofPresentation(scope,{...snapshot,checklist:null}),snapshot.opening);
});
