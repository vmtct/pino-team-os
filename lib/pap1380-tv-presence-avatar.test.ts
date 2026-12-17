import {test} from "node:test";
import assert from "node:assert/strict";
import {canReadTvAvatar,avatarFrameUrl,parseAvatarDescriptor,parseAvatarMedia,composeAvatarFrame,loadAvatarFrame,tvAvatarKey} from "./pap1380-tv-presence-avatar";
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
test("real calibrated z-order with base, no partial composition",()=>{
 const f=parseAvatarDescriptor(descriptor())!;const m=new Map(f.layers.map(l=>[l.slot,"data:image/png;base64,AA=="]));
 const v=composeAvatarFrame(f,m)!;assert.deepEqual(v.layers.map(l=>l.slot),["BACK","CHAR_BASE","OUTFIT","HAIR","FACE"]);
 assert.equal(v.layers[2]!.x,148.5);assert.equal(v.layers[2]!.y,192);assert.equal(v.layers[2]!.scale,.5);assert.equal(v.layers[2]!.rotation,12);
 m.delete("FACE");assert.equal(composeAvatarFrame(f,m),null);
});
test("all media verified, unchanged frame no re-read, denial and aborted return null",async()=>{
 let calls=0;const fetcher=async(input:RequestInfo|URL)=>{calls++;const u=new URL(String(input),"https://tos.staging.pinohouse.art");const s=u.searchParams.get("slot");return Response.json(s?media(s):descriptor())};
 const signal=new AbortController();const f=await loadAvatarFrame(scope,signal.signal,undefined,fetcher);assert(f);assert.equal(calls,5);
 assert.equal(await loadAvatarFrame(scope,signal.signal,f,fetcher),f);assert.equal(calls,6);
 const deny=async(input:RequestInfo|URL)=>String(input).includes("/media?")?new Response(null,{status:403}):Response.json(descriptor());
 assert.equal(await loadAvatarFrame(scope,signal.signal,undefined,deny),null);
 signal.abort();assert.equal(await loadAvatarFrame(scope,signal.signal,f,fetcher),null);
});
