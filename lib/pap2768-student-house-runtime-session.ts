/** PAP-2768: in-memory review lifecycle. The host supplies authorized Visit/Item reads
 * and authenticates each surface. This is not a cross-device transport or an ownership writer. */
import {giftIntent,giftTvReceipt,type GiftIntent,type GiftTurn} from "./pap2768-student-house-gift";
import {runtimeGiftReviewTurn,simulateRuntimeGiftReviewCommand,type GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import type {ReceptionDayVisit} from "./tos-reception-day-api";

type Pending=Readonly<{sequence:number;intent:GiftIntent}>;
export type RuntimeGiftSession=Readonly<{
 admission:GiftRuntimeReviewAdmission;
 turn:GiftTurn|null;
 visitVersion:number;
 readable:boolean;
 closed:boolean;
 sequence:number;
 pending:Pending|null;
}>;
export function createRuntimeGiftSession(admission:GiftRuntimeReviewAdmission):RuntimeGiftSession{
 return {admission:{...admission,authorizedCenterIds:[...admission.authorizedCenterIds]},turn:null,visitVersion:0,readable:false,closed:false,sequence:0,pending:null};
}
const scope=(s:RuntimeGiftSession)=>({centerId:s.admission.centerId,authorizedCenterIds:s.admission.authorizedCenterIds,canChoose:s.admission.canChoose});
function exactVisit(s:RuntimeGiftSession,v:ReceptionDayVisit){
 const a=s.admission;
 return a.environment==="staging"&&a.canChoose===true&&a.authorizedCenterIds.includes(a.centerId)&&
 v.id===a.visitId&&v.studentProfileId===a.fixtureStudentProfileId&&
 Number.isSafeInteger(v.version)&&v.version>0&&v.version>=s.visitVersion&&Number.isFinite(Date.parse(v.checkedInAt));
}
const sameOffer=(a:GiftTurn,b:GiftTurn)=>a.visitId===b.visitId&&a.centerId===b.centerId&&a.learnerName===b.learnerName&&
 a.items.length===b.items.length&&a.items.every((i,n)=>i.itemId===b.items[n].itemId&&i.displayName===b.items[n].displayName&&
 i.image.mimeType===b.items[n].image.mimeType&&i.image.bytesBase64===b.items[n].image.bytesBase64);
/** A lost/denied read hides the UI and cancels any outstanding simulated request.
 * It is not evidence of checkout and cannot reopen a resolved Visit. */
export function unavailableRuntimeGiftRead(s:RuntimeGiftSession):RuntimeGiftSession{
 return s.closed?s:{...s,readable:false,pending:null};
}
/** Checkout is authoritative independently of the Gift/Dressing read. */
export function observeRuntimeGiftVisit(s:RuntimeGiftSession,v:ReceptionDayVisit,projection:unknown):RuntimeGiftSession{
 if(s.closed)return s;
 if(!exactVisit(s,v))return unavailableRuntimeGiftRead(s);
 if(v.checkedOutAt!==null){
  const end=Date.parse(v.checkedOutAt);
  if(!Number.isFinite(end)||end<Date.parse(v.checkedInAt))return unavailableRuntimeGiftRead(s);
  return {...s,visitVersion:v.version,closed:true,readable:false,pending:null,turn:null};
 }
 const fresh=runtimeGiftReviewTurn(s.admission,v,projection,s.turn?.offerRevision??1);
 if(!fresh)return unavailableRuntimeGiftRead(s);
 // Once a simulated resolution exists, an ordinary refresh never reopens the command.
 if(s.turn&&s.turn.status!=="OPEN"){
  return {...s,visitVersion:v.version,readable:sameOffer(s.turn,fresh),pending:null};
 }
 const unchanged=s.turn!==null&&sameOffer(s.turn,fresh)&&s.visitVersion===v.version;
 const turn=unchanged?s.turn!:s.turn?{...fresh,offerRevision:s.turn.offerRevision+1}:fresh;
 return {...s,turn,visitVersion:v.version,readable:true,pending:unchanged?s.pending:null};
}
export function beginRuntimeGiftCommand(s:RuntimeGiftSession,intent:GiftIntent):RuntimeGiftSession{
 if(s.closed||!s.readable||!s.turn||s.pending)return s;
 const exact=giftIntent(s.turn,scope(s),intent.action,intent.itemId);
 if(!exact||exact.centerId!==intent.centerId||exact.visitId!==intent.visitId||exact.offerRevision!==intent.offerRevision)return s;
 const sequence=s.sequence+1;
 return {...s,sequence,pending:{sequence,intent:exact}};
}
/** Only a current, pending request against a fresh authorized read may produce
 * a simulated presentation receipt. Failed/late requests do not resolve a Visit. */
export function completeRuntimeGiftCommand(s:RuntimeGiftSession,sequence:number,v:ReceptionDayVisit,projection:unknown,outcome:"CONFIRM"|"FAIL"):RuntimeGiftSession{
 if(s.closed||!s.pending||s.pending.sequence!==sequence||!s.turn)return s;
 const refreshed=observeRuntimeGiftVisit(s,v,projection);
 if(refreshed.closed||!refreshed.readable||!refreshed.pending||refreshed.pending.sequence!==sequence)return refreshed;
 if(outcome==="FAIL")return {...refreshed,pending:null};
 const result=simulateRuntimeGiftReviewCommand(s.admission,v,projection,s.turn,s.pending.intent);
 return result?{...refreshed,turn:result.turn,pending:null}:{...refreshed,pending:null,readable:false};
}
export function stationRuntimeGiftTurn(s:RuntimeGiftSession){
 return !s.closed&&s.readable?s.turn:null;
}
export function tvRuntimeGiftReceipt(s:RuntimeGiftSession,viewer:Readonly<{canView:boolean;centerId:string;visitId:string;offerRevision:number}>){
 return !s.closed&&s.readable&&s.turn?giftTvReceipt(s.turn,viewer):null;
}
