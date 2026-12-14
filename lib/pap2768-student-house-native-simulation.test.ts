import test from "node:test";
import assert from "node:assert/strict";
import {createNativeGiftSimulationPort,simulationScope,parseNativeGiftSimulationRead,NATIVE_GIFT_SIMULATION_PATH} from "./pap2768-student-house-native-simulation";
import {GIFT_WEAR_SLOTS,type GiftWearing,type PublishedGiftItem} from "./pap2768-student-house-async-review";
import type {NativeGiftStageProof} from "./pap2768-student-house-native-stage";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const p:NativeGiftStageProof={actorId:id(1),staffMemberId:id(2),centerId:id(3),studentProfileId:id(4),selfId:id(5),surface:"STATION"};
const s=simulationScope(p,id(6),"2026-12-14T12:00:00Z");
const img={mimeType:"image/png" as const,bytesBase64:"AAAA"};
const slots=Object.fromEntries(GIFT_WEAR_SLOTS.map(k=>[k,null])) as unknown as Record<typeof GIFT_WEAR_SLOTS[number],string|null>;
slots.HAIR=id(10);slots.FACE=id(11);slots.OUTFIT=id(12);
const wearing:GiftWearing={selfId:s.selfId,version:1,slots};
const item:PublishedGiftItem={itemId:id(13),displayName:"Wings",image:img,slot:"BACK",revision:5,status:"PUBLISHED",checkInItem:true,type:"ACCESSORY",positionX:0,positionY:0,scale:1,rotationDegrees:null};
const base=(slot:"HAIR"|"FACE"|"OUTFIT",itemId:string)=>({itemId,slot,revision:3,status:"PUBLISHED" as const,image:img,positionX:0,positionY:0,scale:1,rotationDegrees:null});
const seed={actorId:s.actorId,centerId:s.centerId,visitId:s.visitId,studentProfileId:s.studentProfileId,catalog:[item],owned:[id(10),id(11),id(12)],wearing,media:{base:img,items:[base("HAIR",id(10)),base("FACE",id(11)),base("OUTFIT",id(12)),item]}};
const read={centerId:s.centerId,visitId:s.visitId,phase:"CHOICE",wearing};
const raw={kind:"STAGING_SIMULATED_REVIEW",scope:s,seed,read};
const intent={centerId:s.centerId,visitId:s.visitId,offerRevision:1,action:"SELECT" as const,itemId:item.itemId};
test("exact isolated mock read; never accepts foreign scope or early Wearing",()=>{
 assert.deepEqual(parseNativeGiftSimulationRead(raw,s),{seed,read});
 assert.equal(parseNativeGiftSimulationRead({...raw,scope:{...s,visitId:id(99)}},s),null);
 const changed={...wearing,version:2,slots:{...wearing.slots,BACK:item.itemId}};
 assert.equal(parseNativeGiftSimulationRead({...raw,read:{...read,wearing:changed}},s),null);
 assert.ok(parseNativeGiftSimulationRead({...raw,read:{...read,phase:"AMBIENT",wearing:changed}},s));
});
test("mock transport only, independently rechecks actual native proof before and after",async()=>{
 let checks=0,calls=0;
 const port=createNativeGiftSimulationPort({origin:"https://tos.staging.pinohouse.art",proof:p,verify:async()=>{checks++;return p;},fetch:async(url,opts)=>{
  calls++;assert(String(url).startsWith(NATIVE_GIFT_SIMULATION_PATH+"?"));assert.equal(opts?.redirect,"error");assert.equal(opts?.credentials,"same-origin");
  return opts?.method==="POST"?Response.json({kind:"STAGING_SIMULATED_REVIEW",accepted:true,...intent},{status:202}):Response.json(raw);
 }});
 await port.read(s,new AbortController().signal);await port.submit(s,intent,new AbortController().signal);
 assert.equal(checks,4);assert.equal(calls,2);
});
test("TV cannot submit; default absent mock endpoint denies and wrong scope never fetches",async()=>{
 let calls=0;
 const port=createNativeGiftSimulationPort({origin:"https://tos.staging.pinohouse.art",proof:{...p,surface:"TV"},verify:async()=>({...p,surface:"TV"}),fetch:async()=>{calls++;return new Response(null,{status:404});}});
 await assert.rejects(port.submit(s,intent,new AbortController().signal));assert.equal(calls,0);
 await assert.rejects(port.read({...s,selfId:id(99)},new AbortController().signal));assert.equal(calls,0);
 await assert.rejects(port.read(s,new AbortController().signal));assert.equal(calls,1);
});
