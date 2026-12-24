import test from "node:test";
import assert from "node:assert/strict";
import {finishGiftScene,GIFT_GRACE_MS,LIVE_GIFT_GRACE_MS,waitForWelcomeFrame,welcomeExit} from "./pap2973-welcome";

test("canonical Welcome cannot spend its performance window on a missing frame",()=>{
 for(const phase of ["performance","handoff"]){
  assert.equal(waitForWelcomeFrame(true,true,phase,false),true);
  assert.equal(waitForWelcomeFrame(true,true,phase,true),false);
 }
});

test("departure, noncanonical displays and a running Gift do not wait for a Welcome frame",()=>{
 assert.equal(waitForWelcomeFrame(true,false,"performance",false),false);
 assert.equal(waitForWelcomeFrame(false,true,"performance",false),false);
 assert.equal(waitForWelcomeFrame(true,true,"dressing",false),false);
});

test("a ready choice enters dressing immediately without a House handoff",()=>{
 assert.equal(welcomeExit("ready",0),"dressing");
 assert.equal(welcomeExit("pending",0),"wait");
 assert.equal(welcomeExit("pending",GIFT_GRACE_MS-1),"wait");
 assert.equal(welcomeExit("ready",GIFT_GRACE_MS),"dressing");
});

test("unavailable, skipped, settled or empty offers do not block the queue",()=>{
 assert.equal(welcomeExit("pending",GIFT_GRACE_MS),"handoff");
 assert.equal(welcomeExit("resolved",0),"handoff");
 assert.equal(welcomeExit("empty",0),"handoff");
});

test("live choice stays in Welcome across both observed Staging delays, bounded by the queue",()=>{
 for(const ms of [4700,7700]){
  assert.equal(welcomeExit("pending",ms,true),"wait");
  assert.equal(welcomeExit("ready",ms,true),"dressing");
  assert.equal(welcomeExit("pending",ms,false),"handoff");
  assert.equal(welcomeExit("resolved",ms,true),"handoff");
  assert.equal(welcomeExit("empty",ms,true),"handoff");
 }
 assert.equal(welcomeExit("pending",LIVE_GIFT_GRACE_MS,true),"handoff");
});

test("live Gift expiry releases the queue without replaying Welcome",()=>{
 const gift={id:"visit",phase:"dressing"},next={id:"next",phase:"performance"};
 assert.deepEqual(finishGiftScene([gift],gift.id,true),[]);
 assert.deepEqual(finishGiftScene([gift,next],gift.id,true),[next]);
 assert.deepEqual(finishGiftScene([gift,next],gift.id,false),[{...gift,phase:"handoff"},next]);
 const queue=[next];
 assert.equal(finishGiftScene(queue,gift.id,true),queue);
 assert.equal(finishGiftScene(queue,next.id,true),queue);
});
