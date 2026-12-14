/** PAP-2768: protected native M1B review scope, separate from the retired
 * synthetic TV URL. No URL switch, mock principal, or grant authority.
 * Exact disposable fixture IDs come from protected Staging configuration.
 */
import {STUDENT_HOUSE_STAGE_HOST,type StudentHouseStageActor,type StudentHouseStageDependencies,type StudentHouseStageProof} from "./pap2768-student-house-stage-contract";
import {PAP2768_STATION_ROUTE} from "./pap2768-student-house-native-route";
export type NativeGiftStageEnv=Readonly<{APP_ENV?:string;STUDENT_HOUSE_M1_REVIEW?:string;STUDENT_HOUSE_M1_REVIEW_ACTOR_ID?:string;STUDENT_HOUSE_M1_REVIEW_CENTER_ID?:string;STUDENT_HOUSE_M1_REVIEW_STUDENT_PROFILE_ID?:string;STUDENT_HOUSE_M1_REVIEW_SELF_ID?:string}>;
export type NativeGiftStageConfig=Readonly<{actorId:string;centerId:string;studentProfileId:string;selfId:string}>;
export type NativeGiftStageProof=StudentHouseStageProof&Readonly<{studentProfileId:string;selfId:string}>;
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const real=(x:unknown):x is string=>typeof x==="string"&&uuid7.test(x)&&!x.startsWith("00000000-0000-7000-8000-000000000");
function valid(c:NativeGiftStageConfig){const ids=[c.actorId,c.centerId,c.studentProfileId,c.selfId];return ids.every(real)&&new Set(ids).size===ids.length;}
const deny=():never=>{throw Error("Native Gift review not admitted");};
export function configuredNativeGiftStage(env:NativeGiftStageEnv):NativeGiftStageConfig|null{
 const {APP_ENV,STUDENT_HOUSE_M1_REVIEW,STUDENT_HOUSE_M1_REVIEW_ACTOR_ID:actorId,STUDENT_HOUSE_M1_REVIEW_CENTER_ID:centerId,STUDENT_HOUSE_M1_REVIEW_STUDENT_PROFILE_ID:studentProfileId,STUDENT_HOUSE_M1_REVIEW_SELF_ID:selfId}=env;
 if(APP_ENV!=="staging"||STUDENT_HOUSE_M1_REVIEW!=="native-async"||![actorId,centerId,studentProfileId,selfId].every(real))return null;
 const c={actorId:actorId!,centerId:centerId!,studentProfileId:studentProfileId!,selfId:selfId!};return valid(c)?Object.freeze(c):null;
}
/** Home retains the ordinary in-app Reception/Station navigation. A direct
 * Station entry may be admitted only at the exact configured Center. The TV
 * is the real published policy reached from the ordinary Station TV link. */
export function nativeGiftStageSurface(url:URL,c:NativeGiftStageConfig):StudentHouseStageProof["surface"]|null{
 if(!valid(c)||url.origin!=="https://"+STUDENT_HOUSE_STAGE_HOST||url.username||url.password||url.hash)return null;
 if(url.pathname==="/tv/house-ambient/tvp2-house-ambient-"+c.centerId)return url.search?null:"TV";
 if(url.pathname!=="/tos"&&url.pathname!==PAP2768_STATION_ROUTE)return null;
 return url.searchParams.size===1&&url.searchParams.getAll("centerId").length===1&&url.searchParams.get("centerId")===c.centerId?"STATION":null;
}
export function nativeGiftStageProofUrl(c:NativeGiftStageConfig,surface:StudentHouseStageProof["surface"]):URL{
 if(!valid(c))return deny();
 return new URL(surface==="TV"?"/tv/house-ambient/tvp2-house-ambient-"+c.centerId:"/tos?"+new URLSearchParams({centerId:c.centerId}),"https://"+STUDENT_HOUSE_STAGE_HOST);
}
/** These are actual server authority ports. The simulation port does not
 * participate in any identity, Center, Station or published TV proof. */
export async function verifyNativeGiftStageProof(url:URL,env:NativeGiftStageEnv,deps:StudentHouseStageDependencies):Promise<NativeGiftStageProof>{
 const c=configuredNativeGiftStage(env);if(!c)return deny();const surface=nativeGiftStageSurface(url,c);if(!surface)return deny();
 const check=(a:StudentHouseStageActor)=>{
  if(a.credentialKind!=="password"||a.founderMode!==false||a.userId!==c.actorId||!real(a.staffMemberId)||
    !Array.isArray(a.centers)||a.centers.filter(x=>x&&typeof x==="object"&&x.id===c.centerId).length!==1)return deny();
  return a.staffMemberId;
 };
 const staff=check(await deps.actor());
 if(await deps.canReadStation(c.centerId)!==true||await deps.canViewPublishedHouse(c.centerId,"tvp2-house-ambient-"+c.centerId)!==true)return deny();
 if(check(await deps.actor())!==staff)return deny();
 return Object.freeze({...c,staffMemberId:staff,surface});
}
