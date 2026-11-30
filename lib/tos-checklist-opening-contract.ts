/** PAP-2439: exact Core requirements and immutable initial checklist proof.
 * The current authorization and the OPEN fact still belong to Core. */
import type {ClassOpeningScope} from "./tos-class-opening-client";
export type Requirement=Readonly<{itemId:string;itemVersion:number;label:string;mode:"CHECK"|"CHECK_PHOTO"}>;
export type Requirements=Readonly<ClassOpeningScope&{occurrenceKey:string;runningClassVersion:number;assignmentVersion:number;requirements:readonly Requirement[];fingerprint:string}>;
export type OriginalItem=Readonly<Requirement&{checked:true;privateAssetId:string|null}>;
export type OriginalChecklist=Readonly<ClassOpeningScope&{openingReceiptId:string;roundId:string;openedAt:string;runningClassVersion:number;assignmentVersion:number;version:number;items:readonly OriginalItem[]}>;
export type ChecklistAnswer=Readonly<{itemId:string;checked:boolean;photo?:string}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const id=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v);
const version=(v:unknown,min:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min;
const label=(v:unknown):v is string=>typeof v==="string"&&v===v.trim()&&v.length>0&&v.length<=200;
const date=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00.000Z"))&&new Date(v+"T00:00:00.000Z").toISOString()===v+"T00:00:00.000Z";
const time=(v:string)=>Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
export const checklistError=()=>new Error("CHECKLIST_OPENING_UNVERIFIED");
export function checklistObject(v:unknown):v is Record<string,unknown>{return v!==null&&typeof v==="object"&&!Array.isArray(v);}
function requireValue(v:unknown):asserts v{if(!v)throw checklistError();}
function record(v:unknown,keys:readonly string[]){requireValue(checklistObject(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k)));return v;}
function array(v:unknown):unknown[]{requireValue(Array.isArray(v));return v;}
function matches(r:Record<string,unknown>,scope:ClassOpeningScope){return id(scope.centerId)&&id(scope.runningClassId)&&date(scope.localDate)&&r.centerId===scope.centerId&&r.runningClassId===scope.runningClassId&&r.localDate===scope.localDate;}
function requirement(r:Record<string,unknown>):Requirement{
 requireValue(id(r.itemId)&&version(r.itemVersion,1)&&label(r.label)&&(r.mode==="CHECK"||r.mode==="CHECK_PHOTO"));
 return Object.freeze({itemId:r.itemId,itemVersion:r.itemVersion,label:r.label,mode:r.mode});
}
function validateItems(items:readonly Requirement[],assignmentVersion:number){
 requireValue(new Set(items.map(i=>i.itemId)).size===items.length&&(assignmentVersion!==0||items.length===0)&&items.filter(i=>i.mode==="CHECK_PHOTO").length<=10);
}
export function parseRequirements(value:unknown,scope:ClassOpeningScope):Requirements{
 const r=record(value,["centerId","runningClassId","localDate","occurrenceKey","runningClassVersion","assignmentVersion","requirements","fingerprint"]);
 requireValue(matches(r,scope)&&r.occurrenceKey===scope.runningClassId+":"+scope.localDate&&version(r.runningClassVersion,1)&&version(r.assignmentVersion,0));
 const requirements=array(r.requirements).map(i=>requirement(record(i,["itemId","itemVersion","label","mode"])));
 validateItems(requirements,r.assignmentVersion);
 const fingerprint=JSON.stringify([scope.centerId,scope.runningClassId,scope.localDate,r.runningClassVersion,r.assignmentVersion,requirements.map(i=>[i.itemId,i.itemVersion,i.label,i.mode])]);
 requireValue(r.fingerprint===fingerprint);
 return Object.freeze({...scope,occurrenceKey:r.occurrenceKey,runningClassVersion:r.runningClassVersion,assignmentVersion:r.assignmentVersion,requirements:Object.freeze(requirements),fingerprint});
}
type InitialProof=Readonly<ClassOpeningScope&{openingReceiptId:string;roundId:string;openedAt:string;version:number;photoIds:readonly string[];note:string}>;
export function parseOriginalChecklist(value:unknown,expected:InitialProof):OriginalChecklist{
 const c=record(value,["kind","original","version","history"]),r=record(c.original,["kind","openingReceiptId","roundId","centerId","runningClassId","localDate","runningClassVersion","assignmentVersion","openedAt","items"]),history=array(c.history);
 requireValue(c.kind==="CHECKLIST"&&r.kind==="CHECKLIST"&&matches(r,expected)&&id(expected.openingReceiptId)&&id(expected.roundId)&&time(expected.openedAt)&&r.openingReceiptId===expected.openingReceiptId&&r.roundId===expected.roundId&&r.openedAt===expected.openedAt&&version(c.version,1)&&c.version===expected.version&&history.length===c.version&&version(r.runningClassVersion,1)&&version(r.assignmentVersion,0));
 const items=array(r.items).map(v=>{
  const item=record(v,["itemId","itemVersion","label","mode","checked","privateAssetId"]),req=requirement(item);
  requireValue(item.checked===true&&(req.mode==="CHECK"?item.privateAssetId===null:id(item.privateAssetId)));
  return Object.freeze({...req,checked:true as const,privateAssetId:item.privateAssetId as string|null});
 });
 validateItems(items,r.assignmentVersion);
 const media=items.filter(i=>i.mode==="CHECK_PHOTO");
 requireValue(media.length===expected.photoIds.length&&media.every((i,n)=>i.privateAssetId===expected.photoIds[n])&&new Set(expected.photoIds).size===expected.photoIds.length);
 const first=record(history[0],["eventId","roundId","version","occurredAt","staffId","userId","kind","note","items"]);
 requireValue(first.kind==="SUBMISSION"&&first.eventId===expected.roundId&&first.roundId===expected.roundId&&first.version===1&&first.occurredAt===expected.openedAt&&id(first.staffId)&&first.userId===null&&first.note===expected.note);
 const mapping=array(first.items);
 requireValue(mapping.length===media.length);
 for(const [n,v] of mapping.entries()){
  const m=record(v,["itemId","itemVersion","privateAssetId"]),i=media[n];
  requireValue(i&&m.itemId===i.itemId&&m.itemVersion===i.itemVersion&&m.privateAssetId===i.privateAssetId);
 }
 return Object.freeze({centerId:expected.centerId,runningClassId:expected.runningClassId,localDate:expected.localDate,openingReceiptId:expected.openingReceiptId,roundId:expected.roundId,openedAt:expected.openedAt,runningClassVersion:r.runningClassVersion,assignmentVersion:r.assignmentVersion,version:c.version,items:Object.freeze(items)});
}
export function confirmAnswers(snapshot:Requirements,scope:ClassOpeningScope,answers:readonly ChecklistAnswer[],decodePhoto:(uri:string)=>{mimeType:string|undefined;base64:string}){
 const req=parseRequirements(snapshot,scope),rows=array(answers),byId=new Map<string,Record<string,unknown>>();
 requireValue(rows.length===req.requirements.length);
 for(const v of rows){
  requireValue(checklistObject(v)&&Object.keys(v).every(k=>["itemId","checked","photo"].includes(k))&&id(v.itemId)&&v.checked===true&&!byId.has(v.itemId));
  byId.set(v.itemId,v);
 }
 let bytes=0;
 const payload=req.requirements.map(item=>{
  const answer=byId.get(item.itemId);requireValue(answer);
  if(item.mode==="CHECK"){requireValue(answer.photo===undefined);return {itemId:item.itemId,checked:true};}
  requireValue(typeof answer.photo==="string");
  const photo=decodePhoto(answer.photo),padding=photo.base64.endsWith("==")?2:photo.base64.endsWith("=")?1:0;
  requireValue(photo.base64.length%4===0);
  const length=photo.base64.length/4*3-padding;
  requireValue(length>0&&length<=2*1024*1024);
  bytes+=length;
  return {itemId:item.itemId,checked:true,photo};
 });
 requireValue(bytes<=10*1024*1024);
 return {fingerprint:req.fingerprint,answers:payload};
}
export function sameOriginalRequirements(original:OriginalChecklist,expected:Requirements){
 return original.centerId===expected.centerId&&original.runningClassId===expected.runningClassId&&original.localDate===expected.localDate&&original.runningClassVersion===expected.runningClassVersion&&original.assignmentVersion===expected.assignmentVersion&&original.items.length===expected.requirements.length&&original.items.every((i,n)=>{const r=expected.requirements[n];return r&&i.itemId===r.itemId&&i.itemVersion===r.itemVersion&&i.label===r.label&&i.mode===r.mode;});
}
