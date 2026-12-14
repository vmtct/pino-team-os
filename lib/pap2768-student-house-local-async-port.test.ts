import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {admitLocalAsyncGift,projectLocalAsyncGift,LOCAL_GIFT_SELF,APPROVED_GIFT_IDS,type LocalGiftInit} from "./pap2768-student-house-local-async-port";
import {GIFT_REVIEW_CENTER,GIFT_REVIEW_VISIT} from "./pap2768-student-house-gift-review";
import {GIFT_WEAR_SLOTS,type GiftWearSlot,type PublishedGiftItem} from "./pap2768-student-house-async-review";
import type {WearingMedia} from "./pap2768-student-house-wearing-projection";
const image={mimeType:"image/png" as const,bytesBase64:"AAAA"}; // unit tests only
const row=(n:string,slot:GiftWearSlot):WearingMedia=>({itemId:n,slot,revision:5,status:"PUBLISHED",image,positionX:0,positionY:0,scale:1,rotationDegrees:null});
const hair=row("01a26fb9-c6a0-7757-88c0-5e6da713072c","HAIR"),face=row("01a26fb9-41a4-7ff5-b8d7-79c3c165c4b7","FACE"),outfit=row("01a26fb9-395f-78ac-9a73-3fa7295e8db5","OUTFIT");
const item:PublishedGiftItem={...row(APPROVED_GIFT_IDS[0],"HEADWEAR"),displayName:"birthday-hat",checkInItem:true,type:"ACCESSORY"};
const slots=Object.fromEntries(GIFT_WEAR_SLOTS.map(s=>[s,null])) as Record<GiftWearSlot,string|null>;
const init:LocalGiftInit={fixture:{centerId:GIFT_REVIEW_CENTER,visitId:GIFT_REVIEW_VISIT,learnerName:"Học viên mẫu",offerRevision:1,catalog:[item],owned:[hair.itemId,face.itemId,outfit.itemId],wearing:{selfId:LOCAL_GIFT_SELF,version:1,slots:{...slots,HAIR:hair.itemId,FACE:face.itemId,OUTFIT:outfit.itemId}}},media:{base:image,items:[hair,face,outfit,item]}};
test("local admission requires approved Item, effective published revision and matching media",()=>{
 assert.ok(admitLocalAsyncGift(init));
 for(const bad of [{...item,revision:3},{...item,itemId:hair.itemId},{...item,checkInItem:false}])assert.equal(admitLocalAsyncGift({...init,fixture:{...init.fixture,catalog:[bad as PublishedGiftItem]}}),null);
 assert.equal(admitLocalAsyncGift({...init,media:{...init.media,items:[hair,face,outfit,{...item,scale:.1}]}}),null);
});
test("local viewer receives Wearing only and rejects early equip, foreign scope, extra slot or stale version",()=>{
 const a=admitLocalAsyncGift(init)!;
 const x={centerId:GIFT_REVIEW_CENTER,visitId:GIFT_REVIEW_VISIT,phase:"AMBIENT" as const,wearing:init.fixture.wearing};
 assert.ok(projectLocalAsyncGift(a,x));
 const equipped={...x,wearing:{...x.wearing,version:2,slots:{...x.wearing.slots,HEADWEAR:item.itemId}}};
 assert.equal(projectLocalAsyncGift(a,equipped)?.wearing.slots.HEADWEAR,item.itemId);
 assert.equal(projectLocalAsyncGift(a,{...equipped,phase:"CHOICE"}),null);
 const previous=projectLocalAsyncGift(a,{...equipped,phase:"DONE"})!;
 assert.equal(projectLocalAsyncGift(a,equipped,previous),null);
 assert.equal(projectLocalAsyncGift(a,{...x,phase:"DONE"},previous),null);
 assert.ok(projectLocalAsyncGift(a,{...equipped,phase:"DONE"},previous));
 assert.equal(projectLocalAsyncGift(a,{...equipped,centerId:GIFT_REVIEW_VISIT}),null);
 assert.equal(projectLocalAsyncGift(a,{...equipped,wearing:{...equipped.wearing,version:3}}),null);
 assert.equal(projectLocalAsyncGift(a,{...equipped,wearing:{...equipped.wearing,slots:{...equipped.wearing.slots,FACE:null}}}),null);
});
test("native local entry uses async-only ports, receipt-free TV and unchanged default Ambient",()=>{
 const s=readFileSync("scripts/native-m1-local/pap2768-student-house-review.tsx","utf8").split("/** Async local native host.")[1];
 assert.match(s,/__PAP2768_QA_ASYNC_STATE__/);assert.match(s,/StudentHouseAsyncTv/);assert.match(s,/StudentHouseWearingSprite/);
 assert.doesNotMatch(s,/createGiftJourney|giftReceipt|CONFIRMED|__PAP2768_QA_READ__/);
 const a=readFileSync("app/pinoria-tv/ambient-house-runtime.tsx","utf8");assert.match(a,/renderCharacter\?renderCharacter\(actor,styles.character\):<LayeredCharacter/);
});
