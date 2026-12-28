import type { PresenceActor } from "@/app/pinoria-tv/presence-contract";
import type { NativeTvSceneScope } from "./pap2768-student-house-native-tv-mount";

type Learner = Pick<PresenceActor,"actorType"|"pinoriaSelfId"|"sources"|"experience">;

// A Station hint is never an identity or authorization proof.
export function giftSubject(inside:readonly Learner[], scene:NativeTvSceneScope|null, hint:string|null){
 const active=inside.flatMap(a=>{
  const sources=a.sources.filter(s=>s.actorType===a.actorType&&s.sourceType===(a.actorType==="STAFF"?"TIMEKEEPING_SESSION":"STUDENT_VISIT"));
  return sources.map(s=>({sourceType:s.sourceType,selfId:a.pinoriaSelfId,visitId:s.sourceId,openedAt:s.openedAt,
   studentProfileId:a.experience?.studentProfileId,ambiguous:sources.length!==1}));
 });
 if(scene&&(scene.kind!=="arrival"))return null;
 const target=scene?.sourceId??hint;
 const matches=target?active.filter(a=>a.visitId===target):active;
 if(matches.length!==1)return null;
 const item=matches[0];
 if(item.ambiguous||active.some(a=>a!==item&&a.selfId===item.selfId)||
    (scene&&(item.sourceType!==scene.sourceType||item.selfId!==scene.pinoriaSelfId)))return null;
 return item;
}
export const giftChannel=(centerId:string)=>"pino-station-gift-"+centerId;

export const STICKY_GIFT_TTL_MS=60_000;
export type StickyGiftHint=Readonly<{
 center:string;
 visit:string;
 selfId:string;
 sourceType:string;
 expiresAt:number;
}>;

/** Keep the most recent arrival visit eligible for cross-device Gift display
 * after the Welcome/dressing scene ends, without relying on same-browser
 * BroadcastChannel. Never grants identity or authorization by itself. */
export function resolveStickyGiftHint(
 current:StickyGiftHint|null,
 centerId:string,
 inside:readonly Learner[],
 scene:NativeTvSceneScope|null,
 nowMs:number,
):StickyGiftHint|null{
 if(!centerId)return null;
 if(scene?.kind==="arrival"){
  return {
   center:centerId,
   visit:scene.sourceId,
   selfId:scene.pinoriaSelfId,
   sourceType:scene.sourceType,
   expiresAt:nowMs+STICKY_GIFT_TTL_MS,
  };
 }
 if(!current||current.center!==centerId||current.expiresAt<=nowMs)return null;
 if(scene?.kind==="departure"&&scene.sourceId===current.visit&&scene.pinoriaSelfId===current.selfId){
  return null;
 }
 const stillPresent=inside.some(a=>
  a.pinoriaSelfId===current.selfId&&
  a.sources.some(s=>s.sourceType===current.sourceType&&s.sourceId===current.visit),
 );
 return stillPresent?current:null;
}
