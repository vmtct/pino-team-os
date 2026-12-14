import test from "node:test";
import assert from "node:assert/strict";
import {readRuntimeGiftSnapshot,type RuntimeGiftReadPort} from "./pap2768-student-house-runtime-read";
import type {GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import type {StudentHouseStageProof} from "./pap2768-student-house-stage-contract";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const a:GiftRuntimeReviewAdmission={environment:"staging",actorId:id(1),centerId:id(2),fixtureStudentProfileId:id(3),visitId:id(4),authorizedCenterIds:[id(2)],canChoose:true};
const proof:StudentHouseStageProof={actorId:id(1),centerId:id(2),staffMemberId:id(7),surface:"STATION"};
const visit={id:id(4),studentProfileId:id(3),displayName:"QA fixture",checkedInAt:"2026-12-14T03:00:00Z",checkedOutAt:null,version:1};
const date="2026-12-14";
const snapshot={data:{centerId:id(2),localDate:date,timeZone:"Asia/Ho_Chi_Minh",window:{startsAt:"2026-12-13T17:00:00Z",endsAt:"2026-12-14T17:00:00Z"},dayVisitsComplete:true,dayVisits:[visit],sessions:[],learners:[]}};
const projection={data:{centerId:id(2),visitId:id(4),policyRef:"tvp2-house-ambient-"+id(2),items:[]}};
function fixture(day:unknown=snapshot,dressing:unknown=projection,verify:RuntimeGiftReadPort["verifyStation"]=async()=>proof){
 const calls:{url:string;method:string|undefined;credentials:RequestCredentials|undefined}[]=[];
 const port:RuntimeGiftReadPort={origin:"https://tos.staging.pinohouse.art",verifyStation:verify,fetch:async(input,init)=>{
  calls.push({url:String(input),method:init?.method,credentials:init?.credentials});
  const data=String(input).startsWith("/api/tos-learning/arrival-desk?")?day:dressing;
  return data instanceof Response?data:Response.json(data);
 }};
 return {port,calls};
}
const read=(p:RuntimeGiftReadPort,admission=a,signal=new AbortController().signal)=>readRuntimeGiftSnapshot(admission,date,p,signal);
test("only native GETs, exact authorized Visit and zero-offer projection",async()=>{
 const f=fixture();const result=await read(f.port);
 assert.deepEqual(result,{visit,projection});
 assert.deepEqual(f.calls.map(c=>c.method),["GET","GET"]);
 assert.ok(f.calls.every(c=>c.credentials==="same-origin"));
 assert.equal(new URL(f.calls[0].url,"https://example.com").searchParams.get("centerId"),a.centerId);
 assert.equal(new URL(f.calls[1].url,"https://example.com").searchParams.get("visitId"),a.visitId);
});
test("closed Visit needs no Dressing read; missing Visit is not checkout",async()=>{
 const closed={...visit,checkedOutAt:"2026-12-14T04:00:00Z",version:2};
 const f=fixture({data:{...snapshot.data,dayVisits:[closed]}});
 assert.deepEqual(await read(f.port),{visit:closed,projection:null});assert.equal(f.calls.length,1);
 const missing=fixture({data:{...snapshot.data,dayVisits:[]}});
 assert.equal(await read(missing.port),null);assert.equal(missing.calls.length,1);
});
test("wrong actor, Center, viewer surface, environment or aborted read fails before data",async()=>{
 for(const change of [{actorId:id(8)},{centerId:id(8)},{surface:"TV" as const}]){
  const f=fixture(snapshot,projection,async()=>({...proof,...change}));await assert.rejects(read(f.port));assert.equal(f.calls.length,0);
 }
 const f=fixture();await assert.rejects(read({...f.port,origin:"https://tos.pinohouse.art"}));
 await assert.rejects(read(f.port,{...a,canChoose:false}));
 const c=new AbortController();c.abort();await assert.rejects(read(f.port,a,c.signal));assert.equal(f.calls.length,0);
});
test("denied or invalid read never invents an offer",async()=>{
 for(const f of [fixture(new Response(null,{status:403})),fixture({data:{...snapshot.data,dayVisitsComplete:false}}),fixture(snapshot,new Response(null,{status:403})),fixture(snapshot,{data:{...projection.data,centerId:id(9)}})]){
  await assert.rejects(read(f.port));
 }
});
test("actor change during read invalidates result",async()=>{
 let checks=0;
 const f=fixture(snapshot,projection,async()=>({...proof,staffMemberId:++checks===1?id(7):id(8)}));
 await assert.rejects(read(f.port));assert.equal(checks,2);
});
