import test from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {parsePersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {BoPersonWishReadOnlyDetail,BoWishEventDetail,BoWishEventView} from "../app/bo/pinoria-wish/BoWishEventDetail";
import {readFileSync} from "node:fs";
import {parseBoWishDetail} from "./pls-wish-bo-contract";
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
 assert.match(catalog,/loadNativeRewardPreview\?:BoPersonWishRewardSource/);
 assert.match(catalog,/r\?\.reward&&!nativePreviewAvailable/);
 assert.match(catalog,/mode==="PERSON"\?parsePersonWishBoPage/);
 assert.match(catalog,/mode==="PERSON"\?parsePersonWishBoDetail/);
 assert.equal((catalog.match(/<BoDataTable module=/g)??[]).length,1);
});
test("native pinned reward detail reuses readonly renderer only with explicit read capability",()=>{
 let calls=0;const load=async()=>{calls++;throw Error("not executed on render");};
 const base={event:detail,detailTab:"items" as const,onDetailTab:()=>{},onBack:()=>{},rewardRoute:{ordinal:1,itemId:id(10),revision:1}};
 const html=renderToStaticMarkup(createElement(BoPersonWishReadOnlyDetail,{...base,loadNativeRewardPreview:load}));
 assert.match(html,/data-tdd-shell="detail"/);assert.match(html,/QA Reward/);assert.match(html,/Xem \u1ea3nh Item/);assert.ok(html.includes(id(10)));assert.doesNotMatch(html,/Invalidate Wish Event/);
 for(const props of [base,{...base,loadNativeRewardPreview:load,rewardRoute:{...base.rewardRoute,ordinal:2}},{...base,loadNativeRewardPreview:load,rewardRoute:{...base.rewardRoute,revision:2}},{...base,loadNativeRewardPreview:load,rewardRoute:{...base.rewardRoute,itemId:id(99)}},{...base,loadNativeRewardPreview:load,detailTab:"overview" as const}]){
  const denied=renderToStaticMarkup(createElement(BoPersonWishReadOnlyDetail,props));assert.match(denied,/role="alert"/);assert.match(denied,/Quay l\u1ea1i Wish Event/);assert.doesNotMatch(denied,/QA Reward|Xem \u1ea3nh Item/);
 }
 const ordinary=renderToStaticMarkup(createElement(BoPersonWishReadOnlyDetail,{...base,rewardRoute:null}));assert.match(ordinary,/QA Reward/);assert.doesNotMatch(ordinary,/role="alert"|Xem \u1ea3nh Item/);
 assert.equal(calls,0);
});
test("native preview state is discarded on capability removal and does not block other tabs",()=>{
 const source=readFileSync(new URL("../app/bo/pinoria-wish/BoWishEventDetail.tsx",import.meta.url),"utf8");
 assert.match(source,/props\.event\.centerId\+":"\+props\.event\.eventId\+":"\+\(props\.loadNativeRewardPreview\?"preview":"readonly"\)/);
 assert.match(source,/const reward=loadNativeRewardPreview&&detailTab==="items"\?/);
});

const event={eventId:id(1),learnerId:id(2),selfId:id(3),centerId:id(4),actorUserId:id(5),visitId:id(6),createdAt:"2026-11-17T00:00:00.000Z",count:2,unitCost:10,spent:20,balanceBefore:100,balanceAfter:80,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"default",highestRarity:5,status:"COMMITTED",reversedAt:null,reversedBy:null,reversalReason:null,learnerName:"QA",learnerGender:null,centerName:"QA Center",actorName:null,reversedByName:null,policyName:"Policy",bannerName:"Banner"};
const first={ordinal:1,item_id:id(10),item_revision:1,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:"QA Item",provenance:"WISH_DRAW"};
const second={...first,ordinal:2,duplicate:1,grant_event_id:null,provenance:null};
const legacyWire={...event,outcomes:[first,second]};
test("both economy modes share the registered business tabs and selected panel",()=>{
 const legacy=parseBoWishDetail(legacyWire,id(4),id(1));
 for(const tab of ["overview","items","history"] as const){
  const common={detailTab:tab,onDetailTab:()=>{},onBack:()=>{}};
  const nativeHtml=renderToStaticMarkup(createElement(BoPersonWishReadOnlyDetail,{...common,event:detail}));
  const legacyHtml=renderToStaticMarkup(createElement(BoWishEventDetail,{...common,event:legacy,onVerified:()=>{},onReload:()=>{}}));
  for(const html of [nativeHtml,legacyHtml]){
   assert.equal((html.match(/role="tab"/g)??[]).length,3);
   assert.equal((html.match(/role="tabpanel"/g)??[]).length,1);
   assert.equal((html.match(/aria-selected="true"/g)??[]).length,1);
   assert.match(html,/T\u1ed5ng quan/);assert.match(html,/>Item</);assert.match(html,/L\u1ecbch s\u1eed/);
  }
 }
});
