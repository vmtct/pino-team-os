import test from "node:test";
import assert from "node:assert/strict";
import {normalizeLessonReference,lessonPreviewUrl,readLessonMapping,writeLessonMapping} from "./bo-private-lesson-client";
const missionId="22222222-2222-7222-8222-222222222222",centerId="11111111-1111-7111-8111-111111111111",reference="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const prior={missionId,reference:null,version:0};
const response=(version:number,ref:string|null=reference)=>Response.json({data:{missionId,reference:ref,version}});
test("only canonical Notion references; no arbitrary navigation",()=>{
 assert.equal(normalizeLessonReference("https://www.notion.so/QA-Chibi-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa?pvs=4"),reference);
 assert.equal(normalizeLessonReference(reference),reference);
 assert.equal(normalizeLessonReference(""),null);
 for(const v of ["https://notion.so.evil.example/"+reference,"http://notion.so/"+reference,"https://user@notion.so/"+reference,"https://www.notion.so/invalid"])assert.equal(normalizeLessonReference(v),undefined);
 assert.equal(lessonPreviewUrl(reference),"https://www.notion.so/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
});
test("field-only CAS and exact readback",async()=>{
 const calls:RequestInit[]=[];
 const fetcher:typeof fetch=async(_url,init)=>{calls.push(init!);return response(1)};
 const result=await writeLessonMapping(fetcher,centerId,prior,reference,"pap2524-test");
 assert.equal(result.state,"verified");assert.equal(calls.length,2);assert.equal(calls[0].method,"PATCH");
 assert.deepEqual(JSON.parse(String(calls[0].body)),{centerId,reference,expectedVersion:0});
 assert.equal(new Headers(calls[0].headers).get("idempotency-key"),"pap2524-test");assert.equal(calls[1].method,"GET");
});
test("conflict is rejected without retry; unavailable read is hidden",async()=>{
 let count=0;const fetcher:typeof fetch=async()=>{count++;return new Response(null,{status:409})};
 assert.equal((await writeLessonMapping(fetcher,centerId,prior,reference,"pap2524-test")).state,"rejected");assert.equal(count,1);
 assert.equal(await readLessonMapping(async()=>new Response(null,{status:403}),centerId,missionId),null);
});
test("ambiguous result is unverified and never reissued",async()=>{
 let count=0;const fetcher:typeof fetch=async()=>{count++;return response(count===1?1:2)};
 assert.equal((await writeLessonMapping(fetcher,centerId,prior,reference,"pap2524-test")).state,"unverified");assert.equal(count,2);
 count=0;assert.equal((await writeLessonMapping(async()=>{count++;return new Response(null,{status:503})},centerId,prior,reference,"pap2524-test")).state,"unverified");assert.equal(count,1);
});
