import type { PresenceActor } from "@/app/pinoria-tv/presence-contract";
import type { NativeTvSceneScope } from "./pap2768-student-house-native-tv-mount";

type Learner = Pick<PresenceActor,"actorType"|"pinoriaSelfId"|"sources"|"experience">;

// A Station hint is never an identity or authorization proof.
export function giftSubject(inside:readonly Learner[], scene:NativeTvSceneScope|null, hint:string|null){
 const active=inside.filter(a=>a.actorType==="LEARNER").flatMap(a=>{
  const sources=a.sources.filter(s=>s.actorType==="LEARNER"&&s.sourceType==="STUDENT_VISIT");
  return sources.map(s=>({selfId:a.pinoriaSelfId,visitId:s.sourceId,openedAt:s.openedAt,
   studentProfileId:a.experience?.studentProfileId,ambiguous:sources.length!==1}));
 });
 if(scene&&(scene.kind!=="arrival"||scene.sourceType!=="STUDENT_VISIT"))return null;
 const target=scene?.sourceId??hint;
 const matches=target?active.filter(a=>a.visitId===target):active;
 if(matches.length!==1)return null;
 const item=matches[0];
 if(item.ambiguous||active.some(a=>a!==item&&a.selfId===item.selfId)||
    (scene&&item.selfId!==scene.pinoriaSelfId))return null;
 return item;
}
export const giftChannel=(centerId:string)=>"pino-station-gift-"+centerId;
