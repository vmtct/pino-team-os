import {test} from "node:test";
import assert from "node:assert/strict";
import {giftSubject,resolveStickyGiftHint,STICKY_GIFT_TTL_MS} from "./pap2768-center-gift";

const learner=(id:string)=>({actorType:"LEARNER" as const,pinoriaSelfId:id,experience:null,
 sources:[{actorType:"LEARNER" as const,sourceType:"STUDENT_VISIT" as const,sourceId:"v"+id,openedAt:"2026-12-23T10:00:00Z"}]});
const a=learner("a"),b=learner("b");
const arrival={kind:"arrival",pinoriaSelfId:"b",sourceType:"STUDENT_VISIT",sourceId:"vb"} as const;
test("one learner is visible and two require selection",()=>{
 assert.equal(giftSubject([a],null,null)?.visitId,"va");
 assert.equal(giftSubject([a,b],null,null),null);
 assert.equal(giftSubject([a,b],null,"vb")?.selfId,"b");
});
test("arrival wins over an earlier selection, departure and stale visits are suppressed",()=>{
 assert.equal(giftSubject([a,b],arrival,"va")?.visitId,"vb");
 assert.equal(giftSubject([a,b],{...arrival,kind:"departure"},"va"),null);
 assert.equal(giftSubject([a],null,"vb"),null);
 assert.equal(giftSubject([a,b],{...arrival,pinoriaSelfId:"a"},null),null);
});
test("ambiguous and non-learner sources cannot authorize display",()=>{
 assert.equal(giftSubject([a,a],null,"va"),null);
 assert.equal(giftSubject([{...a,sources:[...a.sources,...b.sources]}],null,"va"),null);
 assert.equal(giftSubject([{...a,actorType:"STAFF"}],null,"va"),null);
});

test("Staff session requires matching presence and retires on checkout",()=>{
 const staff={...a,actorType:"STAFF" as const,sources:[{...a.sources[0],actorType:"STAFF" as const,sourceType:"TIMEKEEPING_SESSION" as const}]};
 assert.equal(giftSubject([staff,b],null,"va")?.selfId,"a");
 assert.equal(giftSubject([b],null,"va"),null);
 assert.equal(giftSubject([staff],{...arrival,pinoriaSelfId:"a",sourceId:"va"},null),null);
});

test("sticky gift hint keeps latest arrival selectable across devices after scene ends",()=>{
 const t0=1_000_000;
 const created=resolveStickyGiftHint(null,"center-1",[a,b],arrival,t0);
 assert.deepEqual(created,{center:"center-1",visit:"vb",selfId:"b",sourceType:"STUDENT_VISIT",expiresAt:t0+STICKY_GIFT_TTL_MS});
 const retained=resolveStickyGiftHint(created,"center-1",[a,b],null,t0+15_000);
 assert.equal(retained?.visit,"vb");
 assert.equal(giftSubject([a,b],null,retained?.visit??null)?.visitId,"vb");
});

test("sticky gift hint clears on departure of same visit, absence, center change, or TTL expiry",()=>{
 const t0=1_000_000;
 const created=resolveStickyGiftHint(null,"center-1",[a,b],arrival,t0);
 assert.equal(resolveStickyGiftHint(created,"center-1",[a,b],{kind:"departure",pinoriaSelfId:"a",sourceType:"STUDENT_VISIT",sourceId:"va"},t0+5_000)?.visit,"vb");
 assert.equal(resolveStickyGiftHint(created,"center-1",[a,b],{...arrival,kind:"departure"},t0+5_000),null);
 assert.equal(resolveStickyGiftHint(created,"center-1",[a],null,t0+5_000),null);
 assert.equal(resolveStickyGiftHint(created,"center-2",[a,b],null,t0+5_000),null);
 assert.equal(resolveStickyGiftHint(created,"center-1",[a,b],null,t0+STICKY_GIFT_TTL_MS),null);
});
