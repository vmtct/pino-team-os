/** PAP-2768: read-only native TV M1B projection seam.
 * Host must independently authorize the actual published viewer and pin the
 * isolated QA learner/Visit/Self; no authority from a Station event.
 * Presence and Dressing are the viewer's own authorized reads. Only the
 * unavailable canonical Wearing read is simulated by the external QA port.
 * Absence/denial hides the overlay; native presence owns arrival/departure.
 */
import {parsePresenceSnapshot} from "@/app/pinoria-tv/presence-contract";
import {parsePublishedTvPolicyProjection} from "./pinoria-tv-viewer-published";
import {displayNameForSharedTv,eligibleTvEvent} from "./pinoria-tv-policy-runtime";
import {parseDressingProjection,type DressingItem} from "./pinoria-tv-dressing-read";
import {createAsyncGiftReview,GIFT_WEAR_SLOTS,type AsyncGiftFixture,type GiftWearing} from "./pap2768-student-house-async-review";
import {projectGiftWearing,type WearingRenderMedia,type WearingRenderLayer} from "./pap2768-student-house-wearing-projection";

export type NativeAsyncTvScope=Readonly<{
 environment:"staging";canView:boolean;isolatedReview:boolean;
 centerId:string;policyRef:string;visitId:string;sourceType?:"STUDENT_VISIT"|"TIMEKEEPING_SESSION";studentProfileId:string|null;selfId:string;
}>;
export type NativeAsyncTvSeed=Readonly<{studentProfileId:string;fixture:AsyncGiftFixture;media:WearingRenderMedia}>;
export type NativeAsyncTvRead=Readonly<{
 centerId:string;visitId:string;phase:"HELLO"|"CHOICE"|"AMBIENT";wearing:GiftWearing;
}>;
export type NativeAsyncTvView=Readonly<{
 centerId:string;visitId:string;selfId:string;cursor:number;
 phase:NativeAsyncTvRead["phase"];wearing:GiftWearing;
 name:string;offers:readonly DressingItem[];layers:readonly WearingRenderLayer[];
}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const phases=["HELLO","CHOICE","AMBIENT"] as const;
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
/** The host supplies its current native presence cursor even on absence.
 * Return null instead of showing a stale/unauthorized Gift overlay. */
export function projectNativeAsyncTv(scope:NativeAsyncTvScope,published:unknown,presence:unknown,dressing:unknown,seed:NativeAsyncTvSeed,read:NativeAsyncTvRead,minimumCursor:number,now:Date,previous?:NativeAsyncTvView|null):NativeAsyncTvView|null{
 try{
  if(scope.environment!=="staging"||scope.canView!==true||scope.isolatedReview!==true||
   !scope.studentProfileId||![scope.centerId,scope.visitId,scope.studentProfileId,scope.selfId].every(x=>uuid.test(x))||
   scope.policyRef!=="tvp2-house-ambient-"+scope.centerId||!Number.isSafeInteger(minimumCursor)||minimumCursor<0||
   !record(presence)||!record(presence.data)||presence.data.centerId!==scope.centerId)return null;
  const policy=parsePublishedTvPolicyProjection(published,{centerId:scope.centerId,policyRef:scope.policyRef,surface:"TOS"});if(!policy)return null;
  const snapshot=parsePresenceSnapshot(presence.data);if(snapshot.cursor<minimumCursor)return null;
  const matching=snapshot.actors.filter(a=>a.sources.some(s=>s.sourceType==="STUDENT_VISIT"&&s.sourceId===scope.visitId));
  if(matching.length!==1)return null;
  const actor=matching[0],source=actor.sources.find(s=>s.sourceType==="STUDENT_VISIT"&&s.sourceId===scope.visitId);
  if(actor.actorType!=="LEARNER"||actor.pinoriaSelfId!==scope.selfId||!source||source.actorType!=="LEARNER"||!Number.isFinite(Date.parse(source.openedAt))||
   (actor.experience&&actor.experience.studentProfileId!==scope.studentProfileId))return null;
  if(!seed||seed.studentProfileId!==scope.studentProfileId||seed.fixture.centerId!==scope.centerId||seed.fixture.visitId!==scope.visitId||seed.fixture.wearing.selfId!==scope.selfId||
   !read||read.centerId!==scope.centerId||read.visitId!==scope.visitId||!phases.includes(read.phase)||read.wearing.selfId!==scope.selfId)return null;
  const initial=createAsyncGiftReview(seed.fixture),base=initial.wearing;
  if(!projectGiftWearing(base,seed.media))return null;
  for(const p of initial.fixture.catalog){
   const m=seed.media.items.find(x=>x.itemId===p.itemId);
   if(!m||m.revision!==p.revision||m.status!==p.status||m.slot!==p.slot||m.positionX!==p.positionX||m.positionY!==p.positionY||m.scale!==p.scale||m.rotationDegrees!==p.rotationDegrees||m.image.mimeType!==p.image.mimeType||m.image.bytesBase64!==p.image.bytesBase64)return null;
  }
  const layers=projectGiftWearing(read.wearing,seed.media);if(!layers)return null;
  const changed=GIFT_WEAR_SLOTS.filter(slot=>read.wearing.slots[slot]!==base.slots[slot]);
  const selected=changed.length===1?initial.fixture.catalog.find(i=>i.slot===changed[0]&&i.itemId===read.wearing.slots[changed[0]]):undefined;
  if(changed.length===0?read.wearing.version!==base.version:!selected||read.wearing.version!==base.version+1||read.phase!=="AMBIENT")return null;
  if(previous&&(previous.centerId!==scope.centerId||previous.visitId!==scope.visitId||previous.selfId!==scope.selfId||snapshot.cursor<previous.cursor||
   phases.indexOf(read.phase)<phases.indexOf(previous.phase)||read.wearing.version<previous.wearing.version||
   (read.wearing.version===previous.wearing.version&&GIFT_WEAR_SLOTS.some(s=>read.wearing.slots[s]!==previous.wearing.slots[s]))))return null;
  let offers:readonly DressingItem[]=[];
  if(read.phase!=="AMBIENT"){
   if(!eligibleTvEvent(policy.configuration,"ARRIVAL",source.openedAt,now))return null;
   const own=parseDressingProjection(dressing,scope);
   const expected=initial.fixture.catalog;
   if(!own||own.length!==expected.length||own.some((i,n)=>i.itemId!==expected[n].itemId||i.displayName!==expected[n].displayName||i.image.mimeType!==expected[n].image.mimeType||i.image.bytesBase64!==expected[n].image.bytesBase64))return null;
   if(read.phase==="CHOICE"){if(!own.length)return null;offers=own;}
  }
  return {centerId:scope.centerId,visitId:scope.visitId,selfId:scope.selfId,cursor:snapshot.cursor,phase:read.phase,wearing:{...read.wearing,slots:{...read.wearing.slots}},name:displayNameForSharedTv(policy.configuration,actor.displayName),offers,layers};
 }catch{return null;}
}
