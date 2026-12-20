import test from "node:test";
import assert from "node:assert/strict";
import {parsePersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {loadNativeWishReward} from "./person-pls-wish-bo-reward-client";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(4),event=id(1),actor=id(12),scope={actorId:actor,centerId:center,mode:"PERSON",epoch:3} as const;
const wire={eventId:event,personId:id(2),selfId:id(3),centerId:center,actorUserId:id(5),sourceType:"TIMEKEEPING_SESSION",sourceId:id(6),createdAt:"2026-11-30T00:00:00.000Z",count:1,unitCost:10,spent:10,balanceBefore:20,balanceAfter:10,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA Person",personGender:null,centerName:"QA Center",actorName:null,reversedByName:null,policyName:null,bannerName:null,outcomes:[{ordinal:1,item_id:id(10),item_revision:2,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:"QA Item",provenance:"WISH_DRAW"}]};
const original=parsePersonWishBoDetail(wire,{centerId:center},event);
const target={itemId:id(10),revision:2},media={...target,rarity:5,mimeType:"image/png",byteSize:8,bytesBase64:"iVBORw0KGgo="};
const reply=(data:unknown,status=200)=>({status,body:{data}});
const signal=()=>new AbortController().signal;
const verify=async()=>scope;
const reader:Parameters<typeof loadNativeWishReward>[0]=async r=>reply(r.path.includes("/reward-media/")?media:wire);
test("protected native reward uses exact historic event, ordinal and Center; validates bytes",async()=>{
 const calls:string[]=[],s=signal();
 const result=await loadNativeWishReward(async(r,actualSignal)=>{
  assert.equal(actualSignal,s);assert.deepEqual(r.resource,{centerId:center});assert.equal(r.method,"GET");calls.push(r.path);
  return reader(r,actualSignal);
 },async actualSignal=>{assert.equal(actualSignal,s);calls.push("verify");return scope;},scope,original,1,target,s);
 const base="pinoria/person-pls-wish/events/"+event;
 assert.deepEqual(calls,["verify",base,base+"/reward-media/1",base,"verify"]);
 assert.equal(result.media.size,8);assert.equal(result.media.type,"image/png");
 assert.equal(result.metadata.itemId,target.itemId);
});
test("no request on wrong original pin, wrong current actor/Center or abort",async()=>{
 let reads=0;const read:typeof reader=async(r,s)=>{reads++;return reader(r,s);};
 for(const bad of [{...target,revision:3},{...target,itemId:id(99)}])await assert.rejects(loadNativeWishReward(read,verify,scope,original,1,bad,signal()));
 await assert.rejects(loadNativeWishReward(read,verify,scope,original,2,target,signal()));
 await assert.rejects(loadNativeWishReward(read,async()=>({...scope,actorId:id(99)}),scope,original,1,target,signal()));
 await assert.rejects(loadNativeWishReward(read,async()=>({...scope,centerId:id(99)}),scope,original,1,target,signal()));
 const c=new AbortController();c.abort();await assert.rejects(loadNativeWishReward(read,verify,scope,original,1,target,c.signal));
 assert.equal(reads,0);
});
test("stale source, revision, scope or denied response fails closed",async()=>{
 for(const fresh of [{...wire,sourceId:id(99)},{...wire,personId:id(99)},{...wire,outcomes:[{...wire.outcomes[0],item_revision:3}]}]){
  let count=0;
  await assert.rejects(loadNativeWishReward(async r=>reply(r.path.includes("/reward-media/")?media:++count===1?wire:fresh),verify,scope,original,1,target,signal()));
 }
 for(const status of [403,404,409,503])await assert.rejects(loadNativeWishReward(async r=>r.path.includes("/reward-media/")?reply(null,status):reply(wire),verify,scope,original,1,target,signal()));
 let checked=0;await assert.rejects(loadNativeWishReward(reader,async()=>++checked===1?scope:{...scope,actorId:id(99)},scope,original,1,target,signal()));
});
test("wrong media identity, MIME, length or base64 is rejected",async()=>{
 for(const bad of [{...media,rarity:4},{...media,revision:3},{...media,itemId:id(99)},{...media,mimeType:"text/html"},{...media,byteSize:9},{...media,bytesBase64:"invalid!"}]){
  await assert.rejects(loadNativeWishReward(async r=>reply(r.path.includes("/reward-media/")?bad:wire),verify,scope,original,1,target,signal()));
 }
});
