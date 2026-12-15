/** PAP-2768 M1 review: model an accepted asynchronous gift, not a real grant.
 * Catalog and Wearing are read-only snapshots supplied by the admitted harness.
 * No timers, transport, database, ACL grant or durable writes in this module.
 */
import {giftIntent,visibleGiftTurn,type GiftIntent,type GiftTurn} from "./pap2768-student-house-gift";
import {type DressingItem} from "./pinoria-tv-dressing-read";

export const GIFT_WEAR_SLOTS=["AURA_GROUND","AURA_BACK","BACK","OUTFIT","HAIR","FACE","HEADWEAR","PATH_MARK"] as const;
export type GiftWearSlot=typeof GIFT_WEAR_SLOTS[number];
export type PublishedGiftItem=DressingItem&Readonly<{
 revision:number;status:"PUBLISHED";checkInItem:true;type:"WEARABLE"|"ACCESSORY";slot:GiftWearSlot;
 positionX:number;positionY:number;scale:number;rotationDegrees:number|null;
}>;
export type GiftWearing=Readonly<{selfId:string;version:number;slots:Readonly<Record<GiftWearSlot,string|null>>}>;
export type AsyncGiftFixture=Readonly<{
 centerId:string;visitId:string;learnerName:string;offerRevision:number;
 catalog:readonly PublishedGiftItem[];owned:readonly string[];wearing:GiftWearing;
}>;
export type GiftReviewPhase="WAITING"|"HELLO"|"CHOICE"|"AMBIENT"|"FAREWELL"|"DONE";
type AcceptedJob=Readonly<{sequence:number;intent:GiftIntent;item:PublishedGiftItem;expectedWearingVersion:number;status:"ACCEPTED"|"COMMITTED"|"RETRY_REQUIRED"}>;
export type AsyncGiftReview=Readonly<{
 phase:GiftReviewPhase;fixture:AsyncGiftFixture;sequence:number;
 pending:Readonly<{sequence:number;intent:GiftIntent}>|null;
 job:AcceptedJob|null;skipped:boolean;owned:readonly string[];wearing:GiftWearing;
}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const version=(x:number)=>Number.isSafeInteger(x)&&x>=0;
const scope=(s:AsyncGiftFixture)=>({centerId:s.centerId,authorizedCenterIds:[s.centerId],canChoose:true});
const imageItem=(i:PublishedGiftItem):DressingItem=>({itemId:i.itemId,displayName:i.displayName,image:{...i.image}});
const sameIntent=(a:GiftIntent,b:GiftIntent)=>a.centerId===b.centerId&&a.visitId===b.visitId&&a.offerRevision===b.offerRevision&&a.action===b.action&&a.itemId===b.itemId;
function validItem(i:PublishedGiftItem){
 return i.status==="PUBLISHED"&&i.checkInItem===true&&(i.type==="WEARABLE"||i.type==="ACCESSORY")&&GIFT_WEAR_SLOTS.includes(i.slot)&&
 version(i.revision)&&i.revision>0&&Number.isFinite(i.positionX)&&Math.abs(i.positionX)<=1&&Number.isFinite(i.positionY)&&Math.abs(i.positionY)<=1&&
 Number.isFinite(i.scale)&&i.scale>0&&i.scale<=10&&(i.rotationDegrees===null||Number.isFinite(i.rotationDegrees)&&Math.abs(i.rotationDegrees)<=360);
}
function openTurn(f:AsyncGiftFixture):GiftTurn{
 return {centerId:f.centerId,visitId:f.visitId,learnerName:f.learnerName,offerRevision:f.offerRevision,items:f.catalog.map(imageItem),status:"OPEN",awardedItemId:null};
}
/** Fail closed for non-published, owned, duplicate, malformed, or uncalibrated offers.
 * Caller must authenticate and pin the actual Staging snapshot; this is NOT proof of live publication. */
export function createAsyncGiftReview(f:AsyncGiftFixture):AsyncGiftReview{
 if(!f||!uuid.test(f.centerId)||!uuid.test(f.visitId)||!uuid.test(f.wearing.selfId)||!version(f.wearing.version)||
  !Array.isArray(f.catalog)||!Array.isArray(f.owned)||f.catalog.length>3||f.owned.some(id=>!uuid.test(id))||
  new Set(f.owned).size!==f.owned.length||Object.keys(f.wearing.slots).length!==GIFT_WEAR_SLOTS.length||
  !GIFT_WEAR_SLOTS.every(slot=>Object.hasOwn(f.wearing.slots,slot)&&(f.wearing.slots[slot]===null||f.owned.includes(f.wearing.slots[slot]!)))||
  !f.catalog.every(i=>validItem(i)&&!f.owned.includes(i.itemId))||!visibleGiftTurn(openTurn(f),scope(f)))throw Error("Invalid published Gift fixture");
 const fixture:AsyncGiftFixture={...f,catalog:f.catalog.map(i=>({...i,image:{...i.image}})),owned:[...f.owned],wearing:{...f.wearing,slots:{...f.wearing.slots}}};
 return {phase:"WAITING",fixture,sequence:0,pending:null,job:null,skipped:false,owned:fixture.owned,wearing:fixture.wearing};
}
export function observeAsyncGiftArrival(s:AsyncGiftReview):AsyncGiftReview{return s.phase==="WAITING"?{...s,phase:"HELLO"}:s;}
export function advanceAsyncGiftScene(s:AsyncGiftReview):AsyncGiftReview{
 if(s.phase==="HELLO")return {...s,phase:s.fixture.catalog.length?"CHOICE":"AMBIENT"};
 if(s.phase==="FAREWELL")return {...s,phase:"DONE"};
 return s;
}
export function asyncGiftStationTurn(s:AsyncGiftReview):GiftTurn|null{return s.phase==="CHOICE"&&!s.job&&!s.skipped?openTurn(s.fixture):null;}
export function asyncGiftTvOffers(s:AsyncGiftReview):readonly DressingItem[]{return asyncGiftStationTurn(s)?.items??[];}
export function beginAsyncGiftRequest(s:AsyncGiftReview,intent:GiftIntent):AsyncGiftReview{
 const t=asyncGiftStationTurn(s);
 if(!t||s.pending||s.job||s.skipped)return s;
 const exact=giftIntent(t,scope(s.fixture),intent.action,intent.itemId);
 if(!exact||!sameIntent(exact,intent))return s;
 return {...s,sequence:s.sequence+1,pending:{sequence:s.sequence+1,intent:exact}};
}
/** Acceptance closes selection immediately; it does not grant or equip yet.
 * A rejected enqueue can be retried; an accepted request can never create a second Gift. */
export function settleAsyncGiftAdmission(s:AsyncGiftReview,sequence:number,accepted:boolean):AsyncGiftReview{
 if(s.phase!=="CHOICE"||!s.pending||s.pending.sequence!==sequence)return s;
 if(!accepted)return {...s,pending:null};
 const intent=s.pending.intent;
 if(intent.action==="SKIP")return {...s,pending:null,skipped:true,phase:"AMBIENT"};
 const item=s.fixture.catalog.find(i=>i.itemId===intent.itemId);
 if(!item)return {...s,pending:null};
 return {...s,pending:null,phase:"AMBIENT",job:{sequence,intent,item,expectedWearingVersion:s.wearing.version,status:"ACCEPTED"}};
}
/** Local simulation of one atomic worker transaction. It is not an ownership API.
 * The same admitted job may complete after checkout but cannot resurrect a scene.
 * Failures leave BOTH ownership and Wearing unchanged, retry the same job only. */
export function settleAsyncGiftWorker(s:AsyncGiftReview,sequence:number,committed:boolean):AsyncGiftReview{
 const j=s.job;
 if(!j||j.sequence!==sequence||j.status==="COMMITTED")return s;
 if(!committed||s.wearing.version!==j.expectedWearingVersion||s.owned.includes(j.item.itemId))return {...s,job:{...j,status:"RETRY_REQUIRED"}};
 return {...s,job:{...j,status:"COMMITTED"},owned:[...s.owned,j.item.itemId],
  wearing:{...s.wearing,version:s.wearing.version+1,slots:{...s.wearing.slots,[j.item.slot]:j.item.itemId}}};
}
export function observeAsyncGiftCheckout(s:AsyncGiftReview):AsyncGiftReview{
 if(s.phase==="WAITING"||s.phase==="FAREWELL"||s.phase==="DONE")return s;
 return {...s,phase:"FAREWELL",pending:null};
}
/** TV reads the actual Wearing projection, not the command receipt or selection.
 * Here the fixture simulates it; hosted M1B/M2 must replace it with scoped canonical reads. */
export function asyncGiftAmbientWearing(s:AsyncGiftReview):GiftWearing|null{return s.phase==="AMBIENT"?s.wearing:null;}
