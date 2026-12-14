import test from "node:test";
import assert from "node:assert/strict";
import {createRuntimeGiftController,type RuntimeGiftReader} from "./pap2768-student-house-runtime-controller";
import {giftIntent} from "./pap2768-student-house-gift";
import type {GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const a:GiftRuntimeReviewAdmission={environment:"staging",actorId:id(1),centerId:id(2),fixtureStudentProfileId:id(3),visitId:id(4),authorizedCenterIds:[id(2)],canChoose:true};
const scope={centerId:a.centerId,authorizedCenterIds:a.authorizedCenterIds,canChoose:true};
const item={itemId:id(5),displayName:"QA item",image:{mimeType:"image/png",bytesBase64:"AAAA"}};
const visit={id:id(4),studentProfileId:id(3),displayName:"QA learner",checkedInAt:"2026-12-14T03:00:00Z",checkedOutAt:null,version:1};
const projection={data:{centerId:id(2),visitId:id(4),policyRef:"tvp2-house-ambient-"+id(2),items:[item]}};
const open={visit,projection};
const closed={visit:{...visit,checkedOutAt:"2026-12-14T04:00:00Z",version:2},projection:null};
const intent=(c:ReturnType<typeof createRuntimeGiftController>)=>giftIntent(c.getTurn(),scope,"SELECT",item.itemId)!;
test("native adapter publishes only fresh authorized input; selection resolves automatically",async()=>{
 let reads=0;const c=createRuntimeGiftController(a,async()=>{reads++;return open;});
 const statuses:string[]=[];const unsub=c.subscribe(()=>statuses.push(c.getSnapshot().turn?.status??"NONE"));
 assert.equal(c.getTurn(),null);await c.refresh();assert.equal(c.getTurn()?.status,"OPEN");
 await c.submit(intent(c));assert.equal(c.getTurn()?.status,"GRANTED");assert.equal(reads,2);
 assert.ok(statuses.includes("GRANTED"));unsub();c.dispose();
});
test("duplicate submission and repeat grant rejected",async()=>{
 const c=createRuntimeGiftController(a,async()=>open);await c.refresh();const i=intent(c);
 const first=c.submit(i);await assert.rejects(c.submit(i));await first;
 await c.refresh();await assert.rejects(c.submit(i));assert.equal(c.getTurn()?.status,"GRANTED");
});
test("checkout at command boundary wins and suppresses late confirmation",async()=>{
 let reads=0;const c=createRuntimeGiftController(a,async()=>++reads===1?open:closed);
 await c.refresh();await assert.rejects(c.submit(intent(c)));
 assert.equal(c.getSnapshot().closed,true);assert.equal(c.getTurn(),null);
});
test("read denial at command boundary hides stale offers, no fake confirmation",async()=>{
 let reads=0;const c=createRuntimeGiftController(a,async()=>{if(++reads===2)throw Error("denied");return open;});
 await c.refresh();const i=intent(c);await assert.rejects(c.submit(i));assert.equal(c.getTurn(),null);
 await c.refresh();assert.equal(c.getTurn()?.status,"OPEN");await c.submit(intent(c));assert.equal(c.getTurn()?.status,"GRANTED");
});
test("read change invalidates stale choice",async()=>{
 let reads=0;const c=createRuntimeGiftController(a,async()=>++reads===1?open:{visit,projection:{data:{...projection.data,items:[]}}});
 await c.refresh();await assert.rejects(c.submit(intent(c)));assert.equal(c.getTurn()?.items.length,0);assert.equal(c.getTurn()?.status,"OPEN");
});
test("dispose aborts and rejects a late result",async()=>{
 let finish:(value:typeof open)=>void=()=>{};let reads=0;let observed:AbortSignal|undefined;
 const reader:RuntimeGiftReader=async(signal)=>{observed=signal;if(++reads===1)return open;return new Promise<typeof open>(resolve=>{finish=resolve;});};
 const c=createRuntimeGiftController(a,reader);await c.refresh();const p=c.submit(intent(c));c.dispose();finish(open);
 await assert.rejects(p);assert.equal(observed?.aborted,true);assert.equal(c.getTurn(),null);
});
