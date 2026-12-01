/** PAP-2504: verified projection of Core's immutable item and correction history.
 * The ordinary evidence ledger must already be validated by the caller.
 * No local fixture, data URL, new permission, or transport authority. */
import type { EvidenceEvent, OpeningEvidenceRow } from "./bo-opening-evidence-api";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const id=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v);
const object=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);
const integer=(v:unknown,min:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min;
function requireProof(value:unknown):asserts value{if(!value)throw Error("Checklist không khớp lịch sử bằng chứng, dữ liệu không hợp lệ.");}
export type VerifiedChecklistItem=Readonly<{itemId:string;itemVersion:number;label:string;mode:"CHECK"|"CHECK_PHOTO";checked:true;privateAssetId:string|null}>;
type ItemMedia=Readonly<{itemId:string;itemVersion:number;privateAssetId:string}>;
type Base=Readonly<{eventId:string;roundId:string;version:number;occurredAt:string}>;
export type VerifiedChecklistEvent=(Base&Readonly<{kind:"SUBMISSION";note:string;items:readonly ItemMedia[]}>)|(Base&Readonly<{kind:"REVIEW";verdict:"APPROVED"|"REJECTED";reason:string}>);
export type VerifiedChecklistEvidence=Readonly<{kind:"CHECKLIST";original:Readonly<{kind:"CHECKLIST";centerId:string;openingReceiptId:string;runningClassId:string;localDate:string;openedAt:string;roundId:string;runningClassVersion:number;assignmentVersion:number;items:readonly VerifiedChecklistItem[]}>;version:number;history:readonly VerifiedChecklistEvent[]}>;
export function parseVerifiedChecklistEvidence(value:unknown,row:OpeningEvidenceRow,ledger:readonly EvidenceEvent[]):VerifiedChecklistEvidence{
 requireProof(row.subjectType==="CLASS"&&object(value)&&value.kind==="CHECKLIST"&&value.version===row.version&&Array.isArray(value.history)&&value.history.length===ledger.length&&ledger.length===row.version&&ledger.length>0&&object(value.original));
 const original=value.original,first=ledger[0];
 requireProof(first?.kind==="SUBMISSION"&&first.occurredAt===row.openedAt&&original.kind==="CHECKLIST"&&original.centerId===row.centerId&&original.openingReceiptId===row.openingReceiptId&&original.localDate===row.workDate&&original.openedAt===row.openedAt&&original.roundId===first.roundId&&id(original.runningClassId)&&integer(original.runningClassVersion,1)&&integer(original.assignmentVersion,0)&&Array.isArray(original.items)&&(original.assignmentVersion!==0||original.items.length===0));
 const items:VerifiedChecklistItem[]=[],seen=new Set<string>(),originalAssets=new Set<string>();
 for(const raw of original.items as unknown[]){
  requireProof(object(raw)&&id(raw.itemId)&&!seen.has(raw.itemId)&&integer(raw.itemVersion,1)&&typeof raw.label==="string"&&raw.label===raw.label.trim()&&raw.label.length>0&&raw.label.length<=200&&(raw.mode==="CHECK"||raw.mode==="CHECK_PHOTO")&&raw.checked===true);
  const asset=raw.privateAssetId;
  requireProof(raw.mode==="CHECK"?asset===null:id(asset)&&!originalAssets.has(asset));
  requireProof(asset===null||id(asset));
  seen.add(raw.itemId);if(asset!==null)originalAssets.add(asset);
  items.push(Object.freeze({itemId:raw.itemId,itemVersion:raw.itemVersion,label:raw.label,mode:raw.mode,checked:true,privateAssetId:asset}));
 }
 requireProof(originalAssets.size<=10);
 const projected:VerifiedChecklistEvent[]=[],usedAssets=new Set<string>();
 let previousStaff:string|null=null,lastTime=row.openedAt;
 for(let i=0;i<ledger.length;i++){
  const event=ledger[i],raw:unknown=value.history[i];
  requireProof(event&&object(raw)&&raw.eventId===event.eventId&&raw.roundId===event.roundId&&raw.version===event.version&&raw.kind===event.kind&&raw.occurredAt===event.occurredAt&&typeof raw.occurredAt==="string"&&raw.occurredAt>=lastTime&&(raw.staffId===null||id(raw.staffId))&&(raw.userId===null||id(raw.userId))&&(raw.staffId!==null||raw.userId!==null));
  lastTime=event.occurredAt;
  const base={eventId:event.eventId,roundId:event.roundId,version:event.version,occurredAt:event.occurredAt};
  if(event.kind==="REVIEW"){
   requireProof(i>0&&ledger[i-1]?.kind==="SUBMISSION"&&raw.staffId!==previousStaff&&(raw.verdict==="APPROVED"||raw.verdict==="REJECTED")&&raw.verdict===event.verdict&&typeof raw.reason==="string"&&raw.reason===event.reason);
   projected.push(Object.freeze({...base,kind:"REVIEW",verdict:raw.verdict,reason:raw.reason}));continue;
  }
  requireProof(id(raw.staffId)&&raw.userId===null&&typeof raw.note==="string"&&raw.note===(event.note??"")&&Array.isArray(raw.items));
  previousStaff=raw.staffId;
  const assets=event.privateAssetIds??(event.privateAssetId?[event.privateAssetId]:[]);
  requireProof(raw.items.length===assets.length&&assets.length<=10&&(i===0||assets.length>0));
  const required=items.filter(x=>x.mode==="CHECK_PHOTO");
  if(i===0)requireProof(required.length===assets.length);
  const mapped:ItemMedia[]=[];let previousIndex=-1;
  for(let n=0;n<assets.length;n++){
   const entry:unknown=raw.items[n],asset=assets[n];
   requireProof(object(entry)&&id(asset)&&entry.privateAssetId===asset&&!usedAssets.has(asset));
   const index=items.findIndex(item=>item.itemId===entry.itemId),item=items[index];
   requireProof(index>previousIndex&&item?.mode==="CHECK_PHOTO"&&entry.itemVersion===item.itemVersion&&(i!==0||required[n]===item&&item.privateAssetId===asset));
   previousIndex=index;usedAssets.add(asset);
   mapped.push(Object.freeze({itemId:item.itemId,itemVersion:item.itemVersion,privateAssetId:asset}));
  }
  projected.push(Object.freeze({...base,kind:"SUBMISSION",note:raw.note,items:Object.freeze(mapped)}));
 }
 return Object.freeze({kind:"CHECKLIST",original:Object.freeze({kind:"CHECKLIST",centerId:row.centerId,openingReceiptId:row.openingReceiptId,runningClassId:original.runningClassId,localDate:row.workDate,openedAt:row.openedAt,roundId:first.roundId,runningClassVersion:original.runningClassVersion,assignmentVersion:original.assignmentVersion,items:Object.freeze(items)}),version:row.version,history:Object.freeze(projected)});
}
