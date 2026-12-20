// PAP-2032: offline recovery and historical preview contracts. No IO, grants or journal mutation.
import {confirmPersonWishBoReversal,personWishImmutableIdentity,type PersonWishBoDetail} from "./person-pls-wish-bo-contract";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const domain="PERSON_WISH_REVERSE_V1",prefix="person-wish-reverse-v1:";
const fail=():never=>{throw Error("PERSON_WISH_ACTION_SCOPE_UNVERIFIED");};
const canonical=(v:string)=>uuid.test(v)?v:fail();
type Scope=Readonly<{actorId:string;centerId:string;mode:"PERSON";epoch:3}>;
export type NativeWishAttempt=Readonly<{domain:typeof domain;key:string;actorId:string;centerId:string;personId:string;eventId:string;sourceType:PersonWishBoDetail["sourceType"];sourceId:string;originalIdentity:string;reason:string}>;
function scopeCheck(scope:Scope,e:PersonWishBoDetail){
 if(scope.mode!=="PERSON"||scope.epoch!==3||scope.centerId!==e.centerId)return fail();
 canonical(scope.actorId);canonical(scope.centerId);
}
function attempt(scope:Scope,e:PersonWishBoDetail,reason:string,key:string):NativeWishAttempt{
 scopeCheck(scope,e);
 if(typeof reason!=="string"||!reason.trim()||reason.trim().length>1000||!key.startsWith(prefix)||!uuid.test(key.slice(prefix.length)))return fail();
 return Object.freeze({domain,key,actorId:scope.actorId,centerId:e.centerId,personId:e.personId,eventId:e.eventId,sourceType:e.sourceType,sourceId:e.sourceId,originalIdentity:personWishImmutableIdentity(e),reason:reason.trim()});
}
export function prepareNativeWishAttempt(scope:Scope,e:PersonWishBoDetail,reason:string,nonce:string,legacySlot:unknown){
 // A stored legacy value, even malformed/null, must be reconciled separately.
 if(legacySlot!==undefined||e.status!=="COMMITTED")return fail();
 return attempt(scope,e,reason,prefix+canonical(nonce));
}
export function readNativeWishAttempt(scope:Scope,e:PersonWishBoDetail,legacySlot:unknown,nativeSlot:unknown):NativeWishAttempt|null{
 scopeCheck(scope,e);
 if(legacySlot!==undefined)return fail();
 if(nativeSlot===undefined)return null;
 if(!nativeSlot||typeof nativeSlot!=="object"||Array.isArray(nativeSlot))return fail();
 const raw=nativeSlot as Record<string,unknown>;
 if(typeof raw.key!=="string"||typeof raw.reason!=="string")return fail();
 const expected=attempt(scope,e,raw.reason,raw.key);
 const fields=Object.keys(expected) as (keyof NativeWishAttempt)[];
 if(Object.keys(raw).length!==fields.length||fields.some(k=>raw[k]!==expected[k]))return fail();
 if(e.status==="INVALIDATED"&&(e.reversedBy!==expected.actorId||e.reversalReason!==expected.reason))return fail();
 return expected;
}
export function verifyNativeWishCompletion(scope:Scope,original:PersonWishBoDetail,pending:NativeWishAttempt,legacySlot:unknown,raw:unknown){
 const checked=readNativeWishAttempt(scope,original,legacySlot,pending);
 if(!checked)return fail();
 return confirmPersonWishBoReversal(raw,original,{actorId:checked.actorId,reason:checked.reason});
}
export function nativeWishRewardPin(scope:Scope,e:PersonWishBoDetail,ordinal:number,target:{itemId:string;revision:number}){
 scopeCheck(scope,e);
 const o=e.outcomes.find(x=>x.ordinal===ordinal);
 if(!Number.isSafeInteger(ordinal)||ordinal<1||ordinal>10||!o||o.itemId!==target.itemId||o.itemRevision!==target.revision)return fail();
 return Object.freeze({eventId:e.eventId,personId:e.personId,sourceType:e.sourceType,sourceId:e.sourceId,centerId:e.centerId,actorId:scope.actorId,ordinal,itemId:o.itemId,revision:o.itemRevision,rarity:o.rarity});
}
export function verifyNativeWishRewardPin(pin:ReturnType<typeof nativeWishRewardPin>,fresh:PersonWishBoDetail,raw:unknown){
 const actual=nativeWishRewardPin({actorId:pin.actorId,centerId:pin.centerId,mode:"PERSON",epoch:3},fresh,pin.ordinal,{itemId:pin.itemId,revision:pin.revision});
 if(Object.keys(actual).some(k=>actual[k as keyof typeof actual]!==pin[k as keyof typeof actual]))return fail();
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail();
 const r=raw as Record<string,unknown>;
 if(r.itemId!==pin.itemId||r.revision!==pin.revision||r.rarity!==pin.rarity)return fail();
 // Full bytes/MIME validation is still required by the existing published preview reader.
 return raw;
}
