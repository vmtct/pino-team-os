import test from "node:test";
import assert from "node:assert/strict";
import {parsePersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {prepareNativeWishAttempt} from "./person-pls-wish-bo-action-contract";
import {executeNativeWishReversalFacadeCandidate} from "./person-pls-wish-bo-reversal-facade-candidate";
import type {BoAccessRequest} from "./bo-core";
import {handleNativeWishReversalIngressCandidate} from "./person-pls-wish-bo-reversal-ingress-candidate";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(4),event=id(1),actor=id(12),reason="QA correction",scope={actorId:actor,centerId:center,mode:"PERSON",epoch:3} as const;
const wire={eventId:event,personId:id(2),selfId:id(3),centerId:center,actorUserId:id(5),sourceType:"TIMEKEEPING_SESSION",sourceId:id(6),createdAt:"2026-11-30T00:00:00.000Z",count:1,unitCost:10,spent:10,balanceBefore:20,balanceAfter:10,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA Person",personGender:null,centerName:null,actorName:null,reversedByName:null,policyName:null,bannerName:null,outcomes:[{ordinal:1,item_id:id(10),item_revision:2,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:"QA Item",provenance:"WISH_DRAW"}]};
const parse=(extra:Record<string,unknown>={})=>parsePersonWishBoDetail({...wire,...extra},{centerId:center},event);
const original=parse(),reversal={status:"INVALIDATED",refundEventId:id(13),reversalDelta:10,reversedAt:"2026-11-30T00:01:00.000Z",reversedBy:actor,reversalReason:reason};
const pending=prepareNativeWishAttempt(scope,original,reason,id(20),undefined),receipt={eventId:event,refundEventId:id(13),refund:10,reason,balanceBefore:-20,balanceAfter:-10,replayed:true},raw={receipt,readback:{...wire,...reversal}};

const signal=()=>new AbortController().signal;
const freshRaw={...raw,receipt:{...receipt,replayed:false}};
function host(options:{mode?:string;actor?:string;permission?:boolean;detail?:unknown;result?:unknown;afterMode?:string}={}){
 const calls:BoAccessRequest[]=[];let sent=false;
 const call=async(r:BoAccessRequest)=>{
  calls.push(r);assert.deepEqual(r.resource,{centerId:center});
  const response=(data:unknown)=>({status:200,body:{data},requestId:"qa"});
  if(r.path==="pinoria/pls-wish/economy-mode"){const mode=sent&&options.afterMode?options.afterMode:options.mode??"PERSON";return response({centerId:center,mode,epoch:mode==="PERSON"?3:2});}
  if(r.path==="context")return response({userId:options.actor??actor,surface:"BO",entitled:true,permissionKeys:["pinoria.wish_event.view",...(options.permission===false?[]:["pinoria.wish_event.invalidate"])]});
  if(r.method==="GET")return response(options.detail??wire);
  sent=true;
  return response(options.result??freshRaw);
 };
 return {calls,call};
}
test("native facade forwards exact durable key, reason and selected Center once",async()=>{
 const h=host();assert.deepEqual(await executeNativeWishReversalFacadeCandidate(pending,h.call,signal()),freshRaw);
 assert.deepEqual(h.calls.filter(r=>r.method==="POST"),[{method:"POST",path:"pinoria/person-pls-wish/events/"+event+"/invalidate",resource:{centerId:center},body:{reason},idempotencyKey:pending.key}]);
 assert.equal(h.calls.at(-1)?.path,"context");
});
test("mode, actor, permission and changed immutable event deny before mutation",async()=>{
 for(const options of [{mode:"DRAIN"},{actor:id(99)},{permission:false},{detail:{...wire,personId:id(99)}}]){
  const h=host(options);await assert.rejects(executeNativeWishReversalFacadeCandidate(pending,h.call,signal()));assert.ok(!h.calls.some(r=>r.method==="POST"));
 }
});
test("recovery of invalidated event accepts only exact replay; ambiguous result stays unresolved",async()=>{
 const h=host({detail:{...wire,...reversal},result:raw});assert.deepEqual(await executeNativeWishReversalFacadeCandidate(pending,h.call,signal()),raw);
 for(const options of [{detail:{...wire,...reversal},result:freshRaw},{afterMode:"DRAIN"},{result:{...raw,receipt:{...receipt,refund:9}}}]){
  const f=host(options);await assert.rejects(executeNativeWishReversalFacadeCandidate(pending,f.call,signal()));assert.equal(f.calls.filter(r=>r.method==="POST").length,1);
 }
});

test("server ingress reconstructs native attempt from authorized detail, preserves key and reason",async()=>{
 const h=host();
 const origin="https://bo.staging.pinohouse.art";
 const url=origin+"/api/bo/pinoria/person-pls-wish/events/"+event+"/invalidate?centerId="+center;
 const headers={host:"bo.staging.pinohouse.art",origin,"sec-fetch-site":"same-origin",cookie:"pino_staff_password_session=synthetic-session","content-type":"application/json","idempotency-key":pending.key,"x-pino-expected-actor":actor};
 const env={APP_ENV:"staging",BO_PERSON_WISH_REVERSAL_ADMISSION:"enabled",PINO_BO_CORE:{executeWithStaffPassword(r:BoAccessRequest,token:string){assert.equal(token,"synthetic-session");return h.call(r);}}};
 const req=(patch:Record<string,string>={},body:unknown={reason},target=url)=>new Request(target,{method:"POST",headers:{...headers,...patch},body:JSON.stringify(body)});
 for(const r of [req({origin:"https://evil.invalid"}),req({host:"ho.staging.pinohouse.art"}),req({"idempotency-key":"wrong"}),req({}, {reason,personId:id(99)}),req({}, {reason},url+"&centerId="+center)])assert.notEqual((await handleNativeWishReversalIngressCandidate(r,env)).status,200);
 assert.equal((await handleNativeWishReversalIngressCandidate(req(),{...env,BO_PERSON_WISH_REVERSAL_ADMISSION:"disabled"})).status,404);
 assert.equal(h.calls.length,0);
 const result=await handleNativeWishReversalIngressCandidate(req(),env);
 assert.equal(result.status,200);assert.deepEqual(await result.json(),{data:freshRaw});
 assert.equal(result.headers.get("cache-control"),"private, no-store");
 assert.equal(h.calls.filter(x=>x.method==="POST").length,1);
 const replay=host({detail:{...wire,...reversal},result:raw});
 const replayEnv={...env,PINO_BO_CORE:{executeWithStaffPassword:replay.call}};
 assert.equal((await handleNativeWishReversalIngressCandidate(req(),replayEnv)).status,200);
 assert.equal(replay.calls.filter(x=>x.method==="POST").length,1);
 const denied=host({permission:false});
 const denyEnv={...env,PINO_BO_CORE:{executeWithStaffPassword:denied.call}};
 assert.equal((await handleNativeWishReversalIngressCandidate(req(),denyEnv)).status,403);
 assert.equal(denied.calls.filter(x=>x.method==="POST").length,0);
});
