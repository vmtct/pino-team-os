import test from "node:test";
import assert from "node:assert/strict";
import {verifyNativeGiftStageClient} from "./pap2768-student-house-native-stage-client";
import {nativeGiftStageProofUrl,type NativeGiftStageProof} from "./pap2768-student-house-native-stage";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const p:NativeGiftStageProof={actorId:id(1),centerId:id(2),studentProfileId:id(3),selfId:id(4),staffMemberId:id(5),surface:"TV"};
const url=nativeGiftStageProofUrl(p,"TV");
test("native viewer recheck uses exact existing GET ingress and matches all fixture pins",async()=>{
 const f:typeof fetch=async(input,init)=>{assert.equal(String(input),"https://tos.staging.pinohouse.art/api/workforce/student-house-review-admission?surface=TV");assert.equal(init?.method,"GET");assert.equal(init?.credentials,"same-origin");return Response.json({data:p});};
 assert.deepEqual(await verifyNativeGiftStageClient(url,p,new AbortController().signal,f),p);
});
test("denied or mismatched fixture/actor proof fails closed",async()=>{
 for(const d of [{...p,selfId:id(9)},{...p,studentProfileId:id(9)},{...p,staffMemberId:id(9)},{...p,extra:true}]){
  await assert.rejects(verifyNativeGiftStageClient(url,p,new AbortController().signal,async()=>Response.json({data:d})));
 }
 await assert.rejects(verifyNativeGiftStageClient(url,p,new AbortController().signal,async()=>new Response(null,{status:403})));
 await assert.rejects(verifyNativeGiftStageClient(nativeGiftStageProofUrl(p,"STATION"),p,new AbortController().signal,async()=>{assert.fail("wrong surface must not fetch")}));
});
