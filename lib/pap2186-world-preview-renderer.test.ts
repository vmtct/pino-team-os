import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {ATOMIC_SELF_STACK,planAtomicSelfFrame,finishAtomicSelfFrame,type AtomicSelfFrame,type AtomicSelfLayer} from "../app/components/pinoria/atomic-self-preview-plan";
import {reattestWorldPreviewFrame,parseWorldPreview,WORLD_FRAME_STACK} from "../app/bo/pinoria-avatars/avatar-world-preview-frame";
const id=(n:number)=>"01a194f0-9bd0-7896-89a0-"+n.toString(16).padStart(12,"0");
const blob=new Blob([new Uint8Array([137,80,78,71,13,10,26,10,1])],{type:"image/png"});
const layer=(slot:AtomicSelfLayer["slot"],n:number,index:number|null=null):AtomicSelfLayer=>({slot,itemId:id(n),displayName:slot,positionX:0,positionY:0,scale:1,rotationDegrees:null,index,blob});
const base:AtomicSelfFrame={mode:"loadout",renderStack:ATOMIC_SELF_STACK,layers:[layer("HAIR",1),layer("BACK",2),layer("OUTFIT",3),layer("FACE",4)]};
const labels=(f:AtomicSelfFrame)=>planAtomicSelfFrame(f).map(s=>s.kind==="base"?"CHAR_BASE":s.layer.slot);
test("PAP-2186 preserves canonical loadout layer order and calibrated Set member order",()=>{
 assert.deepEqual(labels(base),["BACK","CHAR_BASE","OUTFIT","HAIR","FACE"]);
 const set:AtomicSelfFrame={...base,mode:"set",layers:[layer("HAIR",1,2),layer("OUTFIT",2,0),layer("FACE",3,1)]};
 assert.deepEqual(labels(set),["CHAR_BASE","OUTFIT","FACE","HAIR"]);
 assert(planAtomicSelfFrame(set).every(s=>s.kind==="base"||s.checkAlpha));
 assert.equal(planAtomicSelfFrame(base).find(s=>s.kind==="item"&&s.layer.slot==="BACK")?.kind,"item");
 for(const bad of [{...base,layers:base.layers.slice(0,2)},{...base,layers:[...base.layers,base.layers[0]!]},{...base,layers:[{...base.layers[0]!,scale:11},...base.layers.slice(1)]},{...set,layers:set.layers.map(l=>({...l,index:0}))}])assert.throws(()=>planAtomicSelfFrame(bad));
});
test("PAP-2186 all backing draws and final reattestation must finish before visible commit",async()=>{
 const log:string[]=[];let committed=false;
 await finishAtomicSelfFrame(base,new AbortController().signal,async step=>{log.push(step.kind==="base"?"BASE":step.layer.slot)},async()=>{log.push("REATTEST")});
 committed=true;assert(committed);assert.deepEqual(log,["BACK","BASE","OUTFIT","HAIR","FACE","REATTEST"]);
 for(const where of ["OUTFIT","REATTEST"]){
  let done=false;const paint:string[]=[];
  await assert.rejects(async()=>{await finishAtomicSelfFrame(base,new AbortController().signal,async step=>{const n=step.kind==="base"?"BASE":step.layer.slot;paint.push(n);if(n===where)throw Error("MEDIA")},async()=>{if(where==="REATTEST")throw Error("DRIFT")});done=true});
  assert(!done);if(where==="OUTFIT")assert.deepEqual(paint,["BACK","BASE","OUTFIT"]);
 }
 const c=new AbortController();let count=0;
 await assert.rejects(()=>finishAtomicSelfFrame(base,c.signal,async()=>{count++;c.abort()},async()=>{throw Error("UNEXPECTED")}));
 assert.equal(count,1);
});
test("PAP-2186 final post-decode descriptor reattestation is exact, read-only and fails closed",async()=>{
 const scope={selfId:id(11),centerId:id(12),studentProfileId:id(13)},raw={revision:{selfId:scope.selfId,centerId:scope.centerId,selfVersion:1,loadoutVersion:4,setVersion:2,setItemId:null,membershipRevision:null},fingerprint:"a".repeat(64),ready:true,renderStack:[...WORLD_FRAME_STACK],layers:["OUTFIT","HAIR","FACE"].map((slot,n)=>({target:{kind:"slot",slot,itemId:id(n+20)},displayName:slot,positionX:0,positionY:0,scale:1,rotationDegrees:null}))};
 const expected=parseWorldPreview(raw,scope,4),signal=new AbortController().signal;
 await reattestWorldPreviewFrame(scope,4,expected,async(input,init)=>{assert.equal(String(input),"/api/bo/pinoria/avatars/"+scope.selfId+"/world/preview?centerId="+scope.centerId);assert.equal(init?.method,"GET");assert.equal(init?.cache,"no-store");return Response.json({data:raw})},signal);
 for(const r of [()=>new Response(null,{status:403}),()=>Response.json({data:{...raw,fingerprint:"b".repeat(64)}}),()=>Response.json({data:{...raw,ready:false}})])await assert.rejects(()=>reattestWorldPreviewFrame(scope,4,expected,async()=>r(),signal));
});
test("PAP-2186 native World uses the canonical renderer, not direct media URLs or a duplicate canvas",()=>{
 const native=readFileSync("app/bo/pinoria-avatars/SelfWorldNative.tsx","utf8"),consumer=readFileSync("app/bo/pinoria-avatars/WorldAvatarPreview.tsx","utf8"),renderer=readFileSync("app/components/pinoria/SelfLoadoutPreview.tsx","utf8");
 assert.match(native,/preview=\{instance=>/);assert.match(native,/instance.status==="REVOKED"/);
 assert.match(consumer,/<SelfLoadoutAtomicPreview/);assert.doesNotMatch(consumer,/<canvas|createObjectURL|https?:\/\//);
 assert.match(renderer,/await finishAtomicSelfFrame\(/);assert.match(renderer,/URL\.revokeObjectURL\(url\)/);assert.match(renderer,/drawCalibratedItem\(painter,img,step\.layer\)/);assert.match(renderer,/ctx\.drawImage\(backing,0,0,WIDTH,HEIGHT\);\s*setState\("ready"\)/);
});
