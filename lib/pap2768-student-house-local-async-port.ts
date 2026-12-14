/** PAP-2768 native M1A review port: real published media, synthetic Visit/Wearing.
 * Caller supplies immutable authenticated catalog receipt. Missing port or stale/mismatched
 * state fails closed; no legacy mock catalog or grant receipt fallback.
 */
import {GIFT_REVIEW_CENTER,GIFT_REVIEW_VISIT} from "./pap2768-student-house-gift-review";
import {createAsyncGiftReview,GIFT_WEAR_SLOTS,type AsyncGiftFixture,type AsyncGiftReview,type GiftReviewPhase,type GiftWearing} from "./pap2768-student-house-async-review";
import {projectGiftWearing,type WearingRenderMedia} from "./pap2768-student-house-wearing-projection";
export const LOCAL_GIFT_SELF="00000000-0000-7000-8000-000000000090";
export const APPROVED_GIFT_IDS=[
 "01a26fb9-6948-78ed-8bd8-6c178a22ac5c",
 "01a26fb9-7c50-7019-a4ae-abe22d94a46b",
 "01a26fb9-d9b8-7bbc-a374-816524d9fa35",
] as const;
const phases=["WAITING","HELLO","CHOICE","AMBIENT","FAREWELL","DONE"] as const;
export type LocalGiftInit=Readonly<{fixture:AsyncGiftFixture;media:WearingRenderMedia}>;
export type LocalGiftState=Readonly<{centerId:string;visitId:string;phase:GiftReviewPhase;wearing:GiftWearing}>;
export type AdmittedLocalGift=Readonly<{initial:AsyncGiftReview;media:WearingRenderMedia}>;
export function admitLocalAsyncGift(raw:LocalGiftInit):AdmittedLocalGift|null{
 try{
  if(!raw||raw.fixture.centerId!==GIFT_REVIEW_CENTER||raw.fixture.visitId!==GIFT_REVIEW_VISIT||raw.fixture.learnerName!=="Học viên mẫu"||raw.fixture.wearing.selfId!==LOCAL_GIFT_SELF)return null;
  const initial=createAsyncGiftReview(raw.fixture);
  if(!initial.fixture.catalog.every(i=>(APPROVED_GIFT_IDS as readonly string[]).includes(i.itemId)&&i.revision>=5&&raw.media.items.some(m=>m.itemId===i.itemId&&m.revision===i.revision&&m.slot===i.slot&&m.status===i.status&&m.positionX===i.positionX&&m.positionY===i.positionY&&m.scale===i.scale&&m.rotationDegrees===i.rotationDegrees&&m.image.mimeType===i.image.mimeType&&m.image.bytesBase64===i.image.bytesBase64)))return null;
  if(!projectGiftWearing(initial.wearing,raw.media))return null;
  return {initial,media:raw.media};
 }catch{return null;}
}
/** Only the baseline or one new admitted Item at its own slot may appear.
 * No job identity/command receipt is needed by the viewer. */
export function projectLocalAsyncGift(admission:AdmittedLocalGift,raw:LocalGiftState,previous?:AsyncGiftReview|null):AsyncGiftReview|null{
 try{
  const s=admission.initial,f=s.fixture;
  if(!raw||raw.centerId!==f.centerId||raw.visitId!==f.visitId||!phases.includes(raw.phase)||raw.wearing.selfId!==f.wearing.selfId||!projectGiftWearing(raw.wearing,admission.media))return null;
  const changed=GIFT_WEAR_SLOTS.filter(slot=>raw.wearing.slots[slot]!==f.wearing.slots[slot]);
  const selected=changed.length===1?f.catalog.find(i=>i.slot===changed[0]&&i.itemId===raw.wearing.slots[changed[0]]):undefined;
  if(changed.length===0?raw.wearing.version!==f.wearing.version:!selected||raw.wearing.version!==f.wearing.version+1)return null;
  if(["WAITING","HELLO","CHOICE"].includes(raw.phase)&&changed.length)return null;
  if(raw.phase==="CHOICE"&&!f.catalog.length)return null;
  if(previous&&(phases.indexOf(raw.phase)<phases.indexOf(previous.phase)||raw.wearing.version<previous.wearing.version||
   (raw.wearing.version===previous.wearing.version&&GIFT_WEAR_SLOTS.some(slot=>raw.wearing.slots[slot]!==previous.wearing.slots[slot]))))return null;
  return {...s,phase:raw.phase,wearing:raw.wearing,owned:selected?[...s.owned,selected.itemId]:s.owned};
 }catch{return null;}
}
export function localGiftPresence(raw:LocalGiftState,previous:GiftReviewPhase="WAITING"):GiftReviewPhase|null{
 return raw&&raw.centerId===GIFT_REVIEW_CENTER&&raw.visitId===GIFT_REVIEW_VISIT&&phases.includes(raw.phase)&&phases.indexOf(raw.phase)>=phases.indexOf(previous)?raw.phase:null;
}
