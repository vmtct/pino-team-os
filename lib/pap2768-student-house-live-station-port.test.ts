import test from "node:test";
import assert from "node:assert/strict";
import {createLiveGiftStationPort} from "./pap2768-student-house-live-station-port";
import {GIFT_STATION} from "./pap2768-student-house-core-client";
import type {NativeGiftStageProof} from "./pap2768-student-house-native-stage";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const proof:NativeGiftStageProof={actorId:id(1),staffMemberId:id(2),centerId:id(3),studentProfileId:id(4),selfId:id(5),surface:"STATION"};
const initial={id:id(6),studentProfileId:proof.studentProfileId,displayName:"QA fixture",checkedInAt:"2026-12-14T12:00:00Z",checkedOutAt:null as string|null,version:1};
const item={itemId:id(13),displayName:"Wings",image:{mimeType:"image/png" as const,bytesBase64:"AAAA"}};
const date="2026-12-14",scope={centerId:proof.centerId,visitId:initial.id,visitVersion:1,policyRef:"tvp2-house-ambient-"+proof.centerId,selfId:proof.selfId};
const sig=()=>new AbortController().signal;
function fixture(){
 const c={visit:{...initial},present:true,token:"a".repeat(64),resolved:false,deny:false,posts:0,reads:0,receiptLost:false,rejected:false,items:[item],beforeGet:null as null|(()=>Promise<void>),beforePost:null as null|(()=>Promise<void>)};
 const calls:{url:string;method:string;key?:string;body?:unknown}[]=[];
 const day=()=>({centerId:proof.centerId,localDate:date,timeZone:"Asia/Ho_Chi_Minh",window:{startsAt:"2026-12-13T17:00:00Z",endsAt:"2026-12-14T17:00:00Z"},dayVisitsComplete:true,dayVisits:c.present?[c.visit]:[],sessions:[],learners:[]});
 const create=()=>createLiveGiftStationPort({origin:"https://tos.staging.pinohouse.art",proof,verify:async()=>c.deny?{...proof,staffMemberId:id(99)}:proof,fetch:async(input,init)=>{
  const url=String(input),method=init?.method??"GET";
  const key=(init?.headers as Record<string,string>|undefined)?.["idempotency-key"],body=init?.body?JSON.parse(String(init.body)):undefined;
  calls.push({url,method,key,body});
  if(url.startsWith("/api/tos-learning/arrival-desk?"))return Response.json({data:day()});
  assert(url.startsWith("/api/tos-learning/"+GIFT_STATION));
  if(method==="POST"){
   c.posts++;if(c.beforePost)await c.beforePost();
   if(c.rejected||body.offerToken!==c.token)return Response.json({error:"changed"},{status:409});
   if(c.receiptLost)throw Error("response lost");
   c.resolved=true;return Response.json({data:{visitId:initial.id,state:body.action==="SKIP"?"SKIPPED":"PENDING",itemId:body.itemId,failureCode:null}},{status:202});
  }
  c.reads++;const result=c.resolved?{scope,phase:"RESOLVED",receipt:{visitId:initial.id,state:"PENDING",itemId:item.itemId,failureCode:null}}:{scope,phase:"CHOICE",offerToken:c.token,items:c.items};
  if(c.beforeGet)await c.beforeGet();
  return Response.json({data:result});
 }},date);
 return {c,calls,create};
}
const intent=(revision=1)=>({centerId:proof.centerId,visitId:initial.id,offerRevision:revision,action:"SELECT" as const,itemId:item.itemId});
test("Station uses real Visit and Core offer, 202 ends selection without local Wearing mutation",async()=>{
 const f=fixture(),p=f.create(),v=await p.read(sig());assert.deepEqual(v?.turn?.items,[item]);
 const reads=f.c.reads;assert.equal(await p.submit(intent(),sig()),initial.id);assert.equal(f.c.reads,reads);assert.equal(f.c.posts,1);
 assert.equal((await p.read(sig()))?.turn,null);await assert.rejects(p.submit(intent(),sig()));
 const post=f.calls.find(c=>c.method==="POST")!;assert.equal(post.url,"/api/tos-learning/"+GIFT_STATION);
 assert.deepEqual(post.body,{centerId:scope.centerId,visitId:scope.visitId,visitVersion:1,policyRef:scope.policyRef,action:"SELECT",itemId:item.itemId,offerToken:f.c.token});
 assert(post.key&&post.key.length<=160);
});
test("zero offers permits Skip, never SELECT; resolved Visit does not reopen",async()=>{
 const f=fixture(),p=f.create();f.c.items=[];
 assert.deepEqual((await p.read(sig()))?.turn?.items,[]);
 await assert.rejects(p.submit(intent(),sig()));assert.equal(f.c.posts,0);
 assert.equal(await p.submit({...intent(),action:"SKIP",itemId:null},sig()),initial.id);assert.equal(f.c.posts,1);
 assert.equal((await p.read(sig()))?.turn,null);
});
test("checkout, version drift and changed Staff reject before POST",async()=>{
 for(const mode of ["checkout","version","staff","missing"]){
  const f=fixture(),p=f.create();assert((await p.read(sig()))?.turn);
  if(mode==="checkout"){f.c.visit.checkedOutAt="2026-12-14T12:01:00Z";f.c.visit.version=2;}
  if(mode==="version")f.c.visit.version=2;
  if(mode==="staff")f.c.deny=true;
  if(mode==="missing")f.c.present=false;
  await assert.rejects(p.submit(intent(),sig()));assert.equal(f.c.posts,0);
 }
});
test("token revision changes invalidate displayed intent; Core remains fresh catalog guard",async()=>{
 const f=fixture(),p=f.create();assert.equal((await p.read(sig()))?.turn?.offerRevision,1);
 assert.equal((await p.read(sig()))?.turn?.offerRevision,1);
 f.c.token="b".repeat(64);assert.equal((await p.read(sig()))?.turn?.offerRevision,2);
 await assert.rejects(p.submit(intent(),sig()));assert.equal(f.c.posts,0);
 f.c.token="c".repeat(64);await assert.rejects(p.submit(intent(2),sig()));assert.equal(f.c.posts,1);
});
test("exact idempotency key stable after unknown response and new adapter; no automatic retry",async()=>{
 const f=fixture(),p=f.create();assert((await p.read(sig()))?.turn);f.c.receiptLost=true;
 await assert.rejects(p.submit(intent(),sig()));assert.equal(f.c.posts,1);
 const prior=f.calls.find(c=>c.method==="POST")?.key;
 f.c.receiptLost=false;const again=f.create();assert((await again.read(sig()))?.turn);
 await again.submit(intent(),sig());assert.equal(f.c.posts,2);assert.equal(f.calls.filter(c=>c.method==="POST")[1].key,prior);
});
test("late poll is fenced and parallel command cannot rearm",async()=>{
 const f=fixture(),p=f.create();assert((await p.read(sig()))?.turn);
 let release!:()=>void,entered!:()=>void;
 const gate=new Promise<void>(r=>{release=r}),started=new Promise<void>(r=>{entered=r});
 f.c.beforeGet=async()=>{entered();await gate;};
 const old=p.read(sig());await started;f.c.beforeGet=null;
 let finish!:()=>void,began!:()=>void;
 const submitGate=new Promise<void>(r=>{finish=r}),submitStarted=new Promise<void>(r=>{began=r});
 f.c.beforePost=async()=>{began();await submitGate;};
 const first=p.submit(intent(),sig());await submitStarted;
 await assert.rejects(p.submit(intent(),sig()));release();assert.equal(await old,null);
 finish();assert.equal(await first,initial.id);assert.equal(f.c.posts,1);
 await assert.rejects(p.submit(intent(),sig()));
});
test("existing resolved receipt after reload never displays choice",async()=>{
 const f=fixture();f.c.resolved=true;const p=f.create();assert.equal((await p.read(sig()))?.turn,null);
 await assert.rejects(p.submit(intent(),sig()));assert.equal(f.c.posts,0);
});
