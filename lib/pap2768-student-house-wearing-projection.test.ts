import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {GIFT_WEAR_SLOTS,type GiftWearSlot,type GiftWearing} from "./pap2768-student-house-async-review";
import {projectGiftWearing,WEARING_RENDER_STACK,type WearingMedia,type WearingRenderMedia} from "./pap2768-student-house-wearing-projection";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const image={mimeType:"image/png" as const,bytesBase64:"AAAA"};
const row=(n:number,slot:GiftWearSlot):WearingMedia=>({itemId:id(n),slot,revision:3,status:"PUBLISHED",image,positionX:.1,positionY:-.2,scale:.4,rotationDegrees:5});
const hair=row(2,"HAIR"),face=row(3,"FACE"),outfit=row(4,"OUTFIT"),hat=row(5,"HEADWEAR"),newHat=row(6,"HEADWEAR"),wings=row(7,"BACK");
const slots=Object.fromEntries(GIFT_WEAR_SLOTS.map(s=>[s,null])) as Record<GiftWearSlot,string|null>;
const wearing:GiftWearing={selfId:id(1),version:4,slots:{...slots,HAIR:hair.itemId,FACE:face.itemId,OUTFIT:outfit.itemId,HEADWEAR:hat.itemId,BACK:wings.itemId}};
const media:WearingRenderMedia={base:image,items:[hair,face,outfit,hat,newHat,wings]};
test("canonical Wearing renders exact BO stack and normalized calibration",()=>{
 const layers=projectGiftWearing(wearing,media)!;
 assert.deepEqual(layers.map(l=>l.slot),["BACK","CHAR_BASE","OUTFIT","HAIR","FACE","HEADWEAR"]);
 assert.deepEqual(WEARING_RENDER_STACK,["AURA_GROUND","AURA_BACK","BACK","CHAR_BASE","OUTFIT","HAIR","FACE","HEADWEAR","PATH_MARK"]);
 const l=layers.find(x=>x.slot==="HEADWEAR")!;
 assert.equal(l.itemId,hat.itemId);assert.equal(l.x,162);assert.equal(l.y,153.60000000000002);assert.equal(l.scale,.4);assert.equal(l.rotation,5);
 assert.equal(layers.find(x=>x.slot==="CHAR_BASE")!.opacity,.35);
});
test("extra catalog offer is never painted until Wearing version actually changes",()=>{
 const old=projectGiftWearing(wearing,media)!;
 assert(!old.some(l=>l.itemId===newHat.itemId));
 const next=projectGiftWearing({...wearing,version:5,slots:{...wearing.slots,HEADWEAR:newHat.itemId}},media)!;
 assert.deepEqual(next.filter(l=>l.slot!=="HEADWEAR"),old.filter(l=>l.slot!=="HEADWEAR"));
 assert.equal(next.find(l=>l.slot==="HEADWEAR")!.itemId,newHat.itemId);
 assert(!next.some(l=>l.itemId===hat.itemId));
});
test("missing media, duplicate IDs, unready base, wrong slot and malformed calibration deny",()=>{
 assert.equal(projectGiftWearing(null,media),null);
 assert.equal(projectGiftWearing({...wearing,slots:{...wearing.slots,HAIR:null}},media),null);
 assert.equal(projectGiftWearing(wearing,{...media,items:media.items.filter(i=>i.itemId!==hat.itemId)}),null);
 assert.equal(projectGiftWearing(wearing,{...media,items:[...media.items,hat]}),null);
 assert.equal(projectGiftWearing(wearing,{...media,items:media.items.map(i=>i.itemId===hat.itemId?{...i,slot:"FACE"}:i)}),null);
 assert.equal(projectGiftWearing(wearing,{...media,items:media.items.map(i=>i.itemId===hat.itemId?{...i,scale:0}:i)}),null);
});
test("renderer only consumes exact Wearing projection and embedded media",()=>{
 const s=readFileSync("app/components/tos-vnext/StudentHouseWearingSprite.tsx","utf8");
 assert.match(s,/projectGiftWearing\(wearing,media\)/);
 assert.match(s,/wearingVersion:wearing.version/);
 assert.doesNotMatch(s,/giftReceipt|selectedItem|fetch\(|localStorage|sessionStorage|https?:\/\//);
});

test("headwear keeps front and rear on the same calibrated layer",()=>{
 const parts={front:{...image,bytesBase64:"Ag=="},back:{...image,bytesBase64:"Aw=="}};
 const layers=projectGiftWearing(wearing,{...media,items:media.items.map(i=>i===hat?{...i,parts}:i)});
 const head=layers?.find(i=>i.slot==="HEADWEAR");
 assert.equal(head?.src,"data:image/png;base64,Ag==");
 assert.equal(head?.rearHeadwearSrc,"data:image/png;base64,Aw==");
});
