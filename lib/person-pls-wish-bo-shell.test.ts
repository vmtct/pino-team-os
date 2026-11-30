import test from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {parsePersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {BoPersonWishReadOnlyDetail,BoWishEventView} from "../app/bo/pinoria-wish/BoWishEventDetail";
import {readFileSync} from "node:fs";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const at="2026-11-30T00:00:00.000Z";
const detail=parsePersonWishBoDetail({eventId:id(1),personId:id(2),selfId:id(3),centerId:id(4),actorUserId:id(5),sourceType:"TIMEKEEPING_SESSION",sourceId:id(6),createdAt:at,count:1,unitCost:10,spent:10,balanceBefore:20,balanceAfter:10,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA Person",personGender:null,centerName:"QA Center",actorName:null,reversedByName:null,policyName:"Policy",bannerName:"Banner",outcomes:[{ordinal:1,item_id:id(10),item_revision:1,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:"QA Reward",provenance:"WISH_DRAW"}]},{centerId:id(4)},id(1));
test("native read-only detail uses existing DSA DetailFrame and exact source, no write action",()=>{
 const html=renderToStaticMarkup(createElement(BoPersonWishReadOnlyDetail,{event:detail,detailTab:"overview",onDetailTab:()=>{},onBack:()=>{}}));
 assert.match(html,/data-tdd-shell="detail"/);assert.match(html,/QA Person/);assert.match(html,/TIMEKEEPING_SESSION/);assert.ok(html.includes(id(2)));assert.ok(html.includes(id(6)));assert.doesNotMatch(html,/Visit ID|Invalidate Wish Event|Confirm Invalidate/);
});
test("native item and history tabs show committed data only",()=>{
 for(const tab of ["items","history"] as const){
  const html=renderToStaticMarkup(createElement(BoPersonWishReadOnlyDetail,{event:detail,detailTab:tab,onDetailTab:()=>{},onBack:()=>{}}));
  assert.match(html,tab==="items"?/QA Reward/:/COMMITTED/);assert.doesNotMatch(html,/Invalidate Wish Event/);
 }
});
test("native drawer reuses existing View and catalog has one explicit mode, no native mutation adapter",()=>{
 const html=renderToStaticMarkup(createElement(BoWishEventView,{event:detail,onClose:()=>{},onDetail:()=>{}}));
 assert.match(html,/QA Person/);assert.match(html,/Full Detail/);
 const catalog=readFileSync(new URL("../app/bo/pinoria-wish/BoWishEventCatalog.tsx",import.meta.url),"utf8");
 assert.match(catalog,/mode\?:"LEGACY"/);assert.match(catalog,/mode:"PERSON";invalidate\?:never;loadRewardPreview\?:never/);
 assert.match(catalog,/mode==="PERSON"\?parsePersonWishBoPage/);
 assert.match(catalog,/mode==="PERSON"\?parsePersonWishBoDetail/);
 assert.equal((catalog.match(/<BoDataTable module=/g)??[]).length,1);
});
