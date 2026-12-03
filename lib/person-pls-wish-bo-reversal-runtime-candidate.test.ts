import test from "node:test";
import {decideHostBoundary} from "./host-boundary";
import assert from "node:assert/strict";
import {parsePersonWishBoDetail,type PersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {prepareNativeWishAttempt,type NativeWishAttempt} from "./person-pls-wish-bo-action-contract";
import {readNativeReversalSlot,reserveNativeReversalSlot,completeNativeReversalSlot} from "./person-pls-wish-bo-journal";
import {createNativeWishReversalRuntimeCandidate,nativeWishReversalNonce} from "./person-pls-wish-bo-reversal-runtime-candidate";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(4),event=id(1),actor=id(12),reason="QA correction",scope={actorId:actor,centerId:center,mode:"PERSON",epoch:3} as const;
const wire={eventId:event,personId:id(2),selfId:id(3),centerId:center,actorUserId:id(5),sourceType:"TIMEKEEPING_SESSION",sourceId:id(6),createdAt:"2026-11-30T00:00:00.000Z",count:1,unitCost:10,spent:10,balanceBefore:20,balanceAfter:10,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA Person",personGender:null,centerName:null,actorName:null,reversedByName:null,policyName:null,bannerName:null,outcomes:[{ordinal:1,item_id:id(10),item_revision:2,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:"QA Item",provenance:"WISH_DRAW"}]};
const parse=(extra:Record<string,unknown>={})=>parsePersonWishBoDetail({...wire,...extra},{centerId:center},event);
const original=parse(),reversal={status:"INVALIDATED",refundEventId:id(13),reversalDelta:10,reversedAt:"2026-11-30T00:01:00.000Z",reversedBy:actor,reversalReason:reason};
const pending=prepareNativeWishAttempt(scope,original,reason,id(20),undefined),receipt={eventId:event,refundEventId:id(13),refund:10,reason,balanceBefore:-20,balanceAfter:-10,replayed:true},raw={receipt,readback:{...wire,...reversal}};

const signal=()=>new AbortController().signal;
const freshRaw={...raw,receipt:{...receipt,replayed:false}};
function host(){
 let slot:unknown=undefined,mode="PERSON",allowed=true,ambiguous=false,posts=0,passwordChangeRequired=false,staffActor=actor;
 const calls:{path:string;init:RequestInit}[]=[];
 const runtime=createNativeWishReversalRuntimeCandidate(scope,async(path,init)=>{
  calls.push({path,init});
  const response=(data:unknown)=>({status:200,json:async()=>({data})});
  if(init.method==="GET"){
   if(path==="/api/staff-auth/status")return response({authenticated:true,userId:staffActor,passwordChangeRequired});
   if(path.startsWith("/api/bo/context?"))return response({userId:actor,surface:"BO",entitled:true,permissionKeys:["pinoria.wish_event.view",...(allowed?["pinoria.wish_event.invalidate"]:[])]});
   return response({centerId:center,mode,epoch:mode==="PERSON"?3:2});
  }
  posts++;
  if(ambiguous){ambiguous=false;throw Error("ambiguous");}
  return response(posts===1?freshRaw:raw);
 },()=>({
  async read(e:PersonWishBoDetail){return readNativeReversalSlot(scope,e,slot);},
  async reserve(e:PersonWishBoDetail,a:NativeWishAttempt){const d=reserveNativeReversalSlot(scope,e,slot,a);if(d.write)slot=d.attempt;return d.write;},
  async complete(e:PersonWishBoDetail,a:NativeWishAttempt,result:unknown){const checked=completeNativeReversalSlot(scope,e,slot,a,result);slot=undefined;return checked;}
 }));
 return {runtime,calls,slot:()=>slot,posts:()=>posts,deny:()=>{allowed=false;},drain:()=>{mode="DRAIN";},ambiguous:()=>{ambiguous=true;},requirePasswordChange:()=>{passwordChangeRequired=true;},switchStaff:()=>{staffActor=id(99);}};
}
test("explicit start sends native exact key and reason through same-origin no-store transport",async()=>{
 const h=host();const result=await h.runtime.start(original,reason,id(20),signal());
 assert.equal(result.receipt.refundEventId,id(13));assert.equal(h.slot(),undefined);assert.equal(h.posts(),1);
 const post=h.calls.find(c=>c.init.method==="POST")!;
 assert.equal(post.path,"/api/bo/pinoria/person-pls-wish/events/"+event+"/invalidate?centerId="+center);
 assert.deepEqual(post.init.headers,{"content-type":"application/json","idempotency-key":pending.key,"x-pino-expected-actor":actor});
 assert.equal(post.init.body,JSON.stringify({reason}));assert.equal(post.init.credentials,"same-origin");assert.equal(post.init.cache,"no-store");assert.equal(post.init.redirect,"error");
});
test("scope denial or mode transition before dispatch cannot reserve or send",async()=>{
 for(const change of [h=>h.deny(),h=>h.drain(),h=>h.requirePasswordChange(),h=>h.switchStaff()] as ((h:ReturnType<typeof host>)=>void)[]){
  const h=host();change(h);await assert.rejects(h.runtime.start(original,reason,id(20),signal()));assert.equal(h.slot(),undefined);assert.equal(h.posts(),0);
 }
});
test("ambiguous response keeps durable key; explicit recovery reuses it, no automatic send",async()=>{
 const h=host();h.ambiguous();
 await assert.rejects(h.runtime.start(original,reason,id(20),signal()),/ambiguous/);
 assert.deepEqual(h.slot(),pending);assert.equal(h.posts(),1);
 await assert.rejects(h.runtime.start(original,reason,id(21),signal()));assert.equal(h.posts(),1);
 await h.runtime.reconcile(original,pending,signal());assert.equal(h.posts(),2);assert.equal(h.slot(),undefined);
 assert.deepEqual(h.calls.filter(c=>c.init.method==="POST").map(c=>c.init.headers),[h.calls.find(c=>c.init.method==="POST")!.init.headers,h.calls.find(c=>c.init.method==="POST")!.init.headers]);
});

test("native nonce is canonical UUIDv7 and distinct",()=>{const a=nativeWishReversalNonce(),b=nativeWishReversalNonce();assert.match(a,/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);assert.notEqual(a,b);});

test("direct BO password status follows actual BO host boundary without a TOS-only probe",async()=>{const h=host();await h.runtime.start(original,reason,id(20),signal());assert.equal(decideHostBoundary("bo.staging.pinohouse.art","/api/staff-auth/status","GET").action,"next");assert.ok(h.calls.some(c=>c.path==="/api/staff-auth/status"));assert.ok(h.calls.every(c=>c.path!=="/api/support-session/status"));});
