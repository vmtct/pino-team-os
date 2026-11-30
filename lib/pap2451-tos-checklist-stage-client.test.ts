import test from "node:test";
import assert from "node:assert/strict";
import {checklistTosStageLocation,checklistTosProofRequest,verifyTosChecklistStageClient,type TosChecklistStageProof} from "./pap2451-tos-checklist-stage-client";
const proof:TosChecklistStageProof={surface:"TOS",actorId:"11111111-1111-7111-8111-111111111111",centerId:"22222222-2222-7222-8222-222222222222",runningClassId:"33333333-3333-7333-8333-333333333333",localDate:"2026-11-29"};
const base="https://tos.staging.pinohouse.art",url=new URL(base+"/tos/classroom/"+proof.runningClassId+"/"+proof.localDate+"/opening?centerId="+proof.centerId);
const api=new URL(base+"/api/workforce/checklist-review-admission?"+new URLSearchParams({centerId:proof.centerId,runningClassId:proof.runningClassId,localDate:proof.localDate}));
test("Checklist protected proof is exact host, canonical occurrence and explicit Center only",()=>{
 assert.equal(checklistTosStageLocation(url,proof),true);
 for(const bad of [url.href+"&review=1",url.href+"&centerId="+proof.centerId,url.href+"#x",url.href.replace(base,"https://other.invalid"),url.href.replace(proof.runningClassId,"RUNNING-CLASS-MOCK-001")])assert.equal(checklistTosStageLocation(new URL(bad),proof),false);
 assert.deepEqual(checklistTosProofRequest(api),{centerId:proof.centerId,runningClassId:proof.runningClassId,localDate:proof.localDate});
 for(const bad of [api.href+"&actorId="+proof.actorId,api.href+"&localDate="+proof.localDate,api.href.replace("2026-11-29","2026-02-30"),api.href.replace(base,"https://other.invalid")])assert.equal(checklistTosProofRequest(new URL(bad)),null);
});
test("Client rechecks server read-only proof and fails closed on identity/scope/response mismatch",async()=>{
 const signal=new AbortController().signal;
 const valid:typeof fetch=async(input,init)=>{assert.equal(input,api.pathname+api.search);assert.equal(init?.method,"GET");assert.equal(init?.credentials,"same-origin");assert.equal(init?.cache,"no-store");return Response.json({data:proof})};
 await verifyTosChecklistStageClient(url,proof,signal,valid);
 for(const data of [{...proof,actorId:proof.centerId},{...proof,localDate:"2026-11-30"},{...proof,unexpected:true}])await assert.rejects(verifyTosChecklistStageClient(url,proof,signal,async()=>Response.json({data})));
 await assert.rejects(verifyTosChecklistStageClient(url,proof,signal,async()=>Response.json({}, {status:403})));
});
