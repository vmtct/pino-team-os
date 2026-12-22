import {test} from "node:test";
import assert from "node:assert/strict";
import {receptionWelcomeKey,canReadTvAvatar,avatarFrameUrl,parseAvatarDescriptor,parseAvatarMedia,composeAvatarFrame,loadAvatarFrame,tvAvatarKey,avatarItemGeometry,shouldWaitForCanonicalArrival} from "./pap1380-tv-presence-avatar";
import type {AvatarScope} from "./pap1380-tv-presence-avatar";
const C="01a208c1-8909-7aee-891b-109558e986f9",id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope:AvatarScope={centerId:C,policyRef:"tvp2-house-ambient-"+C,selfId:id(1),actorType:"LEARNER",sourceType:"STUDENT_VISIT",sourceId:id(2)};
const hash="a".repeat(64);
const layer=(slot:string)=>({slot,positionX:.1,positionY:-.2,scale:.5,rotationDegrees:12});
const descriptor=()=>({data:{fingerprint:hash,layers:[layer("HAIR"),layer("BACK"),layer("FACE"),layer("OUTFIT")]}});
const media=(slot:string)=>({data:{fingerprint:hash,slot,image:{mimeType:"image/png",byteSize:1,bytesBase64:"AA=="}}});
test("only exact staging center, logical policy and source pairing",()=>{
 assert(canReadTvAvatar(C,scope.policyRef,"tos.staging.pinohouse.art"));
 assert(!canReadTvAvatar(C,scope.policyRef,"tos.pinohouse.art"));assert(!canReadTvAvatar(id(3),scope.policyRef,"tos.staging.pinohouse.art"));
 assert(avatarFrameUrl(scope));assert(avatarFrameUrl({...scope,actorType:"STAFF",sourceType:"TIMEKEEPING_SESSION"}));
 assert.equal(avatarFrameUrl({...scope,actorType:"STAFF"}),null);assert.equal(avatarFrameUrl({...scope,policyRef:"wrong"}),null);
 assert.notEqual(tvAvatarKey(scope),tvAvatarKey({...scope,sourceType:"TIMEKEEPING_SESSION"}));
});
test("strict complete descriptor, no extra data or duplicate slot",()=>{
 assert(parseAvatarDescriptor(descriptor()));
 const d=descriptor();d.data.layers.push(layer("FACE"));assert.equal(parseAvatarDescriptor(d),null);
 assert.equal(parseAvatarDescriptor({data:{...descriptor().data,assetKey:"private"}}),null);
 const f=descriptor();f.data.layers=f.data.layers.filter(x=>x.slot!=="FACE");assert.equal(parseAvatarDescriptor(f),null);
 const g=descriptor();g.data.layers[0]!.scale=11;assert.equal(parseAvatarDescriptor(g),null);
});
test("media exact fingerprint slot, MIME, byte size and base64",()=>{
 assert.equal(parseAvatarMedia(media("HAIR"),hash,"HAIR"),"data:image/png;base64,AA==");
 assert.equal(parseAvatarMedia(media("FACE"),hash,"HAIR"),null);
 assert.equal(parseAvatarMedia(media("HAIR"),"b".repeat(64),"HAIR"),null);
 const m=media("HAIR");m.data.image.byteSize=2;assert.equal(parseAvatarMedia(m,hash,"HAIR"),null);
 m.data.image.mimeType="image/svg+xml";assert.equal(parseAvatarMedia(m,hash,"HAIR"),null);
});
test("live TV calibrated z-order without the reference base, no partial composition",()=>{
 const f=parseAvatarDescriptor(descriptor())!;const m=new Map(f.layers.map(l=>[l.slot,{src:"data:image/png;base64,AA==",width:300,height:100}]));
 const v=composeAvatarFrame(f,m)!;assert.deepEqual(v.layers.map(l=>l.slot),["BACK","OUTFIT","HAIR","FACE"]);
 assert.equal(v.layers[1]!.x,162);assert.equal(v.layers[1]!.y,153.60000000000002);assert.equal(v.layers[1]!.width,270);assert.equal(v.layers[1]!.height,90);assert.equal(v.layers[1]!.scale,.5);assert.equal(v.layers[1]!.rotation,12);
 m.delete("FACE");assert.equal(composeAvatarFrame(f,m),null);
});
test("all media verified, unchanged frame no re-read, denial and aborted return null",async()=>{
 let calls=0,decodes=0;const decoder=async(src:string)=>{assert.match(src,/^data:image\//);decodes++;return {width:300,height:100}};const fetcher=async(input:RequestInfo|URL)=>{calls++;const u=new URL(String(input),"https://tos.staging.pinohouse.art");const s=u.searchParams.get("slot");return Response.json(s?media(s):descriptor())};
 const signal=new AbortController();const f=await loadAvatarFrame(scope,signal.signal,undefined,fetcher,()=>{},decoder);assert(f);assert.equal(calls,5);assert.equal(decodes,4);
 assert.equal(await loadAvatarFrame(scope,signal.signal,f,fetcher,()=>{},decoder),f);assert.equal(calls,6);assert.equal(decodes,4);
 const deny=async(input:RequestInfo|URL)=>String(input).includes("/media?")?new Response(null,{status:403}):Response.json(descriptor());
 assert.equal(await loadAvatarFrame(scope,signal.signal,undefined,deny,()=>{},decoder),null);
 signal.abort();assert.equal(await loadAvatarFrame(scope,signal.signal,f,fetcher,()=>{},decoder),null);
});

test("landscape and portrait layers retain intrinsic ratio and exact BO origin",()=>{
 const g=avatarItemGeometry({positionX:.1,positionY:-.2},{width:100,height:300})!;assert.equal(g.width,160);assert.equal(g.height,480);assert.equal(g.imageX,-80);assert.equal(g.imageY,-249.60000000000002);
 assert.equal(avatarItemGeometry({positionX:0,positionY:0},{width:0,height:100}),null);
});
test("canonical arrival waits for complete decoded sprite, excludes Gift and other surfaces",()=>{
 assert(shouldWaitForCanonicalArrival(true,false,"arrival","performance",undefined));assert(shouldWaitForCanonicalArrival(true,false,"arrival","handoff",undefined));
 assert(!shouldWaitForCanonicalArrival(false,false,"arrival","performance",undefined));assert(!shouldWaitForCanonicalArrival(true,true,"arrival","performance",undefined));assert(!shouldWaitForCanonicalArrival(true,false,"departure","performance",undefined));
 assert(!shouldWaitForCanonicalArrival(true,false,"arrival","performance",{fingerprint:hash,layers:[]}));
});
test("media decode failure or delay never publishes a partly ready frame",async()=>{
 const fetcher=async(input:RequestInfo|URL)=>{const u=new URL(String(input),"https://tos.staging.pinohouse.art");const s=u.searchParams.get("slot");return Response.json(s?media(s):descriptor())};
 let release!:()=>void;const gate=new Promise<void>(r=>release=r);let resolved=false;const out=loadAvatarFrame(scope,new AbortController().signal,undefined,fetcher,()=>{},async()=>{await gate;return {width:100,height:100}}).then(v=>{resolved=true;return v});await new Promise(r=>setTimeout(r,5));assert(!resolved);release();assert(await out);
 assert.equal(await loadAvatarFrame(scope,new AbortController().signal,undefined,fetcher,()=>{},async()=>{throw Error("decode")}),null);
});

test("all equipped effects preserve order and opacity while calibration reference stays absent",()=>{
 const all=["PATH_MARK","FACE","AURA_BACK","OUTFIT","HEADWEAR","BACK","HAIR","AURA_GROUND"];
 const f=parseAvatarDescriptor({data:{fingerprint:hash,layers:all.map(layer)}})!;
 const m=new Map(f.layers.map(l=>[l.slot,{src:"data:image/png;base64,AA==",width:100,height:300}]));
 const result=composeAvatarFrame(f,m)!;
 assert.deepEqual(result.layers.map(l=>l.slot),["AURA_GROUND","AURA_BACK","BACK","OUTFIT","HAIR","FACE","HEADWEAR","PATH_MARK"]);
 assert(result.layers.every(l=>l.opacity===1));
});

test("PAP-2936 Center parity requires an exact policy match",()=>{
 const centerId=id(8),policyRef="tvp2-house-ambient-"+centerId;
 assert(avatarFrameUrl({...scope,centerId,policyRef}));
 assert.equal(avatarFrameUrl({...scope,centerId}),null);
 assert(!canReadTvAvatar("bad","tvp2-house-ambient-bad","tos.staging.pinohouse.art"));
});

test("Reception preload is isolated by event, source and session and never delays Farewell or handoff",()=>{
 const scene={kind:"arrival",phase:"performance",sourceId:"visit",id:"1"};
 const key=receptionWelcomeKey(true,"a",scene);
 assert.ok(key);
 for(const change of [{id:"2"},{sourceId:"next"}])assert.notEqual(receptionWelcomeKey(true,"a",{...scene,...change}),key);
 assert.notEqual(receptionWelcomeKey(true,"b",scene),key);
 for(const change of [{kind:"departure"},{phase:"handoff"},{phase:"dressing"}])assert.equal(receptionWelcomeKey(true,"a",{...scene,...change}),"");
 assert.equal(receptionWelcomeKey(false,"a",scene),"");
 assert.equal(receptionWelcomeKey(true,"",scene),"");
});
