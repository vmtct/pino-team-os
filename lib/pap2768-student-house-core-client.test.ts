import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {GIFT_STATION,GIFT_TV_WEARING,GIFT_TV_MEDIA,giftCoreGetQuery,parseGiftStation,parseGiftWearing,parseGiftMedia,createGiftCoreClient,discoverGiftWearing} from "./pap2768-student-house-core-client";
import {GIFT_WEAR_SLOTS} from "./pap2768-student-house-async-review";
import {WEARING_RENDER_STACK} from "./pap2768-student-house-wearing-projection";
const id=(n:number)=>"018f1000-0000-7000-8000-"+n.toString().padStart(12,"0");
const s={centerId:id(1),visitId:id(2),selfId:id(3),visitVersion:1,policyRef:"tvp2-house-ambient-"+id(1)};
const {selfId,...wire}=s;
const media={mimeType:"image/png" as const,bytesBase64:"eA=="},digest=createHash("sha256").update(Buffer.from("x")).digest("hex");
const gift={itemId:id(8),displayName:"Synthetic Gift",image:media};
const choice={data:{scope:s,phase:"CHOICE",offerToken:"a".repeat(64),items:[gift]}};
const pending={data:{visitId:s.visitId,state:"PENDING",itemId:gift.itemId,failureCode:null}};
function wearing(v=1,phase="UNRESOLVED"){
 const slots=Object.fromEntries(GIFT_WEAR_SLOTS.map(k=>[k,null])) as Record<string,string|null>;
 Object.assign(slots,{HAIR:id(4),FACE:id(5),OUTFIT:id(6),BACK:v===1?id(7):gift.itemId});
 const layers=GIFT_WEAR_SLOTS.filter(k=>slots[k]).map(slot=>({slot,itemId:slots[slot],revision:1,positionX:0,positionY:0,scale:1,rotationDegrees:null,mediaSha256:digest}));
 return {data:{...wire,phase,wearing:{selfId,version:v,slots},renderStack:WEARING_RENDER_STACK,layers}};
}
const query=()=>new URLSearchParams({...wire,visitVersion:"1"});
test("Gift query exact positive integers and unrelated paths unchanged",()=>{
 for(const path of [GIFT_STATION,GIFT_TV_WEARING])assert.deepEqual(giftCoreGetQuery(path,query()),{matched:true,ok:true,body:wire});
 assert.deepEqual(giftCoreGetQuery("arrival-desk",query()),{matched:false});
 const q=query();q.set("wearingVersion","2");q.set("itemId",gift.itemId);q.set("itemRevision","3");
 assert.deepEqual(giftCoreGetQuery(GIFT_TV_MEDIA,q),{matched:true,ok:true,body:{...wire,wearingVersion:2,itemId:gift.itemId,itemRevision:3}});
});
test("query denies duplicate, unknown, malformed and cross-Center scopes",()=>{
 for(const value of ["0","-1","1e2","1.5","01","9007199254740992"," ",""]){const q=query();q.set("visitVersion",value);assert.deepEqual(giftCoreGetQuery(GIFT_STATION,q),{matched:true,ok:false});}
 for(const key of ["centerId","visitId","visitVersion","policyRef","selfId","actorId"]){const q=query();q.append(key,id(99));assert.deepEqual(giftCoreGetQuery(GIFT_STATION,q),{matched:true,ok:false});}
 const q=query();q.set("policyRef","tvp2-house-ambient-"+id(99));assert.deepEqual(giftCoreGetQuery(GIFT_STATION,q),{matched:true,ok:false});
});
test("strict Station choices, zero offers and durable receipts",()=>{
 assert.deepEqual(parseGiftStation(choice,s),{...choice.data,scope:s});
 assert.equal(parseGiftStation({...choice,data:{...choice.data,items:[]}},s)?.phase,"CHOICE");
 const resolved={data:{scope:s,phase:"RESOLVED",receipt:pending.data}};
 assert.deepEqual(parseGiftStation(resolved,s),resolved.data);
 for(const bad of [{...choice.data,scope:{...s,selfId:id(99)}},{...choice.data,offerToken:"x"},{...choice.data,items:[gift,gift]},{...choice.data,authority:"GRANT"}])assert.equal(parseGiftStation({data:bad},s),null);
});
test("canonical Wearing accepts newer committed state, preserves slot identity, rejects stale or same-version drift",()=>{
 const a=parseGiftWearing(wearing(),s);assert(a);
 const p=parseGiftWearing(wearing(1,"AMBIENT"),s,a);assert(p);assert.deepEqual(p.wearing,a.wearing);
 const b=parseGiftWearing(wearing(2,"AMBIENT"),s,p);assert(b);assert.equal(b.wearing.slots.BACK,gift.itemId);assert.equal(b.wearing.slots.HAIR,a.wearing.slots.HAIR);
 assert.equal(parseGiftWearing(wearing(),s,b),null);assert.equal(parseGiftWearing(wearing(2,"UNRESOLVED"),s,b),null);
 const changed=wearing(2,"AMBIENT");changed.data.layers[0].positionX=.3;assert.equal(parseGiftWearing(changed,s,b),null);
 const forged=wearing(2,"AMBIENT");forged.data.layers[0].itemId=id(99);assert.equal(parseGiftWearing(forged,s),null);
});
test("media bound to exact canonical slot, version and verified bytes",async()=>{
 const p=parseGiftWearing(wearing(2,"AMBIENT"),s);assert(p);
 const layer=p.layers.find(x=>x.slot==="BACK")!;
 const payload={data:{centerId:s.centerId,visitId:s.visitId,visitVersion:1,wearingVersion:2,itemId:gift.itemId,itemRevision:1,sha256:digest,image:media}};
 const hat={...layer,slot:"HEADWEAR" as const};
 const projection={...p,layers:[hat]};
 const part={sha256:digest,image:media};
 const paired={...payload.data,parts:{front:part,back:part}};
 assert.deepEqual((await parseGiftMedia({data:paired},projection,hat))?.parts,{front:media,back:media});
 assert.equal(await parseGiftMedia({data:paired},p,layer),null);
 for(const back of [null,{...part,sha256:"0".repeat(64)}]){
  assert.equal(await parseGiftMedia({data:{...paired,parts:{front:part,back}}},projection,hat),null);
 }
 assert.equal((await parseGiftMedia(payload,p,layer))?.itemId,gift.itemId);
 for(const bad of [{...payload.data,wearingVersion:1},{...payload.data,itemRevision:2},{...payload.data,sha256:"0".repeat(64)},{...payload.data,image:{...media,bytesBase64:"eQ=="}},{...payload.data,assetKey:"private"}])assert.equal(await parseGiftMedia({data:bad},p,layer),null);
});
test("same-origin Station POST transmits only exact intent and stable idempotency key; 202 is not Wearing",async()=>{
 const calls:{url:string;init:RequestInit}[]=[];
 const port={verify:async()=>s,fetch:async(url:RequestInfo|URL,init?:RequestInit)=>{calls.push({url:String(url),init:init??{}});return Response.json(init?.method==="POST"?pending:choice,{status:init?.method==="POST"?202:200});}};
 const client=createGiftCoreClient(s,port),signal=new AbortController().signal,c=await client.station(signal);
 assert.equal(c.phase,"CHOICE");if(c.phase!=="CHOICE")assert.fail();
 assert.equal((await client.submit(c,"SELECT",gift.itemId,"stable-key",signal)).state,"PENDING");
 assert.equal(calls.length,2);assert.equal(calls[1].url,"/api/tos-learning/"+GIFT_STATION);
 assert.deepEqual(JSON.parse(String(calls[1].init.body)),{...wire,action:"SELECT",itemId:gift.itemId,offerToken:choice.data.offerToken});
 assert.deepEqual(calls[1].init.headers,{"content-type":"application/json","idempotency-key":"stable-key"});
 await assert.rejects(client.submit(c,"SELECT",id(99),"stable-key",signal));assert.equal(calls.length,2);
});
test("scope drift after response, stale unauthorized responses and abort reject",async()=>{
 let checked=0;
 const client=createGiftCoreClient(s,{verify:async()=>++checked===1?s:{...s,visitVersion:2},fetch:async()=>Response.json(choice)});
 await assert.rejects(client.station(new AbortController().signal));
 const denied=createGiftCoreClient(s,{verify:async()=>s,fetch:async()=>Response.json(choice,{status:403})});
 await assert.rejects(denied.station(new AbortController().signal));
 const ctrl=new AbortController();ctrl.abort();
 const aborted=createGiftCoreClient(s,{verify:async()=>assert.fail("aborted"),fetch:async()=>assert.fail("aborted")});
 await assert.rejects(aborted.station(ctrl.signal));
});

test("Viewer discovers authoritative Visit version without Station query; media still requires exact version",async()=>{
 const {visitVersion,...d}=s;
 const q=new URLSearchParams({centerId:d.centerId,visitId:d.visitId,policyRef:d.policyRef});
 assert.deepEqual(giftCoreGetQuery(GIFT_TV_WEARING,q),{matched:true,ok:true,body:{centerId:d.centerId,visitId:d.visitId,policyRef:d.policyRef}});
 assert.deepEqual(giftCoreGetQuery(GIFT_STATION,q),{matched:true,ok:false});
 const mediaQ=new URLSearchParams(q);mediaQ.set("wearingVersion","2");mediaQ.set("itemRevision","1");mediaQ.set("itemId",gift.itemId);
 assert.deepEqual(giftCoreGetQuery(GIFT_TV_MEDIA,mediaQ),{matched:true,ok:false});
 let raw=wearing(1,"UNRESOLVED");raw.data.visitVersion=3;
 const requests:string[]=[];let denied=false;
 const port={verify:async()=>denied?{...d,selfId:id(99)}:d,fetch:async(input:RequestInfo|URL)=>{requests.push(String(input));return Response.json(raw);}};
 const signal=new AbortController().signal,p=await discoverGiftWearing(d,port,signal);assert.equal(p.scope.visitVersion,3);assert.equal(p.wearing.version,1);assert.equal(requests.length,1);assert(!requests[0].includes("visitVersion"));
 raw=wearing(1,"AMBIENT");raw.data.visitVersion=4;
 const next=await discoverGiftWearing(d,port,signal,p);assert.equal(next.scope.visitVersion,4);assert.equal(next.phase,"AMBIENT");
 raw=wearing(1,"UNRESOLVED");raw.data.visitVersion=5;await assert.rejects(discoverGiftWearing(d,port,signal,next));
 raw=wearing();raw.data.visitVersion=1;await assert.rejects(discoverGiftWearing(d,port,signal,p));
 denied=true;const count=requests.length;await assert.rejects(discoverGiftWearing(d,port,signal,p));assert.equal(requests.length,count);
});

import {tosLearningCoreTarget} from "./tos-completion-get-bridge";
test("native BFF bridge forwards only exact numeric Gift scope, rejects query/body ambiguity",()=>{
 const q=new URLSearchParams({...wire,visitVersion:"1"});
 const url=new URL("https://tos.staging.pinohouse.art/api/tos-learning/"+GIFT_STATION+"?"+q);
 assert.deepEqual(tosLearningCoreTarget("GET",GIFT_STATION,url,{...wire,visitVersion:"1"}),{path:"/"+GIFT_STATION,body:wire});
 url.searchParams.append("visitVersion","2");assert.deepEqual(tosLearningCoreTarget("GET",GIFT_STATION,url,wire),{path:"/"+GIFT_STATION,body:{}});
 assert.deepEqual(tosLearningCoreTarget("POST",GIFT_STATION,url,wire),{path:"/"+GIFT_STATION,body:{}});
 const post=new URL("https://tos.staging.pinohouse.art/api/tos-learning/"+GIFT_STATION);
 assert.deepEqual(tosLearningCoreTarget("POST",GIFT_STATION,post,wire),{path:"/"+GIFT_STATION,body:wire});
 assert.deepEqual(tosLearningCoreTarget("POST",GIFT_TV_WEARING,post,wire),{path:"/"+GIFT_TV_WEARING,body:{}});
});
