import test from "node:test";
import assert from "node:assert/strict";
import {createNativeGiftSimulationHarness} from "./pap2768-native-simulation-harness";
import {GIFT_WEAR_SLOTS,type GiftWearing,type PublishedGiftItem} from "../lib/pap2768-student-house-async-review";
import {NATIVE_GIFT_SIMULATION_PATH,type NativeGiftSimulationScope} from "../lib/pap2768-student-house-native-simulation";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope:NativeGiftSimulationScope={actorId:id(1),staffMemberId:id(2),centerId:id(3),studentProfileId:id(4),selfId:id(5),visitId:id(6),checkedInAt:"2026-12-14T12:00:00Z"};
const {visitId,checkedInAt,...fixture}=scope;
const img={mimeType:"image/png" as const,bytesBase64:"AAAA"};
const slots=Object.fromEntries(GIFT_WEAR_SLOTS.map(k=>[k,null])) as unknown as Record<typeof GIFT_WEAR_SLOTS[number],string|null>;
slots.HAIR=id(10);slots.FACE=id(11);slots.OUTFIT=id(12);
const wearing:GiftWearing={selfId:scope.selfId,version:1,slots};
const item:PublishedGiftItem={itemId:id(13),displayName:"Wings",image:img,slot:"BACK",revision:5,status:"PUBLISHED",checkInItem:true,type:"ACCESSORY",positionX:0,positionY:0,scale:1,rotationDegrees:null};
const base=(slot:"HAIR"|"FACE"|"OUTFIT",itemId:string)=>({itemId,slot,revision:3,status:"PUBLISHED" as const,image:img,positionX:0,positionY:0,scale:1,rotationDegrees:null});
const seed={actorId:scope.actorId,centerId:scope.centerId,visitId,studentProfileId:scope.studentProfileId,catalog:[item],owned:[id(10),id(11),id(12)],wearing,media:{base:img,items:[base("HAIR",id(10)),base("FACE",id(11)),base("OUTFIT",id(12)),item]}};
const intent={centerId:scope.centerId,visitId,offerRevision:1,action:"SELECT" as const,itemId:item.itemId};
const req=(surface:"STATION"|"TV",body?:unknown,s=scope)=>new Request("https://tos.staging.pinohouse.art"+NATIVE_GIFT_SIMULATION_PATH+"?"+new URLSearchParams({...s,surface}),body?{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({kind:"STAGING_SIMULATED_REVIEW",intent:body})}:{method:"GET"});
function make(commit=true,accept=true){let clock=Date.parse(checkedInAt),closed=false;const h=createNativeGiftSimulationHarness({fixture,now:()=>clock,admit:async(s)=>s.visitId!==visitId?null:closed?{kind:"CLOSED"}:{kind:"OPEN",seed,learnerName:"QA fixture"},workerCommit:()=>commit,accept:()=>accept});return {h,time:(ms:number)=>clock+=ms,close:()=>{closed=true;}};}
test("two native windows share one process simulation, not a real Grant; delayed commit",async()=>{
 const f=make();assert.equal((await (await f.h.handle(req("TV"))).json()).read.phase,"HELLO");
 f.time(5200);assert.equal((await (await f.h.handle(req("STATION"))).json()).read.phase,"CHOICE");
 const r=await Promise.all([f.h.handle(req("STATION",intent)),f.h.handle(req("STATION",intent))]);assert.deepEqual(r.map(x=>x.status),[202,409]);
 let v=await (await f.h.handle(req("TV"))).json();assert.equal(v.read.phase,"AMBIENT");assert.equal(v.read.wearing.version,1);
 f.time(5000);v=await (await f.h.handle(req("TV"))).json();assert.equal(v.read.wearing.version,2);assert.equal(v.read.wearing.slots.BACK,item.itemId);assert.deepEqual(f.h.inspect(visitId)?.owned,[...seed.owned,item.itemId]);
 assert.equal((await f.h.handle(req("STATION",intent))).status,409);
});
test("checkout fences TV even if accepted job completes later",async()=>{
 const f=make();f.time(5200);assert.equal((await f.h.handle(req("STATION",intent))).status,202);f.close();assert.equal((await f.h.handle(req("TV"))).status,410);f.time(5000);assert.equal(f.h.inspect(visitId)?.wearing.version,2);assert.equal((await f.h.handle(req("TV"))).status,410);
});
test("Skip and worker failure preserve Wearing; Viewer and foreign requests denied",async()=>{
 const f=make(false);f.time(5200);assert.equal((await f.h.handle(req("TV",intent))).status,405);assert.equal((await f.h.handle(req("TV",undefined,{...scope,centerId:id(99)}))).status,403);
 assert.equal((await f.h.handle(req("STATION",intent))).status,202);f.time(5000);assert.equal(f.h.inspect(visitId)?.job?.status,"RETRY_REQUIRED");assert.equal(f.h.inspect(visitId)?.wearing.version,1);
 const g=make();g.time(5200);assert.equal((await g.h.handle(req("STATION",{...intent,action:"SKIP",itemId:null}))).status,202);assert.equal(g.h.inspect(visitId)?.skipped,true);assert.equal(g.h.inspect(visitId)?.wearing.version,1);
 const x=make(true,false);x.time(5200);assert.equal((await x.h.handle(req("STATION",intent))).status,409);assert.equal(x.h.inspect(visitId)?.phase,"CHOICE");assert.equal(x.h.inspect(visitId)?.wearing.version,1);
});
