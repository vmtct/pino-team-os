import test from "node:test";
import assert from "node:assert/strict";
import {createNativeAsyncGiftController,type NativeAsyncReviewPort,type NativeAsyncReadSnapshot} from "./pap2768-student-house-native-async-controller";
import {GIFT_WEAR_SLOTS,type GiftWearSlot,type PublishedGiftItem} from "./pap2768-student-house-async-review";
import {giftIntent} from "./pap2768-student-house-gift";
import type {RuntimeAsyncGiftSeed} from "./pap2768-student-house-runtime-async";
import type {GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import type {RuntimeGiftRead} from "./pap2768-student-house-runtime-read";
import type {WearingMedia} from "./pap2768-student-house-wearing-projection";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const image={mimeType:"image/png" as const,bytesBase64:"AAAA"};
const item:PublishedGiftItem={itemId:id(5),displayName:"Unit-test wings",revision:5,status:"PUBLISHED",checkInItem:true,type:"ACCESSORY",slot:"BACK",image,positionX:0,positionY:0,scale:1,rotationDegrees:null};
const worn:WearingMedia[]=(["HAIR","FACE","OUTFIT"] as const).map((slot,i)=>({itemId:id(20+i),slot,revision:3,status:"PUBLISHED",image,positionX:0,positionY:0,scale:1,rotationDegrees:null}));
const slots=Object.fromEntries(GIFT_WEAR_SLOTS.map(s=>[s,worn.find(i=>i.slot===s)?.itemId??null])) as Record<GiftWearSlot,string|null>;
const a:GiftRuntimeReviewAdmission={environment:"staging",actorId:id(1),centerId:id(2),fixtureStudentProfileId:id(3),visitId:id(4),authorizedCenterIds:[id(2)],canChoose:true};
const seed:RuntimeAsyncGiftSeed={actorId:a.actorId,centerId:a.centerId,visitId:a.visitId,studentProfileId:a.fixtureStudentProfileId,catalog:[item],owned:worn.map(i=>i.itemId),wearing:{selfId:id(6),version:1,slots},media:{base:image,items:[...worn,item]}};
const data={centerId:a.centerId,visitId:a.visitId,policyRef:"tvp2-house-ambient-"+a.centerId,items:[{itemId:item.itemId,displayName:item.displayName,image}]};
const read:RuntimeGiftRead={visit:{id:a.visitId,studentProfileId:a.fixtureStudentProfileId,displayName:"QA unit learner",checkedInAt:"2026-12-14T03:00:00.000Z",checkedOutAt:null,version:1},projection:{data}};
const open:NativeAsyncReadSnapshot={admission:a,read,seed};
const closed:NativeAsyncReadSnapshot={admission:a,read:{visit:{...read.visit,checkedOutAt:"2026-12-14T04:00:00.000Z",version:2},projection:null},seed:null};
const scope={centerId:a.centerId,authorizedCenterIds:[a.centerId],canChoose:true};
const port=(r:NativeAsyncReviewPort["read"]=async()=>open,m:NativeAsyncReviewPort["simulateAdmission"]=async()=>true):NativeAsyncReviewPort=>({kind:"STAGING_SIMULATED_REVIEW",read:r,simulateAdmission:m});
type C=ReturnType<typeof createNativeAsyncGiftController>;
const intent=(c:C,skip=false)=>giftIntent(c.getTurn(),scope,skip?"SKIP":"SELECT",skip?null:item.itemId)!;
async function ready(p=port()){const c=createNativeAsyncGiftController(a,p);await c.refresh();c.advanceScene();assert.ok(c.getTurn());return c;}
function deferred<T>(){let resolve!:(v:T)=>void;const promise=new Promise<T>(r=>resolve=r);return {promise,resolve};}
test("fresh read at both admission boundaries; acceptance and worker commit are separate",async()=>{
 let reads=0,calls=0;const c=await ready(port(async()=>{reads++;return open},async()=>{calls++;return true}));
 await c.submit(intent(c));assert.equal(reads,3);assert.equal(calls,1);assert.equal(c.getTurn(),null);
 const s=c.getSnapshot().binding!.review;assert.equal(s.phase,"AMBIENT");assert.equal(s.job?.status,"ACCEPTED");assert.deepEqual(s.wearing,seed.wearing);
 c.settleReviewWorker(s.sequence,true);assert.equal(c.getSnapshot().binding?.review.wearing.slots.BACK,item.itemId);assert.equal(c.getSnapshot().binding?.review.wearing.version,2);
 c.dispose();assert.equal(c.getSnapshot().binding,null);
});
test("one command, duplicate submission and repeated worker completion cannot duplicate ownership",async()=>{
 const go=deferred<boolean>(),started=deferred<boolean>();let calls=0;
 const c=await ready(port(async()=>open,async()=>{calls++;started.resolve(true);return go.promise}));
 const i=intent(c);const first=c.submit(i);await started.promise;
 await assert.rejects(c.submit(i));go.resolve(true);await first;
 const s=c.getSnapshot().binding!.review;c.settleReviewWorker(s.sequence,true);const before=c.getSnapshot().binding!.review;
 c.settleReviewWorker(s.sequence,true);assert.equal(c.getSnapshot().binding!.review,before);assert.equal(calls,1);await assert.rejects(c.submit(i));
 c.dispose();
});
test("checkout during simulated enqueue wins without granting",async()=>{
 let current=open;const go=deferred<boolean>(),started=deferred<boolean>();
 const c=await ready(port(async()=>current,async()=>{started.resolve(true);return go.promise}));
 const work=c.submit(intent(c));await started.promise;current=closed;await c.refresh();go.resolve(true);await assert.rejects(work);
 const s=c.getSnapshot();assert.equal(s.closed,true);assert.equal(s.binding?.review.job,null);assert.deepEqual(s.binding?.review.wearing,seed.wearing);assert.equal(c.getTurn(),null);
 c.dispose();
});
test("read loss after simulation reply cancels pending and cannot false-accept",async()=>{
 let reads=0;const c=await ready(port(async()=>++reads===3?null:open));
 await assert.rejects(c.submit(intent(c)));assert.equal(c.getTurn(),null);assert.equal(c.getSnapshot().binding?.review.job,null);
 await c.refresh();assert.ok(c.getTurn());c.dispose();
});
test("rejected enqueue and thrown simulation errors permit legitimate retry",async()=>{
 let count=0;const c=await ready(port(async()=>open,async()=>{count++;if(count===1)throw Error("test simulated failure");return count>2;}));
 await assert.rejects(c.submit(intent(c)));assert.ok(c.getTurn());await assert.rejects(c.submit(intent(c)));assert.ok(c.getTurn());await c.submit(intent(c));
 assert.equal(c.getSnapshot().binding?.review.job?.status,"ACCEPTED");c.dispose();
});
test("skip has no worker, grant, or Wearing mutation",async()=>{
 const c=await ready();await c.submit(intent(c,true));const s=c.getSnapshot().binding!.review;assert.equal(s.skipped,true);assert.equal(s.job,null);assert.deepEqual(s.wearing,seed.wearing);c.settleReviewWorker(s.sequence,true);assert.equal(c.getSnapshot().binding!.review,s);c.dispose();
});
test("dispose aborts outstanding simulation and erases state; late replies cannot publish",async()=>{
 const go=deferred<boolean>(),started=deferred<boolean>();let signal:AbortSignal|undefined;
 const c=await ready(port(async()=>open,async(_,s)=>{signal=s;started.resolve(true);return go.promise}));
 const p=c.submit(intent(c));await started.promise;c.dispose();go.resolve(true);await assert.rejects(p);assert.equal(signal?.aborted,true);assert.equal(c.getSnapshot().binding,null);assert.equal(c.getTurn(),null);
});
test("refresh coalesces concurrent reads; unavailable data is hidden; no access elevation",async()=>{
 const result=deferred<NativeAsyncReadSnapshot>();let reads=0;
 const c=createNativeAsyncGiftController(a,port(async()=>{reads++;return result.promise}));
 const x=c.refresh(),y=c.refresh();result.resolve({...open,admission:{...a,canChoose:false}});await Promise.all([x,y]);assert.equal(reads,1);assert.equal(c.getTurn(),null);assert.equal(c.getSnapshot().readable,false);
 c.dispose();assert.throws(()=>createNativeAsyncGiftController({...a,canChoose:false},port()));
});
