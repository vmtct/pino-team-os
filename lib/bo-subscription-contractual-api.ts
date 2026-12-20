/** PAP-1351/PAP-1352 scoped native clients; no unscoped fallback. */
import {BoApiError} from "./bo-api-error";
import {recoverInvalidStaffPasswordSession} from "./staff-session-recovery";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const validDay=(value:unknown):value is string=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const validCount=(value:unknown)=>Number.isSafeInteger(value)&&Number(value)>=0;
type DiarySource={id:string;day:string;status:"REGISTERED"|"CLOSED"};
function parseSources(value:unknown):DiarySource[]|undefined{
 if(value===undefined)return undefined;
 if(!Array.isArray(value)||value.length>30)throw new Error("Invalid Diary sources");
 const ids=new Set<string>();
 return value.map((item:unknown)=>{
  if(!item||typeof item!=="object")throw new Error("Invalid Diary source");
  const {id,day,status}=item as Record<string,unknown>;
  if(typeof id!=="string"||!uuid.test(id)||ids.has(id)||!validDay(day)||(status!=="REGISTERED"&&status!=="CLOSED"))
   throw new Error("Invalid Diary source");
  ids.add(id);
  return {id,day,status};
 });
}
export type DiaryConsumption=
 |{status:"AVAILABLE";subscriptionId:string;consumedSessions:number;purchasedSessions:number|null;remainingSessions:number|null;overage:boolean|null;sources?:DiarySource[];provenance:"DIRECT_DIARY_LINK"}
 |{status:"AVAILABLE";subscriptionId:string;consumedSessions:number;unallocated:number;ambiguous:number;provenance:"PATH_DIARY_HISTORICAL_ENROLLMENT"}
 |{status:"UNAVAILABLE";subscriptionId:string;reason:"SERVICE_START_UNKNOWN"};
export interface ContractEndEdit {contractualEndsOn:string;expectedVersion:number;reason:string;}
export interface ContractEndReceipt {subscriptionId:string;centerId:string;previousContractualEndsOn:string;contractualEndsOn:string;version:number;editedAt:string;}
function url(subscriptionId:string,centerId:string,action:"diary-consumption"|"contractual-end"){
 if(!uuid.test(subscriptionId)||!uuid.test(centerId))throw new RangeError("Invalid Subscription or Center");
 return "/api/bo/subscriptions/"+subscriptionId+"/"+action+"?"+new URLSearchParams({centerId});
}
async function data(response:Response){
 let payload:{data?:unknown;error?:{message?:string;requestId?:string}};
 try{payload=await response.json() as typeof payload;}catch{
  throw new BoApiError(response.status,"Invalid Subscription contract response",response.headers.get("x-request-id"),false);
 }
 if(response.status===401&&typeof window!=="undefined")void recoverInvalidStaffPasswordSession();
 if(!response.ok||!payload||typeof payload!=="object"||!payload.data||typeof payload.data!=="object"||Array.isArray(payload.data))
  throw new BoApiError(response.status,payload?.error?.message||"Subscription contract request failed",response.headers.get("x-request-id")??payload?.error?.requestId??null,Boolean(payload?.error?.message));
 return payload.data as Record<string,unknown>;
}
export async function readSubscriptionDiaryConsumption(subscriptionId:string,centerId:string,signal:AbortSignal,transport:typeof fetch=fetch):Promise<DiaryConsumption>{
 if(signal.aborted)throw new Error("Center changed");
 const row=await data(await transport(url(subscriptionId,centerId,"diary-consumption"),{method:"GET",cache:"no-store",signal}));
 if(signal.aborted)throw new Error("Center changed");
 if(row.subscriptionId!==subscriptionId)throw new Error("Unexpected Subscription receipt");
 if(row.status==="UNAVAILABLE"&&row.reason==="SERVICE_START_UNKNOWN")return{status:"UNAVAILABLE",subscriptionId,reason:row.reason};
 if(row.status==="AVAILABLE"&&row.provenance==="DIRECT_DIARY_LINK"){
  const sources=parseSources(row.sources);
  const {purchasedSessions,consumedSessions,remainingSessions,overage}=row;
  if(typeof consumedSessions!=="number"||!validCount(consumedSessions))throw new Error("Invalid Diary consumption");
  if(purchasedSessions===null&&remainingSessions===null&&overage===null)
   return {status:"AVAILABLE",subscriptionId,consumedSessions,purchasedSessions,remainingSessions,overage,...(sources?{sources}:{}),provenance:row.provenance};
  if(typeof purchasedSessions!=="number"||!validCount(purchasedSessions)||purchasedSessions<1||
     typeof remainingSessions!=="number"||remainingSessions!==purchasedSessions-consumedSessions||
     typeof overage!=="boolean"||overage!==(remainingSessions<0))throw new Error("Invalid Diary balance");
  return {status:"AVAILABLE",subscriptionId,consumedSessions,purchasedSessions,remainingSessions,overage,...(sources?{sources}:{}),provenance:row.provenance};
 }
 if(row.status!=="AVAILABLE"||row.provenance!=="PATH_DIARY_HISTORICAL_ENROLLMENT"||!validCount(row.consumedSessions)||!validCount(row.unallocated)||!validCount(row.ambiguous))throw new Error("Invalid Diary consumption projection");
 return{status:"AVAILABLE",subscriptionId,consumedSessions:Number(row.consumedSessions),unallocated:Number(row.unallocated),ambiguous:Number(row.ambiguous),provenance:row.provenance};
}
export interface ContractEndHistoryItem {previousContractualEndsOn:string;contractualEndsOn:string;version:number;editedAt:string;actorLabel:"STAFF"|"FOUNDER"|"SYSTEM";reason:string|null;}
export interface ContractEndState {subscriptionId:string;centerId:string;contractualEndsOn:string|null;version:number;minimumEndDate:string;canEdit:boolean;history:ContractEndHistoryItem[];historyTruncated:boolean;}
export async function readSubscriptionContractEnd(subscriptionId:string,centerId:string,signal:AbortSignal,transport:typeof fetch=fetch):Promise<ContractEndState>{
 if(signal.aborted)throw new Error("Center changed");
 const row=await data(await transport(url(subscriptionId,centerId,"contractual-end"),{method:"GET",cache:"no-store",signal}));
 if(signal.aborted)throw new Error("Center changed");
 if(row.subscriptionId!==subscriptionId||row.centerId!==centerId||!(row.contractualEndsOn===null||validDay(row.contractualEndsOn))||
  !Number.isSafeInteger(row.version)||Number(row.version)<1||!validDay(row.minimumEndDate)||typeof row.canEdit!=="boolean"||typeof row.historyTruncated!=="boolean"||
  !Array.isArray(row.history)||row.history.length>50||row.canEdit&&(!validDay(row.contractualEndsOn)||row.contractualEndsOn<row.minimumEndDate))
  throw new Error("Invalid contract edit authority");
 const history:ContractEndHistoryItem[]=row.history.map((item:unknown)=>{
  if(!item||typeof item!=="object"||Array.isArray(item))throw new Error("Invalid contract edit history");
  const h=item as Record<string,unknown>;
  if(!validDay(h.previousContractualEndsOn)||!validDay(h.contractualEndsOn)||!Number.isSafeInteger(h.version)||Number(h.version)<2||Number(h.version)>Number(row.version)||
   typeof h.editedAt!=="string"||!Number.isFinite(Date.parse(h.editedAt))||
   !(h.actorLabel==="STAFF"||h.actorLabel==="FOUNDER"||h.actorLabel==="SYSTEM")||
   !(h.reason===null||typeof h.reason==="string"&&h.reason.length<=500&&Boolean(h.reason.trim())))throw new Error("Invalid contract edit history");
  return {previousContractualEndsOn:h.previousContractualEndsOn,contractualEndsOn:h.contractualEndsOn,version:Number(h.version),editedAt:h.editedAt,actorLabel:h.actorLabel,reason:h.reason};
 });
 if(new Set(history.map(h=>h.version)).size!==history.length)throw new Error("Duplicate contract edit history version");
 return {subscriptionId,centerId,contractualEndsOn:row.contractualEndsOn,version:Number(row.version),minimumEndDate:row.minimumEndDate,canEdit:row.canEdit,history,historyTruncated:row.historyTruncated};
}
// The return value is the original command receipt (possibly replayed), not a
// current-state projection. Caller reloads authorized Detail after success.
export async function editSubscriptionContractEnd(subscriptionId:string,centerId:string,body:ContractEndEdit,idempotencyKey:string,transport:typeof fetch=fetch):Promise<ContractEndReceipt>{
 if(!validDay(body.contractualEndsOn)||!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<1||body.expectedVersion>=Number.MAX_SAFE_INTEGER||!body.reason.trim()||body.reason.length>500||idempotencyKey.length<8||idempotencyKey.length>128)throw new RangeError("Invalid contractual edit");
 const row=await data(await transport(url(subscriptionId,centerId,"contractual-end"),{method:"PATCH",headers:{"content-type":"application/json","idempotency-key":idempotencyKey},body:JSON.stringify({contractualEndsOn:body.contractualEndsOn,expectedVersion:body.expectedVersion,reason:body.reason})}));
 if(row.subscriptionId!==subscriptionId||row.centerId!==centerId||row.contractualEndsOn!==body.contractualEndsOn||row.version!==body.expectedVersion+1||!validDay(row.previousContractualEndsOn)||typeof row.editedAt!=="string"||!Number.isFinite(Date.parse(row.editedAt)))throw new Error("Invalid contract edit receipt");
 return{subscriptionId,centerId,previousContractualEndsOn:row.previousContractualEndsOn,contractualEndsOn:body.contractualEndsOn,version:body.expectedVersion+1,editedAt:row.editedAt};
}

// A success response alone is not proof of current state; verify the durable audit
// projection for the same Center/record and exact committed version.
export function assertContractEndReadback(state:ContractEndState,receipt:ContractEndReceipt):void{
 if(state.subscriptionId!==receipt.subscriptionId||state.centerId!==receipt.centerId||state.version<receipt.version||
  (state.version===receipt.version&&state.contractualEndsOn!==receipt.contractualEndsOn)||
  !state.history.some(event=>event.version===receipt.version&&event.previousContractualEndsOn===receipt.previousContractualEndsOn&&event.contractualEndsOn===receipt.contractualEndsOn&&event.editedAt===receipt.editedAt))
  throw new Error("Contract edit not verified by Core readback");
}
