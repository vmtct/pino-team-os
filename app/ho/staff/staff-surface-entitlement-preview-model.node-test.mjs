import test from "node:test";
import assert from "node:assert/strict";
import {canDraft,propose,proposalReadback,presentProjection,sample,sampleProjection} from "./staff-surface-entitlement-preview-model.ts";
const clone=()=>structuredClone(sample);
const at="2026-12-11T03:10:00.000Z";
test("explicit active Center draft; old roles and projection untouched",()=>{
 const f=clone(),before=JSON.stringify(f),p=propose(f,{boCenters:["M1-B","M1-A"],tosEntry:true,tosCenters:["M1-B"]});
 assert.ok(p);assert.deepEqual(p.proposed.boCenters,["M1-A","M1-B"]);assert.equal(p.legacyRetained,true);assert.equal(p.runtimeAuthority,false);assert.equal(JSON.stringify(f),before);
 assert.deepEqual(presentProjection(f,sampleProjection,at).boCenters,["M1-A"]);
 assert.equal(proposalReadback(f,p,structuredClone(p)),true);
});
test("Founder read-only, self, inactive, non-Founder and real-looking fixture fail",()=>{
 for(const patch of [{targetProtectedFounder:true},{subjectId:sample.actorId},{activeAccount:false},{actorProtectedFounder:false},{mode:"LIVE"},{subjectId:"real-user"}]){
  const f={...clone(),...patch};assert.equal(canDraft(f),false);assert.equal(propose(f,f.current),null);
 }
});
test("no wildcard, duplicate or inactive Center; separate TOS entry and Staff prerequisite",()=>{
 const f=clone();for(const d of [{boCenters:["*"],tosEntry:false,tosCenters:[]},{boCenters:["M1-C"],tosEntry:false,tosCenters:[]},{boCenters:["M1-A","M1-A"],tosEntry:true,tosCenters:[]},{boCenters:[],tosEntry:false,tosCenters:["M1-A"]}])assert.equal(propose(f,d),null);
 assert.equal(propose({...f,activeStaff:false},{boCenters:[],tosEntry:true,tosCenters:[]}),null);
 assert.ok(propose(f,{boCenters:["M1-B"],tosEntry:false,tosCenters:[]}));
});
test("readback requires exact subject, revision, proposal, no replay on unknown",()=>{
 const f=clone(),p=propose(f,f.current);assert.ok(p);assert.equal(proposalReadback(f,p,null),false);assert.equal(proposalReadback({...f,revision:2},p,p),false);assert.equal(proposalReadback({...f,subjectId:"M1-OTHER"},p,p),false);assert.equal(proposalReadback(f,p,{...p,runtimeAuthority:true}),false);
});
test("Core projection only: stale, unknown, mismatched, inactive scopes hide display",()=>{
 const f=clone();for(const p of [null,{...sampleProjection,subjectId:"M1-OTHER"},{...sampleProjection,revision:2},{...sampleProjection,expiresAt:at},{...sampleProjection,boCenters:["M1-C"]},{...sampleProjection,mode:"LIVE"}]){
  const v=presentProjection(f,p,at);assert.equal(v.known,false);assert.deepEqual(v.boCenters,[]);assert.equal(v.tos,false);assert.equal(v.runtimeAuthority,false);
 }
});
test("TOS self-service outside duty; no task inference from draft, role or BO scope",()=>{
 const f=clone(),v=presentProjection(f,sampleProjection,at);assert.equal(v.tos,true);assert.equal(v.selfService,true);assert.deepEqual(v.duty,[]);assert.equal(v.ho,false);
 const d=presentProjection(f,{...sampleProjection,tos:false,selfService:true,duty:[{centerId:"M1-A",label:"Teacher"}]},at);assert.equal(d.selfService,false);assert.deepEqual(d.duty,[]);
 assert.equal(presentProjection(f,{...sampleProjection,ho:true},at).ho,false);
});
