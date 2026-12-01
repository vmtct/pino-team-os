import test from "node:test";
import assert from "node:assert/strict";
import {parsePersonWishBoDetail,type PersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {prepareNativeWishAttempt,type NativeWishAttempt} from "./person-pls-wish-bo-action-contract";
import {readNativeReversalSlot,reserveNativeReversalSlot,completeNativeReversalSlot} from "./person-pls-wish-bo-journal";
import {composeNativeWishReversal,type NativeWishReversalCompositionOptions} from "./person-pls-wish-bo-reversal-composition";

const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(4),event=id(1),actor=id(12),reason="QA correction",scope={actorId:actor,centerId:center,mode:"PERSON",epoch:3} as const;
const wire={eventId:event,personId:id(2),selfId:id(3),centerId:center,actorUserId:id(5),sourceType:"TIMEKEEPING_SESSION",sourceId:id(6),createdAt:"2026-11-30T00:00:00.000Z",count:1,unitCost:10,spent:10,balanceBefore:20,balanceAfter:10,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA Person",personGender:null,centerName:null,actorName:null,reversedByName:null,policyName:null,bannerName:null,outcomes:[{ordinal:1,item_id:id(10),item_revision:2,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:"QA Item",provenance:"WISH_DRAW"}]};
const parse=(extra:Record<string,unknown>={})=>parsePersonWishBoDetail({...wire,...extra},{centerId:center},event);
const original=parse(),reversal={status:"INVALIDATED",refundEventId:id(13),reversalDelta:10,reversedAt:"2026-11-30T00:01:00.000Z",reversedBy:actor,reversalReason:reason},reversed=parse(reversal);
const pending=prepareNativeWishAttempt(scope,original,reason,id(20),undefined),receipt={eventId:event,refundEventId:id(13),refund:10,reason,balanceBefore:-20,balanceAfter:-10,replayed:true},raw={receipt,readback:{...wire,...reversal}};

const signal=()=>new AbortController().signal;
const freshRaw={...raw,receipt:{...receipt,replayed:false}};
function host(seed:unknown=undefined,overrides:Partial<Pick<NativeWishReversalCompositionOptions,"send"|"recover"|"verify">>={}){
 let slot=seed;
 const calls:string[]=[];
 const composition=composeNativeWishReversal({
  scope,
  verify:overrides.verify??(()=>Promise.resolve()),
  journal:{
   read(e:PersonWishBoDetail){calls.push("read");return Promise.resolve(readNativeReversalSlot(scope,e,slot));},
   reserve(e:PersonWishBoDetail,a:NativeWishAttempt){calls.push("reserve");const decision=reserveNativeReversalSlot(scope,e,slot,a);if(decision.write)slot=decision.attempt;return Promise.resolve(decision.write);},
   complete(e:PersonWishBoDetail,a:NativeWishAttempt,r:unknown){calls.push("complete");const result=completeNativeReversalSlot(scope,e,slot,a,r);slot=undefined;return Promise.resolve(result);}
  },
  send(a,s){calls.push("send");assert.deepEqual(slot,a);return overrides.send?overrides.send(a,s):Promise.resolve(freshRaw);},
  recover(a,s){calls.push("recover");assert.deepEqual(slot,a);return overrides.recover?overrides.recover(a,s):Promise.resolve(raw);}
 });
 return {composition,calls,slot:()=>slot};
}
test("native start reserves exact durable attempt before a single explicit send",async()=>{
 const h=host();
 const result=await h.composition.start(original,reason,id(20),signal());
 assert.deepEqual(h.calls,["read","reserve","read","send","complete"]);
 assert.equal(result.readback.refundEventId,id(13));
 assert.equal(h.slot(),undefined);
});
test("existing native or legacy slot blocks all fresh send and reservation",async()=>{
 for(const seed of [pending,{key:"legacy",body:{eventId:event}},null]){
  const h=host(seed);
  await assert.rejects(h.composition.start(original,reason,id(21),signal()));
  assert.deepEqual(h.calls,["read"]);assert.deepEqual(h.slot(),seed);
 }
});
test("reconcile explicitly recovers only exact stored command, never reserves or sends",async()=>{
 for(const e of [original,reversed]){
  const h=host(pending);
  const result=await h.composition.reconcile(e,pending,signal());
  assert.equal(result.receipt.replayed,true);
  assert.deepEqual(h.calls,["read","recover","complete"]);assert.equal(h.slot(),undefined);
 }
 const other=prepareNativeWishAttempt(scope,original,reason,id(21),undefined);
 for(const seed of [undefined,other]){
  const h=host(seed);
  await assert.rejects(h.composition.reconcile(original,pending,signal()));
  assert.deepEqual(h.calls,["read"]);assert.deepEqual(h.slot(),seed);
 }
});
test("invalid receipt or failed transport preserves exact pending slot without automatic replay",async()=>{
 for(const send of [()=>Promise.resolve({...freshRaw,receipt:{...receipt,refund:9}}),()=>Promise.reject(Error("ambiguous transport"))]){
  const h=host(undefined,{send});
  await assert.rejects(h.composition.start(original,reason,id(20),signal()));
  assert.deepEqual(h.calls,["read","reserve","read","send"]);assert.deepEqual(h.slot(),pending);
 }
 const h=host(pending,{recover:()=>Promise.resolve(freshRaw)});
 await assert.rejects(h.composition.reconcile(reversed,pending,signal()));
 assert.deepEqual(h.calls,["read","recover"]);assert.deepEqual(h.slot(),pending);
});
test("scope loss or abort after dispatch does not clear durable journal",async()=>{
 let valid=true;
 const h=host(undefined,{verify:()=>valid?Promise.resolve():Promise.reject(Error("scope changed")),send:()=>{valid=false;return Promise.resolve(freshRaw);}});
 await assert.rejects(h.composition.start(original,reason,id(20),signal()));
 assert.deepEqual(h.slot(),pending);assert.ok(!h.calls.includes("complete"));
 const ctl=new AbortController(),a=host(undefined,{send:()=>{ctl.abort();return Promise.resolve(freshRaw);}});
 await assert.rejects(a.composition.start(original,reason,id(20),ctl.signal));
 assert.deepEqual(a.slot(),pending);assert.ok(!a.calls.includes("complete"));
});
test("concurrent explicit actions cannot dispatch twice in one composition",async()=>{
 let release!:()=>void,entered!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;}),started=new Promise<void>(resolve=>{entered=resolve;});
 const h=host(undefined,{send:async()=>{entered();await gate;return freshRaw;}});
 const first=h.composition.start(original,reason,id(20),signal());
 await started;
 try{await assert.rejects(h.composition.reconcile(original,pending,signal()));}finally{release();}
 await first;
 assert.deepEqual(h.calls,["read","reserve","read","send","complete"]);
});
test("preaborted, wrong Center, invalidated fresh, and invalid nonce cannot write",async()=>{
 const ctl=new AbortController();ctl.abort();
 for(const [e,n,s] of [[original,id(20),ctl.signal],[{...original,centerId:id(99)},id(20),signal()],[reversed,id(20),signal()],[original,"bad",signal()]] as const){
  const h=host();await assert.rejects(h.composition.start(e,reason,n,s));
  assert.ok(!h.calls.includes("reserve"));assert.ok(!h.calls.includes("send"));assert.equal(h.slot(),undefined);
 }
});
test("two composition instances racing the identical key allow only the actual fresh reservation to send",async()=>{
 let slot:unknown=undefined,reads=0,sends=0;
 let release!:()=>void;
 const barrier=new Promise<void>(resolve=>{release=resolve;});
 const journal={
  async read(e:PersonWishBoDetail){
   const snapshot=readNativeReversalSlot(scope,e,slot);
   if(++reads<=2){if(reads===2)release();await barrier;}
   return snapshot;
  },
  async reserve(e:PersonWishBoDetail,a:NativeWishAttempt){
   const decision=reserveNativeReversalSlot(scope,e,slot,a);
   if(decision.write)slot=decision.attempt;
   return decision.write;
  },
  async complete(e:PersonWishBoDetail,a:NativeWishAttempt,r:unknown){
   const result=completeNativeReversalSlot(scope,e,slot,a,r);slot=undefined;return result;
  }
 };
 const options:NativeWishReversalCompositionOptions={scope,journal,verify:async()=>{},send:async()=>{sends++;return freshRaw;},recover:async()=>{throw Error("not requested");}};
 const a=composeNativeWishReversal(options),b=composeNativeWishReversal(options);
 const results=await Promise.allSettled([a.start(original,reason,id(20),signal()),b.start(original,reason,id(20),signal())]);
 assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
 assert.equal(results.filter(r=>r.status==="rejected").length,1);
 assert.equal(sends,1);assert.equal(slot,undefined);
});
