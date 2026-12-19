// PAP-2032: protected historical reward read contract, no route or identity provider.
import {nativeWishRewardPin,verifyNativeWishRewardPin} from "./person-pls-wish-bo-action-contract";
import {parsePersonWishBoDetail,type PersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {loadPublishedWishPreview} from "../app/ho/pinoria/wish-policies/wish-published-item-client";
import type {WishItemPreviewTarget} from "../app/ho/pinoria/wish-banners/wish-item-preview";
type Scope=Parameters<typeof nativeWishRewardPin>[0];
type Pin=ReturnType<typeof nativeWishRewardPin>;
type Result={status:number;body:unknown};
type Read=(request:{method:"GET";path:string;resource:{centerId:string}},signal:AbortSignal)=>Promise<Result>;
type Verify=(signal:AbortSignal)=>Promise<Scope>;
const fail=():never=>{throw Error("PERSON_WISH_REWARD_UNAVAILABLE");};
function unwrap(result:Result){
 if(result.status!==200||!result.body||typeof result.body!=="object"||Array.isArray(result.body)||!("data" in result.body))return fail();
 return result.body.data;
}
function sameScope(a:Scope,b:Scope){return a.actorId===b.actorId&&a.centerId===b.centerId&&a.mode===b.mode&&a.epoch===b.epoch;}
function descriptor(pin:Pin,reward:boolean){
 return Object.freeze({method:"GET" as const,path:"pinoria/person-pls-wish/events/"+pin.eventId+(reward?"/reward-media/"+pin.ordinal:""),resource:Object.freeze({centerId:pin.centerId})});
}
export async function loadNativeWishReward(read:Read,verify:Verify,scope:Scope,event:PersonWishBoDetail,ordinal:number,target:WishItemPreviewTarget,signal:AbortSignal){
 const pin=nativeWishRewardPin(scope,event,ordinal,target);
 async function check(){
  signal.throwIfAborted();
  if(!sameScope(await verify(signal),scope))return fail();
  signal.throwIfAborted();
 }
 async function detail(){
  const raw=unwrap(await read(descriptor(pin,false),signal));
  signal.throwIfAborted();
  const fresh=parsePersonWishBoDetail(raw,{centerId:pin.centerId,personId:pin.personId},pin.eventId);
  // Reuse the immutable pin verifier with pinned metadata, not media bytes.
  verifyNativeWishRewardPin(pin,fresh,{itemId:pin.itemId,revision:pin.revision,rarity:pin.rarity});
  return fresh;
 }
 await check();
 await detail();
 const raw=unwrap(await read(descriptor(pin,true),signal));
 signal.throwIfAborted();
 const fresh=await detail();
 verifyNativeWishRewardPin(pin,fresh,raw);
 await check();
 const result=await loadPublishedWishPreview(async()=>raw,target,signal);
 signal.throwIfAborted();
 return result;
}
