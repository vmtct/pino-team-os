// PAP-2032: native reversal shares the legacy per-actor transaction slot.
// No automatic dispatch. Only a verified refund receipt permits completion.
import {wishJournalTransaction} from "./pls-wish-attempt-journal";
import {readNativeWishAttempt,verifyNativeWishCompletion,type NativeWishAttempt} from "./person-pls-wish-bo-action-contract";
import type {PersonWishBoDetail} from "./person-pls-wish-bo-contract";
type Scope=Parameters<typeof readNativeWishAttempt>[0];
const fail=():never=>{throw Error("PERSON_WISH_JOURNAL_UNRECONCILED");};
const same=(a:NativeWishAttempt,b:NativeWishAttempt)=>JSON.stringify(a)===JSON.stringify(b);
export function nativeReversalJournalKey(actorId:string){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(actorId))return fail();
 return "reverse:"+actorId;
}
export function readNativeReversalSlot(scope:Scope,event:PersonWishBoDetail,stored:unknown){
 if(stored===undefined)return readNativeWishAttempt(scope,event,undefined,undefined);
 if(!stored||typeof stored!=="object"||!("domain" in stored)||stored.domain!=="PERSON_WISH_REVERSE_V1")return fail();
 return readNativeWishAttempt(scope,event,undefined,stored);
}
export function reserveNativeReversalSlot(scope:Scope,event:PersonWishBoDetail,stored:unknown,pending:NativeWishAttempt){
 if(event.status!=="COMMITTED")return fail();
 const checked=readNativeReversalSlot(scope,event,pending),old=readNativeReversalSlot(scope,event,stored);
 if(!checked||old&&!same(old,checked))return fail();
 return {write:old===null,attempt:checked};
}
export function completeNativeReversalSlot(scope:Scope,event:PersonWishBoDetail,stored:unknown,pending:NativeWishAttempt,raw:unknown){
 const checked=readNativeReversalSlot(scope,event,pending),old=readNativeReversalSlot(scope,event,stored);
 if(!checked||!old||!same(old,checked))return fail();
 // If recovery starts after commit, reconstruct only the original immutable
 // draw projection for verification, not a new receipt or persisted state.
 const original:PersonWishBoDetail=event.status==="COMMITTED"?event:{...event,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,reversedByName:null};
 const result=verifyNativeWishCompletion(scope,original,checked,undefined,raw);
 if(event.status==="INVALIDATED"&&(!result.receipt.replayed||event.refundEventId!==result.readback.refundEventId||event.reversedAt!==result.readback.reversedAt||event.reversedBy!==result.readback.reversedBy||event.reversalReason!==result.readback.reversalReason||event.reversalDelta!==result.readback.reversalDelta))return fail();
 return result;
}
export function indexedNativeWishReversalJournal(scope:Scope,verify:()=>Promise<void>,factory:IDBFactory=indexedDB){
 const key=nativeReversalJournalKey(scope.actorId),transaction=wishJournalTransaction(factory);
 return {
  async read(event:PersonWishBoDetail){
   await verify();
   return transaction<NativeWishAttempt|null>("readonly",(s,finish,failTx)=>{const r=s.get(key);r.onsuccess=()=>{try{finish(readNativeReversalSlot(scope,event,r.result));}catch(e){failTx(e);}};});
  },
  async reserve(event:PersonWishBoDetail,pending:NativeWishAttempt){
   await verify();
   return transaction<boolean>("readwrite",(s,finish,failTx)=>{const r=s.get(key);r.onsuccess=()=>{try{const decision=reserveNativeReversalSlot(scope,event,r.result,pending);if(decision.write)s.add(decision.attempt,key);finish(decision.write);}catch(e){failTx(e);}};});
  },
  async complete(event:PersonWishBoDetail,pending:NativeWishAttempt,raw:unknown){
   await verify();
   return transaction<ReturnType<typeof completeNativeReversalSlot>>("readwrite",(s,finish,failTx)=>{const r=s.get(key);r.onsuccess=()=>{try{const result=completeNativeReversalSlot(scope,event,r.result,pending,raw);s.delete(key);finish(result);}catch(e){failTx(e);}};});
  }
 };
}
