/** PAP-2439: local presentation state only. No fetch, storage, authorization,
 * opening receipt, or upload is generated here. Core remains the OPEN truth. */
import {checklistError,parseRequirements,confirmAnswers,type Requirements,type Requirement,type ChecklistAnswer} from "./tos-checklist-opening-contract";
import type {ClassOpeningScope,ChecklistClassOpeningSnapshot} from "./tos-class-opening-client";
import type {OpeningRecord} from "./tos-classroom-v4-view-model";
type Photo={data:string;bytes:number};
type DraftItem=Readonly<{requirement:Requirement;checked:boolean;pending:number|null;photo:Readonly<Photo>|null;invalidPhoto:boolean}>;
export type ChecklistDraft=Readonly<{requirements:Requirements;sequence:number;items:readonly DraftItem[]}>;
export type PhotoSelection=Readonly<{fingerprint:string;itemId:string;generation:number}>;
const MAX_ITEM=2*1024*1024,MAX_TOTAL=10*1024*1024;
function ensure(value:unknown):asserts value{if(!value)throw checklistError();}
function makeDraft(snapshot:Requirements,sequence:number):ChecklistDraft{
 return Object.freeze({requirements:snapshot,sequence,items:Object.freeze(snapshot.requirements.map(requirement=>Object.freeze({requirement,checked:false,pending:null,photo:null,invalidPhoto:false})))});
}
function checkedCurrent(draft:ChecklistDraft,scope:ClassOpeningScope,snapshot:Requirements){
 const current=parseRequirements(snapshot,scope);
 ensure(current.fingerprint===draft.requirements.fingerprint);
 return current;
}
function advance(draft:ChecklistDraft){ensure(Number.isSafeInteger(draft.sequence)&&draft.sequence>=0&&draft.sequence<Number.MAX_SAFE_INTEGER);return draft.sequence+1;}
function change(draft:ChecklistDraft,itemId:string,update:(row:DraftItem)=>DraftItem,sequence=draft.sequence):ChecklistDraft{
 ensure(draft.items.some(row=>row.requirement.itemId===itemId));
 return Object.freeze({...draft,sequence,items:Object.freeze(draft.items.map(row=>row.requirement.itemId===itemId?Object.freeze(update(row)):row))});
}
export function syncChecklistDraft(previous:ChecklistDraft|null,scope:ClassOpeningScope,snapshot:Requirements):ChecklistDraft{
 const current=parseRequirements(snapshot,scope);
 if(previous?.requirements.fingerprint===current.fingerprint)return previous;
 return makeDraft(current,previous?advance(previous):0);
}
export function clearChecklistDraft(draft:ChecklistDraft):ChecklistDraft{
 return makeDraft(draft.requirements,advance(draft));
}
export function tickChecklistItem(draft:ChecklistDraft,itemId:string,checked:boolean):ChecklistDraft{
 ensure(typeof checked==="boolean");
 return change(draft,itemId,row=>({...row,checked}));
}
export function beginChecklistPhoto(draft:ChecklistDraft,itemId:string):Readonly<{draft:ChecklistDraft;selection:PhotoSelection}>{
 const generation=advance(draft),selection=Object.freeze({fingerprint:draft.requirements.fingerprint,itemId,generation});
 const next=change(draft,itemId,row=>{
  ensure(row.requirement.mode==="CHECK_PHOTO");
  return {...row,photo:null,pending:generation,invalidPhoto:false};
 },generation);
 return {draft:next,selection};
}
function decodePhoto(data:string){
 ensure(typeof data==="string"&&data.length<=Math.ceil(MAX_ITEM/3)*4+64);
 const match=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
 ensure(match?.[1]&&match[2]&&match[2].length%4===0);
 const base64=match[2],padding=base64.endsWith("==")?2:base64.endsWith("=")?1:0,bytes=base64.length/4*3-padding;
 ensure(bytes>0&&bytes<=MAX_ITEM);
 return {mimeType:match[1],base64,bytes};
}
/** The browser must finish image decoding before delivering the data URI.
 * Late callbacks for replaced, canceled or switched occurrences are ignored. */
export function finishChecklistPhoto(draft:ChecklistDraft,selection:PhotoSelection,data:string|null):ChecklistDraft{
 const row=draft.items.find(item=>item.requirement.itemId===selection.itemId);
 if(selection.fingerprint!==draft.requirements.fingerprint||!row||row.pending!==selection.generation||row.requirement.mode!=="CHECK_PHOTO")return draft;
 let photo:Readonly<Photo>|null=null;
 if(data!==null){try{photo=Object.freeze({data,bytes:decodePhoto(data).bytes});}catch{/* A malformed local preview is never a completed photo. */}}
 return change(draft,selection.itemId,item=>({...item,pending:null,photo,invalidPhoto:photo===null}));
}
export function checklistDraftView(draft:ChecklistDraft){
 const rows=draft.items.map(row=>({itemId:row.requirement.itemId,itemVersion:row.requirement.itemVersion,label:row.requirement.label,mode:row.requirement.mode,checked:row.checked,photoPreview:row.photo?.data??null,pending:row.pending!==null,invalidPhoto:row.invalidPhoto,
  complete:row.checked&&row.pending===null&&(row.requirement.mode==="CHECK"||row.photo!==null)}));
 const complete=rows.filter(row=>row.complete).length,bytes=draft.items.reduce((sum,row)=>sum+(row.photo?.bytes??0),0),overCapacity=bytes>MAX_TOTAL;
 return {rows,complete,total:rows.length,pending:rows.some(row=>row.pending),overCapacity,ready:complete===rows.length&&!overCapacity};
}
/** An empty authorized Checklist yields an empty answer list, not a fake photo.
 * A stale scope/fingerprint never borrows a prior occurrence's draft. */
export function checklistDraftAnswers(draft:ChecklistDraft,scope:ClassOpeningScope,snapshot:Requirements):readonly ChecklistAnswer[]{
 const current=checkedCurrent(draft,scope,snapshot);
 ensure(checklistDraftView(draft).ready);
 ensure(draft.items.length===current.requirements.length&&draft.items.every((row,i)=>row.requirement.itemId===current.requirements[i]?.itemId&&row.requirement.itemVersion===current.requirements[i]?.itemVersion));
 const answers=draft.items.map(row=>Object.freeze({itemId:row.requirement.itemId,checked:row.checked,...(row.photo?{photo:row.photo.data}:{})}));
 confirmAnswers(current,scope,answers,decodePhoto);
 return Object.freeze(answers);
}
/** Label only the photos already admitted by the parsed immutable snapshot.
 * Legacy receipts stay legacy; no synthetic evidence is created for CHECK. */
export function checklistProofPresentation(scope:ClassOpeningScope,snapshot:ChecklistClassOpeningSnapshot):OpeningRecord|null{
 const opening=snapshot.opening,proof=snapshot.checklist;
 if(!proof)return opening;
 ensure(opening&&opening.receiptId===proof.openingReceiptId&&opening.openedAt===proof.openedAt&&opening.version===proof.version&&opening.rounds&&proof.centerId===scope.centerId&&proof.runningClassId===scope.runningClassId&&proof.localDate===scope.localDate);
 const byId=new Map(proof.items.map(item=>[item.itemId,item]));
 const submissions=proof.history.filter(event=>event.kind==="SUBMISSION");
 ensure(submissions.length===opening.rounds.length&&proof.history.length===proof.version);
 const rounds=opening.rounds.map((round,n)=>{
  const event=submissions[n];
  ensure(event&&event.roundId===round.id&&event.occurredAt===round.submittedAt&&event.note===round.note&&event.items.length===round.photos.length);
  const review=proof.history[event.version];
  if(review?.kind==="REVIEW"){ensure(review.roundId===round.id&&review.verdict===round.status&&review.reason===round.reason&&review.occurredAt===round.reviewedAt);}
  else ensure(round.status==="PENDING");
  const photos=round.photos.map((photo,i)=>{
   const binding=event.items[i],item=binding&&byId.get(binding.itemId);
   ensure(binding&&item?.mode==="CHECK_PHOTO"&&binding.itemVersion===item.itemVersion&&binding.privateAssetId===photo.id);
   return {...photo,fileName:item.label};
  });
  return {...round,photos};
 });
 return {...opening,rounds,fileName:rounds[0]?.photos[0]?.fileName??""};
}
