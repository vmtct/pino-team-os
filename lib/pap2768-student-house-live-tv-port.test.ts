import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createLiveGiftTvPort,liveGiftTvScene} from "./pap2768-student-house-live-tv-port";
import {GIFT_TV_WEARING,GIFT_TV_MEDIA} from "./pap2768-student-house-core-client";
import {CANONICAL_CHAR_BASE_URL,WEARING_RENDER_STACK} from "./pap2768-student-house-wearing-projection";
import {GIFT_WEAR_SLOTS} from "./pap2768-student-house-async-review";
import type {NativeAsyncTvReadAdmission} from "./pap2768-student-house-native-async-tv-read";
import type {NativeGiftStageProof} from "./pap2768-student-house-native-stage";
import {defaultSharedTvPolicy} from "./pinoria-tv-policy-runtime";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const a:NativeAsyncTvReadAdmission&{studentProfileId:string}={environment:"staging",canView:true,isolatedReview:true,actorId:id(7),staffMemberId:id(8),centerId:id(1),policyRef:"tvp2-house-ambient-"+id(1),visitId:id(2),studentProfileId:id(3),selfId:id(4)};
const proof:NativeGiftStageProof={actorId:a.actorId,staffMemberId:a.staffMemberId,centerId:a.centerId,surface:"TV",studentProfileId:a.studentProfileId,selfId:a.selfId};
const now=new Date("2026-12-14T03:00:03Z"),openedAt="2026-12-14T03:00:00Z";
const policy={data:{policyRef:a.policyRef,selectedCenterId:a.centerId,type:"Ambient Welcome",aspectRatio:"16:9",scope:"CENTER",effectiveScope:"DEFAULT",inherited:true,appliedRevision:null,configuration:defaultSharedTvPolicy()}};
const actor={pinoriaSelfId:a.selfId,actorType:"LEARNER",displayName:"QA fixture",characterId:null,character:null,loadout:null,wardRender:null,experience:null,sources:[{actorType:"LEARNER",sourceType:"STUDENT_VISIT",sourceId:a.visitId,openedAt}]};
const image={mimeType:"image/png",bytesBase64:"eA=="},sha=createHash("sha256").update(Buffer.from("x")).digest("hex");
const offer={itemId:id(15),displayName:"QA Wings",image};
const sig=()=>new AbortController().signal;
function fixture(staff=false){
 const recipient=staff?{...actor,actorType:"STAFF",sources:[{...actor.sources[0],actorType:"STAFF",sourceType:"TIMEKEEPING_SESSION"}]}:actor;
 const c={version:1,visitVersion:1,resolved:false,present:true,cursor:12,denied:false,corrupt:false,offers:[offer],afterMedia:null as null|(()=>void),afterWearing:null as null|(()=>void)};
 const calls:string[]=[];
 const wearing=()=>{
  const slots=Object.fromEntries(GIFT_WEAR_SLOTS.map(s=>[s,null])) as Record<string,string|null>;
  Object.assign(slots,{HAIR:id(10),FACE:id(11),OUTFIT:id(12),BACK:c.version===1?id(13):offer.itemId});
  return {data:{centerId:a.centerId,visitId:a.visitId,visitVersion:c.visitVersion,policyRef:a.policyRef,phase:c.resolved?"AMBIENT":"UNRESOLVED",wearing:{selfId:a.selfId,version:c.version,slots},renderStack:WEARING_RENDER_STACK,layers:GIFT_WEAR_SLOTS.filter(k=>slots[k]).map(slot=>({slot,itemId:slots[slot],revision:1,positionX:0,positionY:0,scale:1,rotationDegrees:null,mediaSha256:sha}))}};
 };
 const port=createLiveGiftTvPort(staff?{...a,studentProfileId:null,sourceType:"TIMEKEEPING_SESSION"}:a,{origin:"https://tos.staging.pinohouse.art",verifyViewer:async()=>c.denied?{...proof,selfId:id(99)}:staff?{...proof,studentProfileId:null}:proof,fetch:async(input,init)=>{
  const u=new URL(String(input),"https://tos.staging.pinohouse.art"),p=u.pathname,q=u.searchParams;calls.push(p);
  assert.equal(init?.method,"GET");
  assert.equal(q.get("centerId"),a.centerId);
  if(p.endsWith("/published"))return Response.json(policy);
  if(p.endsWith("/snapshot"))return Response.json({data:{centerId:a.centerId,cursor:c.cursor,actors:c.present?[recipient]:[]}});
  if(p.endsWith("/dressing"))return Response.json({data:{centerId:a.centerId,visitId:a.visitId,policyRef:a.policyRef,items:c.offers}});
  if(p.endsWith("/"+GIFT_TV_WEARING)){const r=wearing();c.afterWearing?.();return Response.json(r);}
  if(p.endsWith("/"+GIFT_TV_MEDIA)){
   assert.equal(q.get("visitVersion"),String(c.visitVersion));assert.equal(q.get("wearingVersion"),String(c.version));const itemId=q.get("itemId");
   const r={data:{centerId:a.centerId,visitId:a.visitId,visitVersion:c.visitVersion,wearingVersion:c.version,itemId,itemRevision:1,sha256:sha,image:c.corrupt?{...image,bytesBase64:"eQ=="}:image}};
   c.afterMedia?.();return Response.json(r);
  }
  assert.fail("unexpected route "+p);
 }},()=>now);
 return {c,calls,port,countMedia:()=>calls.filter(p=>p.endsWith("/"+GIFT_TV_MEDIA)).length};
}
test("live TV reads exact canonical Wearing, Hello stays native, accepted phase does not equip",async()=>{
 const f=fixture(),v=await f.port.read(sig(),12);assert(v);assert.equal(v.phase,"CHOICE");assert.equal(v.wearing.version,1);assert.equal(v.offers[0].itemId,offer.itemId);
 assert.equal(v.layers.find(l=>l.slot==="CHAR_BASE")?.src,CANONICAL_CHAR_BASE_URL);assert.equal(f.countMedia(),4);
 const scene={kind:"arrival" as const,pinoriaSelfId:a.selfId,sourceType:"STUDENT_VISIT",sourceId:a.visitId,phase:"performance"};
 assert.equal(liveGiftTvScene(v,scene)?.phase,"HELLO");assert.deepEqual(liveGiftTvScene(v,scene)?.offers,[]);
 assert.equal(liveGiftTvScene(v,{...scene,phase:"dressing"})?.phase,"CHOICE");
 f.c.resolved=true;const pending=await f.port.read(sig(),12);assert(pending);assert.equal(pending.phase,"AMBIENT");assert.deepEqual(pending.wearing,v.wearing);assert.equal(liveGiftTvScene(pending,scene)?.phase,"AMBIENT");assert.equal(f.countMedia(),4);
 f.c.version=2;const committed=await f.port.read(sig(),12);assert(committed);assert.equal(committed.wearing.slots.BACK,offer.itemId);assert.equal(committed.wearing.slots.HAIR,v.wearing.slots.HAIR);assert.equal(f.countMedia(),5);
 assert.equal(liveGiftTvScene(committed,{...scene,kind:"departure"}),null);
 assert(!f.calls.some(p=>p.includes("simulation")||p.includes("arrival-desk")||p.endsWith("/student-house/gift")));
});
test("checkout during private media IO fences projection and cannot resurrect",async()=>{
 const f=fixture();f.c.afterMedia=()=>{f.c.present=false;f.c.cursor=13;};
 assert.equal(await f.port.read(sig(),12),null);const before=f.calls.length;
 f.c.present=true;assert.equal(await f.port.read(sig(),13),null);assert.equal(f.calls.length,before);
});
test("corrupt media and late viewer loss fail closed; no partial sprite",async()=>{
 const f=fixture();f.c.corrupt=true;await assert.rejects(f.port.read(sig(),12));
 const g=fixture();g.c.afterMedia=()=>{g.c.denied=true;};await assert.rejects(g.port.read(sig(),12));
});
test("canonical phase drift while loading media suppresses entire projection until stable",async()=>{
 const f=fixture();let reads=0;f.c.afterWearing=()=>{if(++reads===1)f.c.resolved=true;};
 assert.equal(await f.port.read(sig(),12),null);
 const v=await f.port.read(sig(),12);assert(v);assert.equal(v.phase,"AMBIENT");assert.equal(v.wearing.version,1);
});
test("foreign viewer and absence cannot discover private media",async()=>{
 const f=fixture();f.c.denied=true;await assert.rejects(f.port.read(sig(),12));assert.equal(f.calls.length,0);
 const g=fixture();g.c.present=false;assert.equal(await g.port.read(sig(),12),null);assert.equal(g.countMedia(),0);
});

test("zero eligible items preserves native Hello then Ambient; no fabricated gift",async()=>{
 const f=fixture();f.c.offers=[];const v=await f.port.read(sig(),12);assert(v);assert.equal(v.phase,"HELLO");assert.equal(v.offers.length,0);
 const scene={kind:"arrival" as const,pinoriaSelfId:a.selfId,sourceType:"STUDENT_VISIT",sourceId:a.visitId,phase:"performance"};
 assert.equal(liveGiftTvScene(v,scene)?.phase,"HELLO");assert.equal(liveGiftTvScene(v,null)?.phase,"AMBIENT");
});

test("Staff choice uses open timekeeping session and closes on checkout",async()=>{
 const f=fixture(true);
 assert.equal((await f.port.read(sig(),12))?.phase,"CHOICE");
 f.c.present=false;
 assert.equal(await f.port.read(sig(),12),null);
});
