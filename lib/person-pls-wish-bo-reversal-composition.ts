// PAP-2032: explicit native Invalidate composition; no provider or route admission.
// A fresh command and recovery are separate user actions. The durable journal is the arbiter.
import {prepareNativeWishAttempt,type NativeWishAttempt} from "./person-pls-wish-bo-action-contract";
import {completeNativeReversalSlot,readNativeReversalSlot,type indexedNativeWishReversalJournal} from "./person-pls-wish-bo-journal";
import type {PersonWishBoDetail} from "./person-pls-wish-bo-contract";

type Scope=Parameters<typeof readNativeReversalSlot>[0];
type Journal=Pick<ReturnType<typeof indexedNativeWishReversalJournal>,"read"|"reserve"|"complete">;
type Transport=(attempt:NativeWishAttempt,signal:AbortSignal)=>Promise<unknown>;
export type NativeWishReversalCompositionOptions=Readonly<{
 scope:Scope; journal:Journal; verify:()=>Promise<void>; send:Transport; recover:Transport;
}>;
const fail=():never=>{throw Error("PERSON_WISH_ACTION_UNRECONCILED");};
const equal=(a:NativeWishAttempt,b:NativeWishAttempt)=>JSON.stringify(a)===JSON.stringify(b);

export function composeNativeWishReversal({scope:inputScope,journal,verify,send,recover}:NativeWishReversalCompositionOptions){
 const scope=Object.freeze({...inputScope});
 let flight=false;
 async function guard(signal:AbortSignal){
  signal.throwIfAborted();
  await verify();
  signal.throwIfAborted();
 }
 async function read(event:PersonWishBoDetail,signal:AbortSignal){
  readNativeReversalSlot(scope,event,undefined);
  await guard(signal);
  const value=await journal.read(event);
  await guard(signal);
  return readNativeReversalSlot(scope,event,value===null?undefined:value);
 }
 async function checkedPending(event:PersonWishBoDetail,expected:NativeWishAttempt,signal:AbortSignal){
  const canonical=readNativeReversalSlot(scope,event,expected),stored=await read(event,signal);
  if(!canonical||!stored||!equal(canonical,stored))return fail();
  return stored;
 }
 async function exclusive<T>(work:()=>Promise<T>){
  if(flight)return fail();
  flight=true;
  try{return await work();}finally{flight=false;}
 }
 async function finish(event:PersonWishBoDetail,attempt:NativeWishAttempt,raw:unknown,signal:AbortSignal){
  await guard(signal);
  // Validate independently before asking the journal to clear the exact durable slot.
  completeNativeReversalSlot(scope,event,attempt,attempt,raw);
  await guard(signal);
  return journal.complete(event,attempt,raw);
 }
 return {
  read,
  start(event:PersonWishBoDetail,reason:string,nonce:string,signal:AbortSignal){
   return exclusive(async()=>{
    if(event.status!=="COMMITTED"||await read(event,signal))return fail();
    const attempt=prepareNativeWishAttempt(scope,event,reason,nonce,undefined);
    await guard(signal);
    // Only the transaction that actually inserts the fresh attempt may dispatch.
    if(!await journal.reserve(event,attempt))return fail();
    const durable=await checkedPending(event,attempt,signal);
    await guard(signal);
    const result=await send(durable,signal);
    return finish(event,durable,result,signal);
   });
  },
  reconcile(event:PersonWishBoDetail,expected:NativeWishAttempt,signal:AbortSignal){
   return exclusive(async()=>{
    const durable=await checkedPending(event,expected,signal);
    await guard(signal);
    // Never create or reserve another attempt during recovery. The injected
    // recovery provider must resolve the already persisted exact command.
    const result=await recover(durable,signal);
    return finish(event,durable,result,signal);
   });
  }
 };
}
