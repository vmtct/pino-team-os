import test from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {parsePersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {prepareNativeWishAttempt} from "./person-pls-wish-bo-action-contract";
import {BoPersonWishInvalidateCandidate,BoPersonWishInvalidateView} from "../app/bo/pinoria-wish/BoPersonWishInvalidateCandidate";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(4),event=id(1),actor=id(12),reason="QA correction",scope={actorId:actor,centerId:center,mode:"PERSON",epoch:3} as const;
const wire={eventId:event,personId:id(2),selfId:id(3),centerId:center,actorUserId:id(5),sourceType:"TIMEKEEPING_SESSION",sourceId:id(6),createdAt:"2026-11-30T00:00:00.000Z",count:1,unitCost:10,spent:10,balanceBefore:20,balanceAfter:10,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA Person",personGender:null,centerName:null,actorName:null,reversedByName:null,policyName:null,bannerName:null,outcomes:[{ordinal:1,item_id:id(10),item_revision:2,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:"QA Item",provenance:"WISH_DRAW"}]};
const parse=(extra:Record<string,unknown>={})=>parsePersonWishBoDetail({...wire,...extra},{centerId:center},event);
const original=parse(),pending=prepareNativeWishAttempt(scope,original,reason,id(20),undefined);
const noop=()=>{};
const props={event:original,open:true,checking:false,busy:false,reason,pending:null,error:"",blocked:false,onOpen:noop,onClose:noop,onReason:noop,onExecute:noop,onReload:noop};
test("unadmitted candidate does not expose a write action",()=>{
 assert.equal(renderToStaticMarkup(createElement(BoPersonWishInvalidateCandidate,{event:original,scopeKey:"qa",nonce:()=>id(20),onVerified:noop,onReload:noop})),"");
});
test("fresh confirmation uses existing DSA drawer and exact committed impact",()=>{
 const html=renderToStaticMarkup(createElement(BoPersonWishInvalidateView,props));
 assert.match(html,/data-tdd-shell="drawer"/);assert.match(html,/Invalidate Wish Event/);assert.match(html,/10 PLS/);assert.match(html,/1 Item grant/);assert.match(html,/QA correction/);
});
test("pending recovery has one immutable reason and no fresh confirmation",()=>{
 const html=renderToStaticMarkup(createElement(BoPersonWishInvalidateView,{...props,pending,error:"unresolved"}));
 assert.match(html,/QA correction/);assert.match(html,/textarea[^>]*disabled/);assert.match(html,/unresolved/);assert.doesNotMatch(html,/X\u00e1c nh\u1eadn Invalidate/);
});
test("unresolved state cannot confirm while checking or blocked",()=>{
 for(const state of [{checking:true},{blocked:true},{busy:true}]){
  const html=renderToStaticMarkup(createElement(BoPersonWishInvalidateView,{...props,...state}));
  assert.match(html,/class="primary-btn" disabled=""/);
 }
});
