// PAP-2032: unmounted native mutation facade. Core is the actual authority.
// Do not extend host policy or existing handler before delivery admission.
import type {BoAccessRequest,BoAccessResponse} from "./bo-core";
import {expectedWishActorAllowed} from "./person-pls-wish-bo-facade";
import {parseWishEconomyMode} from "./person-pls-wish-bo-economy-consumer";
import {parsePersonWishBoDetail,confirmPersonWishBoReversal} from "./person-pls-wish-bo-contract";
import {readNativeWishAttempt} from "./person-pls-wish-bo-action-contract";
import type {NativeWishAttempt} from "./person-pls-wish-bo-action-contract";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const key=/^person-wish-reverse-v1:[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const base="pinoria/person-pls-wish/events";
const fail=():never=>{throw Error("PERSON_WISH_REVERSAL_FACADE_UNAVAILABLE");};
type Call=(r:BoAccessRequest)=>Promise<BoAccessResponse>;
function data(r:BoAccessResponse){if(r.status!==200||!r.body||typeof r.body!=="object"||!("data" in r.body))return fail();return r.body.data;}
export async function executeNativeWishReversalFacadeCandidate(attempt:NativeWishAttempt,call:Call,signal:AbortSignal){
 if(!attempt||attempt.domain!=="PERSON_WISH_REVERSE_V1"||![attempt.actorId,attempt.centerId,attempt.personId,attempt.eventId,attempt.sourceId].every(x=>typeof x==="string"&&uuid.test(x))||!key.test(attempt.key)||typeof attempt.reason!=="string"||!attempt.reason.trim()||attempt.reason.trim()!==attempt.reason||attempt.reason.length>1000)return fail();
 const scope={actorId:attempt.actorId,centerId:attempt.centerId,mode:"PERSON",epoch:3} as const;
 const resource={centerId:scope.centerId};
 const request=(path:string):BoAccessRequest=>({method:"GET",path,resource});
 const guard=async()=>{
  signal.throwIfAborted();
  const mode=parseWishEconomyMode(await call(request("pinoria/pls-wish/economy-mode")),scope.centerId);
  if(mode.mode!=="PERSON"||mode.epoch!==3)return fail();
  const ctx=await call(request("context"));
  if(ctx.status!==200||!expectedWishActorAllowed(ctx.body,scope.actorId,true))return fail();
  signal.throwIfAborted();
 };
 await guard();
 const eventPath=base+"/"+attempt.eventId;
 const original=parsePersonWishBoDetail(data(await call(request(eventPath))),{centerId:scope.centerId,personId:attempt.personId},attempt.eventId);
 if(!readNativeWishAttempt(scope,original,undefined,attempt))return fail();
 await guard();
 const result=await call({method:"POST",path:eventPath+"/invalidate",resource,body:{reason:attempt.reason},idempotencyKey:attempt.key});
 const raw=data(result);
 const committed=original.status==="COMMITTED"?original:{...original,status:"COMMITTED" as const,refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,reversedByName:null};
 const verified=confirmPersonWishBoReversal(raw,committed,{actorId:scope.actorId,reason:attempt.reason});
 if(original.status==="INVALIDATED"&&(!verified.receipt.replayed||original.refundEventId!==verified.readback.refundEventId||original.reversedAt!==verified.readback.reversedAt))return fail();
 await guard();
 return raw;
}
