import {openingReviewActorLabel,validRecordedReviewAccount} from "./opening-review-actor-label";
import {hasZeroPhotoChecklistProof} from "./checklist-zero-photo-proof";
import {checklistError,checklistObject,parseRequirements,parseOriginalChecklist,confirmAnswers,sameOriginalRequirements,correctionAnswers,verifyCorrectionReadback,type Requirements,type OriginalChecklist,type ChecklistAnswer,type CorrectionPhoto} from "./tos-checklist-opening-contract";
import type {OpeningRecord,OpeningRound} from "./tos-classroom-v4-view-model";
import {checklistProofPresentation} from "./tos-checklist-runtime-presentation";

/** PAP-1991 / PAP-759. Core receipt is the only OPEN truth. */
export type ClassOpeningScope={centerId:string;runningClassId:string;localDate:string};
export type ClassOpeningSnapshot={opening:OpeningRecord|null;canConfirm:boolean;checklistContract?:Readonly<{requirements:Requirements|null;checklist:OriginalChecklist|null}>};
export type ClassOpeningCheck={key:string;state:"loading"}|{key:string;state:"ready";snapshot:ClassOpeningSnapshot}|{key:string;state:"error";message:string};
export function classOpeningAdmissionKey(scope:ClassOpeningScope){return JSON.stringify([scope.centerId,scope.runningClassId,scope.localDate]);}
/** The active entry never borrows permission from a previous occurrence or a stale launcher snapshot. */
export function classOpeningAdmission(check:ClassOpeningCheck|null,key:string):{snapshot:ClassOpeningSnapshot|null;message:string;retry:boolean}{
 if(!key||!check||check.key!==key||check.state==="loading")return{snapshot:null,message:"Đang kiểm tra điều kiện mở lớp…",retry:false};
 if(check.state==="error")return{snapshot:null,message:check.message,retry:true};
 if(!check.snapshot.opening&&!check.snapshot.canConfirm)return{snapshot:check.snapshot,message:"Chưa đủ điều kiện mở lớp. Vui lòng liên hệ Quản lý.",retry:true};
 return{snapshot:check.snapshot,message:"",retry:false};
}
type History={eventId:string;roundId:string;version:number;kind:"SUBMISSION"|"REVIEW";actorLegalFullName:string|null;reviewAccountRecorded?:true;
  occurredAt:string;privateAssetId:string|null;privateAssetIds?:string[];note?:string;verdict:"APPROVED"|"REJECTED"|null;reason:string|null};
const ROOT="/api/workforce/class-opening";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const validTime=(value:unknown):value is string=>typeof value==="string"&&Number.isFinite(Date.parse(value));
const name=(value:unknown):value is string|null=>value===null||typeof value==="string"&&value.trim().length>0&&value.length<=160;
const error=()=>new Error("Biên nhận mở lớp không hợp lệ.");
export function parseClassOpening(value:unknown,scope:ClassOpeningScope):ClassOpeningSnapshot{
  const x=value as {centerId?:string;runningClassId?:string;localDate?:string;state?:string;canConfirm?:boolean;canAppend?:boolean;
    openedByLegalFullName?:string|null;receipt?:{kind?:string;source?:string;receiptId?:string;centerId?:string;runningClassId?:string;localDate?:string;occurrenceKey?:string;openedAt?:string};history?:History[];checklist?:unknown}|null;
  if(!x||x.centerId!==scope.centerId||x.runningClassId!==scope.runningClassId||x.localDate!==scope.localDate||
    typeof x.canConfirm!=="boolean"||typeof x.canAppend!=="boolean"||!Array.isArray(x.history))throw error();
  if(x.state==="NOT_OPENED"&&x.receipt===null&&x.history.length===0&&!x.canAppend)return {opening:null,canConfirm:x.canConfirm};
  const r=x.receipt;
  if(x.state!=="OPENED"||!r||r.kind!=="CLASS_FIRST_OPENED"||r.source!=="DELIVERY_COMMITTED_OPEN"||
    !uuid.test(r.receiptId??"")||r.centerId!==scope.centerId||r.runningClassId!==scope.runningClassId||r.localDate!==scope.localDate||
    r.occurrenceKey!==scope.runningClassId+":"+scope.localDate||!validTime(r.openedAt)||!name(x.openedByLegalFullName)||
    x.canConfirm||x.history.length<1)throw error();
  const first=x.history[0];
  const zeroPhoto=first?.kind==="SUBMISSION"&&first.privateAssetId===null&&Array.isArray(first.privateAssetIds)&&first.privateAssetIds.length===0&&first.occurredAt===r.openedAt&&hasZeroPhotoChecklistProof(x.checklist,{...scope,openingReceiptId:r.receiptId!,openedAt:r.openedAt!,roundId:first.roundId,version:x.history.length});
  if(zeroPhoto&&x.canAppend)throw error();
  const rounds:OpeningRound[]=[],ids=new Set<string>(),assets=new Set<string>();
  let previous:History|undefined;
  for(const e of x.history){
    if(!e||e.version!==(previous?.version??0)+1||!uuid.test(e.eventId)||!uuid.test(e.roundId)||ids.has(e.eventId)||
       !name(e.actorLegalFullName)||!validRecordedReviewAccount(e.reviewAccountRecorded,e.kind,e.actorLegalFullName)||!validTime(e.occurredAt)||previous&&e.occurredAt<previous.occurredAt)throw error();
    ids.add(e.eventId);
    if(e.kind==="SUBMISSION"){
      const zeroInitial=zeroPhoto&&e.version===1;
      if(e.eventId!==e.roundId||(zeroPhoto&&!zeroInitial)||(!zeroInitial&&(!e.privateAssetId||!uuid.test(e.privateAssetId)||assets.has(e.privateAssetId)))||e.verdict!==null||e.reason!==null)throw error();
      const photoIds=e.privateAssetIds??(e.privateAssetId?[e.privateAssetId]:[]),note=e.note??"";
      if(!Array.isArray(photoIds)||photoIds.length>10||(!zeroInitial&&(photoIds.length<1||photoIds[0]!==e.privateAssetId))||
         typeof note!=="string"||note.length>1000)throw error();
      for(const asset of photoIds){if(!uuid.test(asset)||assets.has(asset))throw error();assets.add(asset);}
      rounds.push({id:e.roundId,submittedBy:e.actorLegalFullName??"—",submittedAt:e.occurredAt,note,
        photos:photoIds.map(id=>({id,fileName:"Ảnh setup",preview:"",uploadedAt:e.occurredAt,uploadedBy:e.actorLegalFullName??"—"})),status:"PENDING"});
    }else if(e.kind==="REVIEW"){
      const last=rounds.at(-1);
      if(!last||last.id!==e.roundId||previous?.kind!=="SUBMISSION"||e.privateAssetId!==null||(e.privateAssetIds!==undefined&&(!Array.isArray(e.privateAssetIds)||e.privateAssetIds.length!==0))||(e.note!==undefined&&e.note!=="")||
        (e.verdict!=="APPROVED"&&e.verdict!=="REJECTED")||typeof e.reason!=="string")throw error();
      last.status=e.verdict;last.reviewedAt=e.occurredAt;last.reviewedBy=openingReviewActorLabel(e.actorLegalFullName,e.reviewAccountRecorded);last.reason=e.reason;
    }else throw error();
    previous=e;
  }
  if(!rounds.length)throw error();
  return {canConfirm:false,opening:{receiptId:r.receiptId!,canAppend:x.canAppend,openedAt:r.openedAt,
    openedBy:x.openedByLegalFullName??"—",image:"",fileName:"Ảnh setup",version:x.history.length,rounds}};
}
function photoData(data:string){
  const m=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  if(!m||!m[2]||m[2].length>Math.ceil(2*1024*1024/3)*4)throw new Error("Ảnh setup không hợp lệ hoặc vượt 2 MB.");
  return {mimeType:m[1],base64:m[2]};
}
async function request(path:string,scope:ClassOpeningScope,body?:object,signal?:AbortSignal,fetcher:typeof fetch=fetch){
  const res=await fetcher(ROOT+path+(body?"":"?"+new URLSearchParams(scope)),{
    method:body?"POST":"GET",cache:"no-store",credentials:"same-origin",...(signal?{signal}:{}),
    ...(body?{headers:{"content-type":"application/json"},body:JSON.stringify({...scope,...body})}:{})});
  if(!res.ok){
    if(res.status===403){
      const payload=await res.json().catch(()=>null) as {error?:{code?:unknown;details?:{openingDenialReason?:unknown}}}|null;
      const reason=path===""&&payload?.error?.code==="ACCESS_PERMISSION_DENIED"?payload.error.details?.openingDenialReason:null;
      if(reason==="CLASS_OPENING_NOT_ASSIGNED")throw new Error("Bạn chưa được phân công phụ trách lớp này.");
      if(reason==="CLASS_OPENING_SHIFT_COVERAGE")throw new Error("Ca làm của bạn không bao phủ toàn bộ giờ học của lớp này.");
      throw new Error("Bạn chưa có quyền mở lớp.");
    }
    throw new Error(res.status===409?"Thông tin đã thay đổi. Tải lại trước khi thử lại.":"Chưa thể xác minh mở lớp.");
  }
  return (await res.json() as {data?:unknown}).data;
}
export async function readClassOpening(scope:ClassOpeningScope,signal?:AbortSignal){
  return readClassOpeningForPresentation(scope,signal);
}
export type ChecklistClassOpeningSnapshot=ClassOpeningSnapshot&{requirements:Requirements|null;checklist:OriginalChecklist|null};
export function parseChecklistClassOpening(value:unknown,scope:ClassOpeningScope):ChecklistClassOpeningSnapshot{
 const base=parseClassOpening(value,scope);
 if(!checklistObject(value))throw checklistError();
 if(!base.opening){
  if(value.checklist!==null)throw checklistError();
  return {...base,requirements:parseRequirements(value.requirements,scope),checklist:null};
 }
 if(value.requirements!==null)throw checklistError();
 // Existing committed legacy receipts remain readable, but cannot prove a new checklist confirm.
 if(value.checklist===null)return {...base,requirements:null,checklist:null};
 const first=base.opening.rounds?.[0];
 if(!first||!base.opening.receiptId)throw checklistError();
 const checklist=parseOriginalChecklist(value.checklist,{...scope,openingReceiptId:base.opening.receiptId,roundId:first.id,openedAt:base.opening.openedAt,version:base.opening.version,photoIds:first.photos.map(p=>p.id),note:first.note??"",generalHistory:value.history});
 if(first.submittedAt!==checklist.openedAt||base.opening.canAppend&&!checklist.items.some(i=>i.mode==="CHECK_PHOTO"))throw checklistError();
 return {...base,requirements:null,checklist};
}
/** Existing Core before Checklist returns neither field. A partial or invalid
 * new envelope must never be reinterpreted as an old photo-only admission. */
export function presentChecklistClassOpening(scope:ClassOpeningScope,snapshot:ChecklistClassOpeningSnapshot):ClassOpeningSnapshot{
 return {canConfirm:snapshot.canConfirm,opening:checklistProofPresentation(scope,snapshot),checklistContract:Object.freeze({requirements:snapshot.requirements,checklist:snapshot.checklist})};
}
export function parseClassOpeningForPresentation(value:unknown,scope:ClassOpeningScope):ClassOpeningSnapshot{
 if(!checklistObject(value))throw checklistError();
 const requirements=Object.prototype.hasOwnProperty.call(value,"requirements"),checklist=Object.prototype.hasOwnProperty.call(value,"checklist");
 if(!requirements&&!checklist)return parseClassOpening(value,scope);
 if(!requirements||!checklist)throw checklistError();
 return presentChecklistClassOpening(scope,parseChecklistClassOpening(value,scope));
}
export async function readClassOpeningForPresentation(scope:ClassOpeningScope,signal?:AbortSignal,fetcher:typeof fetch=fetch){
 return parseClassOpeningForPresentation(await request("",scope,undefined,signal,fetcher),scope);
}
export async function readChecklistClassOpening(scope:ClassOpeningScope,signal?:AbortSignal){
 return parseChecklistClassOpening(await request("",scope,undefined,signal),scope);
}
export async function confirmChecklistClassOpening(scope:ClassOpeningScope,prior:ChecklistClassOpeningSnapshot,answers:readonly ChecklistAnswer[]){
 if(!prior.canConfirm||prior.opening||prior.checklist||!prior.requirements)throw checklistError();
 const requirements=parseRequirements(prior.requirements,scope);
 const payload=confirmAnswers(requirements,scope,answers,uri=>{const p=photoData(uri);if(!p.base64)throw checklistError();return {mimeType:p.mimeType,base64:p.base64};});
 const result=parseChecklistClassOpening(await request("",scope,payload),scope);
 if(!result.opening||!result.checklist||!sameOriginalRequirements(result.checklist,requirements))throw checklistError();
 return result;
}
/** Caller retains the request key across retries; never synthesize an opening or
 * accept a different correction merely because the receipt version advanced. */
export async function appendChecklistClassOpening(scope:ClassOpeningScope,prior:ChecklistClassOpeningSnapshot,photos:readonly CorrectionPhoto[],requestKey:string,note=""){
 const opening=prior.opening,checklist=prior.checklist;
 if(!opening?.canAppend||!checklist||prior.canConfirm||prior.requirements!==null||opening.receiptId!==checklist.openingReceiptId||opening.version!==checklist.version||!uuid.test(requestKey)||typeof note!=="string"||note.trim().length>1000)throw checklistError();
 const itemPhotos=correctionAnswers(checklist,scope,photos,uri=>{const p=photoData(uri);if(!p.base64)throw checklistError();return {mimeType:p.mimeType,base64:p.base64};});
 const result=parseChecklistClassOpening(await request("/append",scope,{openingReceiptId:checklist.openingReceiptId,expectedVersion:checklist.version,requestKey,itemPhotos,note:note.trim()}),scope);
 if(!result.opening||!result.checklist)throw checklistError();
 verifyCorrectionReadback(checklist,result.checklist,itemPhotos,note.trim());
 return result;
}
export async function confirmClassOpening(scope:ClassOpeningScope,data:string){
  const result=parseClassOpeningForPresentation(await request("",scope,{photo:photoData(data)}),scope);
  if(!result.opening)throw error();return result;
}
export async function appendClassOpening(scope:ClassOpeningScope,opening:OpeningRecord,data:string|readonly string[],requestKey:string,note=""){
  if(!opening.canAppend||!opening.receiptId||!uuid.test(requestKey))throw error();
  const images=typeof data==="string"?[data]:data;
  if(images.length<1||images.length>10||note.trim().length>1000)throw error();
  const photos=images.map(photoData);
  if(photos.reduce((n,p)=>n+Math.floor(p.base64!.length*3/4),0)>10*1024*1024)throw new Error("Tổng dung lượng ảnh vượt 10 MB.");
  const result=parseClassOpeningForPresentation(await request("/append",scope,{openingReceiptId:opening.receiptId,expectedVersion:opening.version,
    requestKey,...(typeof data==="string"&&!note?{photo:photos[0]}:{photos,note:note.trim()})}),scope);
  if(!result.opening||result.checklistContract?.checklist||result.opening.receiptId!==opening.receiptId||result.opening.version<=opening.version)throw error();
  return result;
}
export async function classOpeningPhoto(scope:ClassOpeningScope,receiptId:string,assetId:string,signal?:AbortSignal,fetcher:typeof fetch=fetch){
  if(!uuid.test(receiptId)||!uuid.test(assetId))throw error();
  const query=new URLSearchParams({...scope,openingReceiptId:receiptId,assetId});
  const res=await fetcher(ROOT+"/photo?"+query,{cache:"no-store",credentials:"same-origin",...(signal?{signal}:{})});
  if(!res.ok)throw new Error("Không thể xác minh ảnh private.");
  const {data}=await res.json() as {data?:{mimeType?:string;base64?:string}};
  if(!data||!["image/jpeg","image/png","image/webp"].includes(data.mimeType??"")||typeof data.base64!=="string")throw error();
  const uri="data:"+data.mimeType+";base64,"+data.base64;
  photoData(uri);return uri;
}
export function newOpeningRequestKey():string{
  const b=crypto.getRandomValues(new Uint8Array(16));let ms=Date.now();
  for(let i=5;i>=0;i--){b[i]=ms%256;ms=Math.floor(ms/256);}
  b[6]=(b[6]!&15)|112;b[8]=(b[8]!&63)|128;
  const hex=Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
  return hex.slice(0,8)+"-"+hex.slice(8,12)+"-"+hex.slice(12,16)+"-"+hex.slice(16,20)+"-"+hex.slice(20);
}
