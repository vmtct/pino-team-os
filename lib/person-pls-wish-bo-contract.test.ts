import test from "node:test";
import assert from "node:assert/strict";
import {parsePersonWishBoEvent,parsePersonWishBoPage,parsePersonWishBoDetail,confirmPersonWishBoReversal} from "./person-pls-wish-bo-contract";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const at="2026-11-30T00:00:00.000Z";
const event={eventId:id(1),personId:id(2),selfId:id(3),centerId:id(4),actorUserId:id(5),sourceType:"STUDENT_VISIT",sourceId:id(6),createdAt:at,count:2,unitCost:10,spent:20,balanceBefore:100,balanceAfter:80,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA Person",personGender:null,centerName:"QA Center",actorName:null,reversedByName:null,policyName:"Policy",bannerName:"Banner"};
const scope={centerId:id(4),personId:id(2)};
const one={ordinal:1,item_id:id(10),item_revision:1,rarity:5,duplicate:0,grant_event_id:id(11),before4:2,before5:3,before_featured:0,after4:0,after5:0,after_featured:0,itemName:"QA Item",provenance:"WISH_DRAW"};
const two={...one,ordinal:2,duplicate:1,grant_event_id:null,provenance:null,before4:0,before5:0};
const detail={...event,outcomes:[one,two]};
const reversed={...detail,status:"INVALIDATED",refundEventId:id(13),reversalDelta:20,reversedAt:"2026-11-30T00:01:00.000Z",reversedBy:id(12),reversalReason:"QA correction"};
const receipt={eventId:id(1),refundEventId:id(13),refund:20,reason:"QA correction",balanceBefore:-30,balanceAfter:-10,replayed:true};
test("Person and explicit Student/Staff source identities remain distinct",()=>{
 for(const sourceType of ["STUDENT_VISIT","TIMEKEEPING_SESSION"]){const e=parsePersonWishBoEvent({...event,sourceType},scope);assert.equal(e.personId,id(2));assert.equal(e.sourceType,sourceType);assert.equal(e.sourceId,id(6));}
 for(const bad of [{...event,personId:id(99)},{...event,centerId:id(99)},{...event,sourceType:"GUEST_VISIT"},{...event,sourceId:"bad"},{...event,learnerId:id(2)},{...event,visitId:id(6)},{...event,spent:21},{...event,balanceAfter:-1},{...event,status:"INVALIDATED"},{...event,refundEventId:id(13)}])assert.throws(()=>parsePersonWishBoEvent(bad,scope));
});
test("native list is bounded, unique and exact descending scope",()=>{
 const newer={...event,eventId:id(20)};
 assert.equal(parsePersonWishBoPage([newer,event],scope,2).length,2);
 for(const rows of [[event,newer],[event,event],[{...event,personId:id(9)},{...event}]])assert.throws(()=>parsePersonWishBoPage(rows,scope,2));
 assert.throws(()=>parsePersonWishBoPage([newer],scope,1,{createdAt:at,eventId:id(1)}));
 assert.throws(()=>parsePersonWishBoPage([],{centerId:"bad"},1));
 assert.throws(()=>parsePersonWishBoPage([],scope,101));
});
test("detail preserves exact outcome order, grants, provenance and pity continuity",()=>{
 const valid={...detail,outcomes:[{...one,before4:2,before5:3},two]};
 const r=parsePersonWishBoDetail(valid,scope,id(1));assert.equal(r.outcomes[1]?.grantEventId,null);
 for(const outcomes of [[two,one],[{...one,before4:3,before5:2},two],[valid.outcomes[0],{...two,before4:1}],[valid.outcomes[0],{...two,provenance:"WISH_DRAW"}],[valid.outcomes[0],{...two,duplicate:0,grant_event_id:id(11),provenance:"WISH_DRAW"}]])assert.throws(()=>parsePersonWishBoDetail({...valid,outcomes},scope,id(1)));
 assert.throws(()=>parsePersonWishBoDetail({...valid,highestRarity:4},scope,id(1)));
});
test("reversal verifies signed net, exact refund event, actor and immutable original source",()=>{
 const valid={...detail,outcomes:[{...one,before4:2,before5:3},two]},original=parsePersonWishBoDetail(valid,scope,id(1)),readback={...reversed,outcomes:valid.outcomes};
 const expectScope={actorId:id(12),reason:"QA correction"};
 const result=confirmPersonWishBoReversal({receipt,readback},original,expectScope);assert.equal(result.receipt.balanceAfter,-10);assert.equal(result.readback.refundEventId,id(13));
 for(const bad of [{...receipt,refund:19},{...receipt,refundEventId:id(99)},{...receipt,balanceAfter:0},{...receipt,balanceBefore:Number.MAX_SAFE_INTEGER,balanceAfter:Number.MAX_SAFE_INTEGER+1},{...receipt,replayed:"true"}])assert.throws(()=>confirmPersonWishBoReversal({receipt:bad,readback},original,expectScope));
 for(const bad of [{...readback,sourceType:"TIMEKEEPING_SESSION"},{...readback,sourceId:id(99)},{...readback,reversedBy:id(99)},{...readback,reversalDelta:19},{...readback,outcomes:[{...valid.outcomes[0],before4:1},two]}])assert.throws(()=>confirmPersonWishBoReversal({receipt,readback:bad},original,expectScope));
});
