import test from "node:test";
import assert from "node:assert/strict";
import {parseWorldPreview,loadWorldPreviewFrame,WORLD_FRAME_STACK} from "../app/bo/pinoria-avatars/avatar-world-preview-frame";
const id=(n:number)=>"01a194f0-9bd0-7896-89a0-"+n.toString(16).padStart(12,"0");
const scope={selfId:id(1),centerId:id(2),studentProfileId:id(3)},path="/api/bo/pinoria/avatars/"+scope.selfId+"/world/preview";
const descriptor=()=>({revision:{selfId:scope.selfId,centerId:scope.centerId,selfVersion:3,loadoutVersion:4,setVersion:2,setItemId:null as string|null,membershipRevision:null as number|null},fingerprint:"a".repeat(64),ready:true,renderStack:[...WORLD_FRAME_STACK],layers:["OUTFIT","HAIR","FACE"].map((slot,n)=>({target:{kind:"slot",slot,itemId:id(n+4)},displayName:slot,positionX:0,positionY:0,scale:1,rotationDegrees:null}))});
const bytes=new Uint8Array([137,80,78,71,13,10,26,10,1]);
function fixture(first=descriptor(),last=descriptor(),options:{denyAt?:number;badBytes?:boolean;cancelAt?:number;abort?:AbortController}={}){
 const calls:{url:string;init?:RequestInit}[]=[];let reads=0,media=0;
 const fetcher:typeof fetch=async(input,init)=>{
  const url=String(input);calls.push({url,init});
  if(url.startsWith(path+"?"))return Response.json({data:reads++===0?first:last});
  assert.equal(url,path+"/media?centerId="+scope.centerId);
  media++;if(media===options.cancelAt)options.abort?.abort();if(media===options.denyAt)return new Response(null,{status:403});
  return new Response(options.badBytes?new Uint8Array(bytes.length):bytes,{headers:{"content-type":"image/png","content-length":String(bytes.length)}});
 };return {calls,fetcher};
}
test("PAP-2186 frame parser rejects unknown fields, stale scope, bad geometry and mixed Set media",()=>{
 const d=descriptor();assert.equal(parseWorldPreview(d,scope,4).layers.length,3);
 const set={...d,revision:{...d.revision,setItemId:id(9),membershipRevision:1},layers:d.layers.map((l,i)=>({...l,target:{...l.target,kind:"setMember",index:2-i}}))};
 assert.equal(parseWorldPreview(set,scope,4).layers.length,3);
 for(const bad of [{...d,assetKey:"raw"},{...d,revision:{...d.revision,centerId:id(20)}},{...d,revision:{...d.revision,loadoutVersion:5}},{...d,layers:[...d.layers].reverse()},{...d,layers:[d.layers[0],d.layers[0]]},{...d,layers:d.layers.slice(0,2)},{...d,layers:[{...d.layers[0],scale:11},...d.layers.slice(1)]},{...d,layers:[{...d.layers[0],target:{...d.layers[0].target,rawKey:"private"}},...d.layers.slice(1)]},{...set,layers:d.layers}]){
  assert.throws(()=>parseWorldPreview(bad,scope,4));
 }
});
test("PAP-2186 loads only complete exact frame, with bound read headers and final reattestation",async()=>{
 const f=fixture(),frame=await loadWorldPreviewFrame(scope,4,f.fetcher,new AbortController().signal);assert(frame);
 assert.equal(frame.media.length,3);assert.equal(f.calls.length,5);assert.equal(f.calls[0]?.url,f.calls[4]?.url);assert(Object.isFrozen(frame.media));
 for(let i=1;i<=3;i++){
  const call=f.calls[i],h=new Headers(call?.init?.headers);assert.equal(call?.init?.method,"GET");assert.equal(call?.init?.credentials,"same-origin");assert.equal(call?.init?.cache,"no-store");assert.equal(call?.init?.redirect,"error");
  assert.deepEqual(JSON.parse(h.get("x-pino-world-frame")!),{revision:descriptor().revision,fingerprint:descriptor().fingerprint,target:descriptor().layers[i-1]?.target});assert.equal(frame.media[i-1]?.blob.size,bytes.length);
 }
});
test("PAP-2186 rejects any media denial, invalid bytes or final descriptor drift; no partial frame",async()=>{
 const changed=descriptor();changed.fingerprint="b".repeat(64);
 const sameRevisionChanged=descriptor();sameRevisionChanged.layers[1]!.positionX=.2;
 for(const f of [fixture(descriptor(),changed),fixture(descriptor(),sameRevisionChanged),fixture(descriptor(),descriptor(),{denyAt:2}),fixture(descriptor(),descriptor(),{badBytes:true})]){
  await assert.rejects(()=>loadWorldPreviewFrame(scope,4,f.fetcher,new AbortController().signal));
 }
 const f=fixture(descriptor(),descriptor(),{denyAt:2});await assert.rejects(()=>loadWorldPreviewFrame(scope,4,f.fetcher,new AbortController().signal));assert.equal(f.calls.length,3);
});
test("PAP-2186 cancellation and not-ready descriptor prevent remaining media requests",async()=>{
 const ctl=new AbortController(),f=fixture(descriptor(),descriptor(),{cancelAt:1,abort:ctl});await assert.rejects(()=>loadWorldPreviewFrame(scope,4,f.fetcher,ctl.signal));assert.equal(f.calls.length,2);
 const notReady=descriptor();notReady.ready=false;notReady.layers=[];const g=fixture(notReady,notReady);assert.equal(await loadWorldPreviewFrame(scope,4,g.fetcher,new AbortController().signal),null);assert.equal(g.calls.length,1);
});
