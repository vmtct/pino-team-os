import test from "node:test";
import assert from "node:assert/strict";
import {createNativeGiftStationPort} from "./pap2768-student-house-native-station-port";
import {NATIVE_GIFT_SIMULATION_PATH,simulationScope} from "./pap2768-student-house-native-simulation";
import {GIFT_WEAR_SLOTS,type GiftWearing,type PublishedGiftItem} from "./pap2768-student-house-async-review";
import type {NativeGiftStageProof} from "./pap2768-student-house-native-stage";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const proof:NativeGiftStageProof={actorId:id(1),staffMemberId:id(2),centerId:id(3),studentProfileId:id(4),selfId:id(5),surface:"STATION"};
const visit={id:id(6),studentProfileId:proof.studentProfileId,displayName:"QA fixture",checkedInAt:"2026-12-14T12:00:00Z",checkedOutAt:null,version:1};
const scope=simulationScope(proof,visit.id,visit.checkedInAt),date="2026-12-14";
const img={mimeType:"image/png" as const,bytesBase64:"AAAA"};
const slots=Object.fromEntries(GIFT_WEAR_SLOTS.map(k=>[k,null])) as unknown as Record<typeof GIFT_WEAR_SLOTS[number],string|null>;
slots.HAIR=id(10);slots.FACE=id(11);slots.OUTFIT=id(12);
const wearing:GiftWearing={selfId:proof.selfId,version:1,slots};
const item:PublishedGiftItem={itemId:id(13),displayName:"Wings",image:img,slot:"BACK",revision:5,status:"PUBLISHED",checkInItem:true,type:"ACCESSORY",positionX:0,positionY:0,scale:1,rotationDegrees:null};
const base=(slot:"HAIR"|"FACE"|"OUTFIT",itemId:string)=>({itemId,slot,revision:3,status:"PUBLISHED" as const,image:img,positionX:0,positionY:0,scale:1,rotationDegrees:null});
const seed={actorId:proof.actorId,centerId:proof.centerId,visitId:visit.id,studentProfileId:proof.studentProfileId,catalog:[item],owned:[id(10),id(11),id(12)],wearing,media:{base:img,items:[base("HAIR",id(10)),base("FACE",id(11)),base("OUTFIT",id(12)),item]}};
const day={centerId:proof.centerId,localDate:date,timeZone:"Asia/Ho_Chi_Minh",window:{startsAt:"2026-12-13T17:00:00Z",endsAt:"2026-12-14T17:00:00Z"},dayVisitsComplete:true,dayVisits:[visit],sessions:[],learners:[]};
const dressing={data:{centerId:proof.centerId,policyRef:"tvp2-house-ambient-"+proof.centerId,visitId:visit.id,items:[{itemId:item.itemId,displayName:item.displayName,image:item.image}]}};
const intent={centerId:proof.centerId,visitId:visit.id,offerRevision:1,action:"SELECT" as const,itemId:item.itemId};
function make(opts:{native?:unknown;offers?:unknown;phase?:string;verify?:()=>Promise<NativeGiftStageProof>}={}){
 const calls:{path:string;method:string}[]=[];
 const port=createNativeGiftStationPort({origin:"https://tos.staging.pinohouse.art",proof,verify:opts.verify??(async()=>proof),fetch:async(input,init)=>{
  const path=String(input);calls.push({path,method:init?.method??"GET"});
  if(path.startsWith("/api/tos-learning/arrival-desk?"))return Response.json({data:opts.native??day});
  if(path.includes("/dressing?"))return opts.offers instanceof Response?opts.offers:Response.json(opts.offers??dressing);
  assert(path.startsWith(NATIVE_GIFT_SIMULATION_PATH+"?"));
  return init?.method==="POST"?Response.json({kind:"STAGING_SIMULATED_REVIEW",accepted:true,...intent},{status:202}):Response.json({kind:"STAGING_SIMULATED_REVIEW",scope,seed,read:{centerId:proof.centerId,visitId:visit.id,phase:opts.phase??"CHOICE",wearing}});
 }},date);
 return {port,calls};
}
const sig=()=>new AbortController().signal;
test("only native authorized Visit and native offers can admit the exact mock turn",async()=>{
 const f=make();const v=await f.port.read(sig());assert.equal(v?.turn?.visitId,visit.id);assert.deepEqual(v?.turn?.items,dressing.data.items);
 assert.equal(await f.port.submit(intent,sig()),visit.id);assert.equal(f.calls.filter(x=>x.method==="POST").length,1);assert.ok(f.calls.find(x=>x.method==="POST")?.path.startsWith(NATIVE_GIFT_SIMULATION_PATH+"?"));
});
test("absent or closed native Visit never reads mock; denied Dressing never reads mock",async()=>{
 for(const native of [{...day,dayVisits:[]},{...day,dayVisits:[{...visit,checkedOutAt:"2026-12-14T12:01:00Z",version:2}]}]){const f=make({native});assert.equal(await f.port.read(sig()),null);assert.equal(f.calls.length,1);}
 const f=make({offers:new Response(null,{status:403})});await assert.rejects(f.port.read(sig()));assert(!f.calls.some(x=>x.path.startsWith(NATIVE_GIFT_SIMULATION_PATH)));
});
test("mismatched actual offers, stale intent, resolved mock or changed principal cannot submit",async()=>{
 const zero=make({offers:{data:{...dressing.data,items:[]}}});assert.equal((await zero.port.read(sig()))?.turn,null);await assert.rejects(zero.port.submit(intent,sig()));assert(!zero.calls.some(x=>x.method==="POST"));
 const f=make({offers:{data:{...dressing.data,items:[{...dressing.data.items[0],displayName:"Changed Item"}]}}});await assert.rejects(f.port.read(sig()));
 const g=make();await assert.rejects(g.port.submit({...intent,visitId:id(99)},sig()));assert(!g.calls.some(x=>x.method==="POST"));
 const h=make({phase:"AMBIENT"});assert.equal((await h.port.read(sig()))?.turn,null);await assert.rejects(h.port.submit(intent,sig()));assert(!h.calls.some(x=>x.method==="POST"));
 const j=make({verify:async()=>({...proof,actorId:id(99)})});await assert.rejects(j.port.read(sig()));assert.equal(j.calls.length,0);
});
