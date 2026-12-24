import {test} from "node:test";
import assert from "node:assert/strict";
import {giftSubject} from "./pap2768-center-gift";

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
