import test from "node:test";
import assert from "node:assert/strict";
import {readNativeAsyncTvSnapshot,type NativeAsyncTvReadAdmission,type NativeAsyncTvReadPort} from "./pap2768-student-house-native-async-tv-read";
import {defaultSharedTvPolicy} from "./pinoria-tv-policy-runtime";
import type {StudentHouseStageProof} from "./pap2768-student-house-stage-contract";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const a:NativeAsyncTvReadAdmission={environment:"staging",canView:true,isolatedReview:true,actorId:id(7),staffMemberId:id(8),centerId:id(1),policyRef:"tvp2-house-ambient-"+id(1),visitId:id(2),studentProfileId:id(3),selfId:id(4)};
const proof:StudentHouseStageProof={actorId:a.actorId,staffMemberId:a.staffMemberId,centerId:a.centerId,surface:"TV"};
const policy={data:{policyRef:a.policyRef,selectedCenterId:a.centerId,type:"Ambient Welcome",aspectRatio:"16:9",scope:"CENTER",effectiveScope:"DEFAULT",inherited:true,appliedRevision:null,configuration:defaultSharedTvPolicy()}};
const actor={pinoriaSelfId:a.selfId,actorType:"LEARNER",displayName:"QA fixture",characterId:null,character:null,loadout:null,wardRender:null,experience:null,sources:[{actorType:"LEARNER",sourceType:"STUDENT_VISIT",sourceId:a.visitId,openedAt:"2026-12-14T03:00:00Z"}]};
const other={...actor,pinoriaSelfId:id(99),displayName:"Other QA learner",sources:[{...actor.sources[0],sourceId:id(98)}]};
const presence=(cursor=12,actors=[actor,other])=>({data:{centerId:a.centerId,cursor,actors}});
const dressing={data:{centerId:a.centerId,policyRef:a.policyRef,visitId:a.visitId,items:[{itemId:id(5),displayName:"QA wings",image:{mimeType:"image/png",bytesBase64:"AAAA"}}]}};
function fixture(first:unknown=presence(),last:unknown=presence(),offers:unknown=dressing,policies:unknown[]=[policy,policy],verify:NativeAsyncTvReadPort["verifyViewer"]=async()=>proof){
 const calls:{path:string;init:RequestInit|undefined}[]=[];let p=0,s=0;
 const port:NativeAsyncTvReadPort={origin:"https://tos.staging.pinohouse.art",verifyViewer:verify,fetch:async(input,init)=>{
  const path=String(input);calls.push({path,init});
  const data=path.includes("/published?")?policies[p++]:path.includes("/snapshot?")?(s++===0?first:last):offers;
  return data instanceof Response?data:Response.json(data);
 }};
 return {port,calls};
}
const read=(p:NativeAsyncTvReadPort,scope=a,needed=true,signal=new AbortController().signal)=>readNativeAsyncTvSnapshot(scope,p,signal,12,needed);
test("own authorized GETs only, exact viewer policy and Visit, no unrelated actors returned",async()=>{
 const f=fixture(),v=await read(f.port);
 assert.equal(v.present,true);assert.equal(v.cursor,12);assert.deepEqual(v.dressing,dressing);assert.equal(v.presence.data.actors.length,1);assert.equal(v.presence.data.actors[0].pinoriaSelfId,a.selfId);assert.equal(f.calls.length,5);
 assert(f.calls.every(c=>c.init?.method==="GET"&&c.init.credentials==="same-origin"&&c.init.redirect==="error"&&c.init.cache==="no-store"));
 assert(f.calls.every(c=>new URL(c.path,"https://example.invalid").searchParams.get("centerId")===a.centerId));
});
test("checkout during Dressing read discards offers with final cursor",async()=>{
 const f=fixture(presence(),presence(13,[other]));const v=await read(f.port);assert.equal(v.present,false);assert.equal(v.cursor,13);assert.equal(v.dressing,null);assert.deepEqual(v.presence.data.actors,[]);
});
test("absence does not invent offers, ambient does not fetch Dressing",async()=>{
 const absent=fixture(presence(12,[other]),presence(12,[other]));assert.equal((await read(absent.port)).present,false);assert.equal(absent.calls.length,4);
 const ambient=fixture();const v=await read(ambient.port,a,false);assert.equal(v.present,true);assert.equal(v.dressing,null);assert.equal(ambient.calls.length,4);
});
test("arrival after initial absence requires a fresh cycle; stale or foreign presence denied",async()=>{
 for(const f of [fixture(presence(12,[other]),presence(13)),fixture(presence(),presence(11)),fixture(presence(12,[{...actor,pinoriaSelfId:id(90)}])),fixture({data:{...presence().data,centerId:id(90)}})])await assert.rejects(read(f.port));
});
test("read denial, wrong offer scope, policy revision drift and revoked viewer all fail closed",async()=>{
 let checks=0;
 for(const f of [fixture(new Response(null,{status:403})),fixture(presence(),presence(),new Response(null,{status:403})),fixture(presence(),presence(),{data:{...dressing.data,visitId:id(90)}}),fixture(presence(),presence(),dressing,[policy,{data:{...policy.data,configuration:{...policy.data.configuration,quietMode:true}}}]),fixture(presence(),presence(),dressing,[policy,policy],async()=>({...proof,staffMemberId:++checks===1?a.staffMemberId:id(90)}))])await assert.rejects(read(f.port));
});
test("wrong host or principal and aborted reads fail before data fetch",async()=>{
 const f=fixture(),g=fixture(presence(),presence(),dressing,[policy,policy],async()=>({...proof,surface:"STATION"}));
 await assert.rejects(read({...f.port,origin:"https://tos.pinohouse.art"}));await assert.rejects(read(f.port,{...a,isolatedReview:false}));await assert.rejects(read(g.port));
 const c=new AbortController();c.abort();await assert.rejects(read(f.port,a,true,c.signal));assert.equal(f.calls.length,0);assert.equal(g.calls.length,0);
});
