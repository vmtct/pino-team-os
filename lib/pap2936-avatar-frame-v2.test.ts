import {test} from "node:test";
import assert from "node:assert/strict";
import {parseAvatarDescriptor,parseAvatarMedia,type AvatarScope} from "./pap1380-tv-presence-avatar";
import {createAvatarReaderV2Port,readGiftFaceBlink,loadAvatarFrameV2,parseAvatarDescriptorV2,parseAvatarMediaV2,type AvatarReaderV2Port} from "./pap2936-avatar-frame-v2";
const centerId="01a208c1-8909-7aee-891b-109558e986f9",id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope:AvatarScope={centerId,policyRef:"tvp2-house-ambient-"+centerId,selfId:id(1),actorType:"LEARNER",sourceType:"STUDENT_VISIT",sourceId:id(2)};
const hash="a".repeat(64),changed="b".repeat(64),layer=(slot:string)=>({slot,positionX:.1,positionY:-.2,scale:.5,rotationDegrees:12});
const descriptor=(fingerprint=hash,closeEyeAvailable=true)=>({data:{contractVersion:2,fingerprint,layers:["HAIR","FACE","OUTFIT","BACK"].map(layer),closeEyeAvailable}});
const media=(fingerprint:string,slot:string,variant:string)=>({data:{contractVersion:2,fingerprint,slot,variant,image:{mimeType:"image/png",byteSize:1,bytesBase64:variant==="CLOSE_EYE"?"AQ==":"AA=="}}});
const size=async()=>({width:100,height:300});
test("PAP-2936 v2 explicit; v1 strict descriptor and media unchanged",()=>{
 assert(parseAvatarDescriptorV2(descriptor()));
 assert.equal(parseAvatarDescriptor(descriptor()),null);
 assert.equal(parseAvatarDescriptorV2({data:{fingerprint:hash,layers:descriptor().data.layers}}),null);
 assert.equal(parseAvatarDescriptorV2({data:{...descriptor().data,rawKey:"private"}}),null);
 assert.equal(parseAvatarMedia(media(hash,"FACE","CLOSE_EYE"),hash,"FACE"),null);
 assert(parseAvatarMediaV2(media(hash,"FACE","CLOSE_EYE"),hash,"FACE","CLOSE_EYE"));
 assert.equal(parseAvatarMediaV2(media(hash,"HAIR","CLOSE_EYE"),hash,"HAIR","CLOSE_EYE"),null);
 assert.equal(parseAvatarMediaV2(media(changed,"FACE","CLOSE_EYE"),hash,"FACE","CLOSE_EYE"),null);
 assert.equal(parseAvatarMediaV2(media(hash,"FACE","DEFAULT"),hash,"FACE","CLOSE_EYE"),null);
});
test("PAP-2936 v2 verified FACE alternate shares geometry, cached by published fingerprint",async()=>{
 let fingerprint=hash,available=true,reads=0;const port:AvatarReaderV2Port={readDescriptor:async()=>descriptor(fingerprint,available),readMedia:async(_,r)=>{reads++;return media(r.fingerprint,r.slot,r.variant)}};
 const signal=new AbortController().signal;
 const first=await loadAvatarFrameV2(scope,signal,undefined,port,()=>{},size);
 assert(first);assert.equal(reads,5);assert.deepEqual(first.layers.map(x=>x.slot),["BACK","OUTFIT","HAIR","FACE"]);assert.equal(first.layers.find(l=>l.slot==="FACE")?.closeEyeSrc,"data:image/png;base64,AQ==");assert.equal(first.layers.filter(l=>l.closeEyeSrc).length,1);
 assert.equal(await loadAvatarFrameV2(scope,signal,first,port,()=>{},size),first);assert.equal(reads,5);
 fingerprint=changed;available=false;const next=await loadAvatarFrameV2(scope,signal,first,port,()=>{},size);assert(next);assert.equal(reads,9);assert(next.layers.every(l=>!l.closeEyeSrc));
 assert.deepEqual(next.layers,first.layers.map(({closeEyeSrc:_,...l})=>l));
});
test("PAP-2936 alternate invalid, mismatched canvas, or denied falls back; required denial and abort fail closed",async()=>{
 const signal=new AbortController().signal;
 const port:AvatarReaderV2Port={readDescriptor:async()=>descriptor(),readMedia:async(_,r)=>{if(r.variant==="CLOSE_EYE")throw Error("denied");return media(r.fingerprint,r.slot,r.variant)}};
 const fallback=await loadAvatarFrameV2(scope,signal,undefined,port,()=>{},size);assert(fallback);assert(fallback.layers.every(l=>!l.closeEyeSrc));
 const mismatch={...port,readMedia:async(_s:AvatarScope,r:Parameters<AvatarReaderV2Port["readMedia"]>[1])=>media(r.fingerprint,r.slot,r.variant)};
 const different=await loadAvatarFrameV2(scope,signal,undefined,mismatch,()=>{},async(src)=>({width:src.endsWith("AQ==")?300:100,height:300}));assert(different);assert(different.layers.every(l=>!l.closeEyeSrc));
 assert.equal(await loadAvatarFrameV2(scope,signal,undefined,{...port,readMedia:async()=>null},()=>{},size),null);
 const abort=new AbortController();abort.abort();assert.equal(await loadAvatarFrameV2(scope,abort.signal,undefined,port,()=>{},size),null);
});

test("PAP-2936 exact same-origin v2 port, no automatic v1 fallback or non-FACE alternate",async()=>{
 const calls:string[]=[];const fetcher=async(input:RequestInfo|URL,init?:RequestInit)=>{calls.push(String(input));assert.equal(init?.credentials,"same-origin");assert.equal(init?.cache,"no-store");return new Response(null,{status:403});};
 const port=createAvatarReaderV2Port(fetcher),signal=new AbortController().signal;
 assert.equal(await port.readDescriptor(scope,signal),null);assert.match(calls[0]!,/avatar-frame\/v2\?/);
 assert.equal(await port.readMedia(scope,{fingerprint:hash,slot:"FACE",variant:"CLOSE_EYE"},signal),null);const u=new URL(calls[1]!,"https://tos.staging.pinohouse.art");assert.match(u.pathname,/avatar-frame\/v2\/media$/);assert.equal(u.searchParams.get("variant"),"CLOSE_EYE");assert.equal(u.searchParams.get("slot"),"FACE");assert.equal(u.searchParams.get("fingerprint"),hash);
 assert.equal(await port.readMedia(scope,{fingerprint:hash,slot:"HAIR",variant:"CLOSE_EYE"},signal),null);assert.equal(await port.readDescriptor({...scope,policyRef:"wrong"},signal),null);assert.equal(calls.length,2);
});

test("PAP-2936 gift FACE must match exact authorized Default bytes and calibration",async()=>{
 const face={src:"data:image/png;base64,AA==",positionX:.1,positionY:-.2,scale:.5,rotationDegrees:12},signal=new AbortController().signal;let count=0;
 const port:AvatarReaderV2Port={readDescriptor:async()=>descriptor(),readMedia:async(_,r)=>{count++;return media(r.fingerprint,r.slot,r.variant);}};
 const b=await readGiftFaceBlink(scope,face,signal,port,undefined,size);assert(b?.closeEyeSrc);assert.equal(count,2);assert.equal(await readGiftFaceBlink(scope,face,signal,port,b,size),b);assert.equal(count,2);
 assert.equal(await readGiftFaceBlink(scope,{...face,positionX:0},signal,port,undefined,size),null);assert.equal(count,2);
 assert.equal(await readGiftFaceBlink(scope,{...face,src:"data:image/png;base64,Ag=="},signal,port,undefined,size),null);assert.equal(count,3);
 const bad=await readGiftFaceBlink(scope,face,signal,port,undefined,async(src)=>({width:src.endsWith("AQ==")?300:100,height:300}));assert(bad);assert(!bad.closeEyeSrc);
});

test("PAP-2974 headwear requires both authorized layers and matching geometry",async()=>{
 const data=descriptor(hash,false).data;
 data.layers.push(layer("HEADWEAR"));
 const signal=new AbortController().signal;
 const port:AvatarReaderV2Port={readDescriptor:async()=>({data:{...data,headwearAvailable:true}}),readMedia:async(_,r)=>{
   const value=media(r.fingerprint,r.slot,r.variant);
   if(r.variant==="HEAD_FRONT")value.data.image.bytesBase64="Ag==";
   if(r.variant==="HEAD_BACK")value.data.image.bytesBase64="Aw==";
   return value;
 }};
 const result=await loadAvatarFrameV2(scope,signal,undefined,port,()=>{},size);
 const hat=result?.layers.find(l=>l.slot==="HEADWEAR");
 assert.ok(hat?.src.endsWith("Ag==")&&hat.rearHeadwearSrc?.endsWith("Aw=="));
 assert.equal(await loadAvatarFrameV2(scope,signal,undefined,port,()=>{},async src=>({width:src.endsWith("Aw==")?99:100,height:300})),null);
 assert.equal(parseAvatarMediaV2(media(hash,"FACE","HEAD_BACK"),hash,"FACE","HEAD_BACK"),null);
 assert.equal(parseAvatarDescriptorV2({data:{...descriptor().data,headwearAvailable:true}}),null);
});
