import test from "node:test";
import assert from "node:assert/strict";
import {parsePersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {personWishEventModule,personWishOutcomeModule,personWishEventRow,personWishOutcomeRows,personWishDetailProperties,personWishHistory} from "../app/bo/pinoria-wish/person-wish-event-view";
import {wishEventModule,wishOutcomeModule} from "../app/bo/pinoria-wish/wish-event-view";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const at="2026-11-30T00:00:00.000Z";
const base={eventId:id(1),personId:id(2),selfId:id(3),centerId:id(4),actorUserId:id(5),sourceType:"TIMEKEEPING_SESSION",sourceId:id(6),createdAt:at,count:1,unitCost:10,spent:10,balanceBefore:20,balanceAfter:10,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA Person",personGender:null,centerName:"QA Center",actorName:null,reversedByName:null,policyName:"Policy",bannerName:"Banner",outcomes:[{ordinal:1,item_id:id(10),item_revision:1,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:null,provenance:"WISH_DRAW"}]};
const read=(overrides:Record<string,unknown>={})=>parsePersonWishBoDetail({...base,...overrides},{centerId:id(4),personId:id(2)},id(1));
test("reuses established read-only table columns and exact widths",()=>{
 assert.deepEqual(personWishEventModule.fields.map(({key,w,type})=>({key,w,type})),wishEventModule.fields.map(({key,w,type})=>({key,w,type})));
 assert.equal(personWishEventModule.fields[0]?.label,"Person");
 assert.notEqual(wishEventModule.fields[0]?.label,"Person");
 assert.ok(personWishEventModule.fields.every(f=>f.readonly));
 assert.equal(personWishOutcomeModule,wishOutcomeModule);
});
test("Person and explicit Student or Staff source are detail-only lineage, never learner aliases",()=>{
 for(const sourceType of ["STUDENT_VISIT","TIMEKEEPING_SESSION"]){
  const e=read({sourceType}),row=personWishEventRow(e),props=Object.fromEntries(personWishDetailProperties(e).map(p=>[p.label,p.value]));
  assert.equal(row.id,id(1));assert.equal(row.name,"QA Person");assert.equal(row.actor,null);
  assert.equal(props["Person ID"],id(2));assert.equal(props["Source type"],sourceType);assert.equal(props["Source ID"],id(6));assert.equal(props["Self ID"],id(3));
  assert.equal(Object.hasOwn(row,"learnerId"),false);assert.equal(Object.hasOwn(props,"Visit ID"),false);
  assert.equal(personWishOutcomeRows(e)[0]?.grantEventId,id(11));
 }
});
test("unknown labels and duplicate grants remain honest",()=>{
 const e=read({personName:null,actorName:null,outcomes:[{...base.outcomes[0],duplicate:1,grant_event_id:null,provenance:null}]});
 assert.equal(personWishEventRow(e).name,"\u2014");
 assert.equal(personWishEventRow(e).actor,null);
 const o=personWishOutcomeRows(e)[0];
 assert.equal(o?.name,"\u2014");assert.equal(o?.grantEventId,null);assert.equal(o?.provenance,null);
});
test("history shows only committed draw and actual immutable refund",()=>{
 assert.equal(personWishHistory(read()).length,2);
 const e=read({status:"INVALIDATED",refundEventId:id(13),reversalDelta:10,reversedAt:"2026-11-30T00:01:00.000Z",reversedBy:id(12),reversalReason:"QA correction"});
 const rows=Object.fromEntries(personWishHistory(e).map(p=>[p.label,p.value]));
 assert.equal(rows["Refund Event ID"],id(13));assert.equal(rows["Ho\u00e0n PLS"],10);assert.equal(rows["L\u00fd do"],"QA correction");
 assert.equal(rows["Last Modified by (User)"],null);assert.equal(personWishEventRow(e).spent,10);
 assert.equal(personWishEventRow(e).reversedAt,"2026-11-30T00:01:00.000Z");
});
