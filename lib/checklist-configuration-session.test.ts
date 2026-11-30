import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseChecklistRuntimeProof,checklistRuntimeWritable,loadHoChecklistRuntime,loadBoChecklistRuntime,catalogView,catalogManage,assignmentView,assignmentManage,type HoChecklistProof,type BoChecklistProof,type ChecklistRuntimePorts} from "./checklist-configuration-session";
import {createCatalogCommand,assignmentCommand} from "./checklist-configuration-contract";
import type {CatalogCreateJournal} from "./checklist-catalog-runtime";
import {checklistProofKey,currentChecklistLoad} from "./checklist-runtime-load";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={centerId:id(1),runningClassId:id(2)},item={itemId:id(3),label:"Desk",mode:"CHECK" as const,status:"DRAFT" as const,version:1};
const input={label:item.label,mode:item.mode,status:item.status};
const ho:HoChecklistProof={surface:"HO",operationScope:"synthetic-ho",epoch:1,mode:"CHECKLIST_V1",permissionKeys:[catalogView,catalogManage]};
const bo:BoChecklistProof={surface:"BO",operationScope:"synthetic-bo",epoch:1,mode:"CHECKLIST_V1",permissionKeys:[assignmentView,assignmentManage],scope};
const journal:CatalogCreateJournal={read:async()=>null,claim:async()=>true,clear:async()=>true},fail=/CHECKLIST_RUNTIME_UNVERIFIED/;
test("PAP-2439 runtime accepts only exact current real feature capabilities and mode",()=>{
 assert.equal(checklistRuntimeWritable(ho),true);
 assert.equal(checklistRuntimeWritable({...ho,mode:"BRIDGE"}),false);
 assert.equal(checklistRuntimeWritable({...ho,permissionKeys:[catalogView]}),false);
 assert.throws(()=>parseChecklistRuntimeProof({...ho,permissionKeys:["preview"]}),fail);
 assert.throws(()=>parseChecklistRuntimeProof({...ho,permissionKeys:[catalogManage]}),fail);
 assert.throws(()=>parseChecklistRuntimeProof({...bo,scope:{...scope,centerId:"foreign"}}),fail);
 assert.throws(()=>parseChecklistRuntimeProof({...ho,mode:"HOLD"}),fail);
});
test("PAP-2439 HO runtime loads real catalog and pending journal before render, BRIDGE forbids writes",async()=>{
 const bridge:HoChecklistProof={...ho,mode:"BRIDGE"},signal=new AbortController().signal;
 let requests=0,verifies=0,journals=0;
 const ports:ChecklistRuntimePorts={verify:async()=>{verifies++;return bridge;},request:async()=>{requests++;return {status:200,body:{data:[item]}};}};
 const ready=await loadHoChecklistRuntime(bridge,ports,{...journal,read:async()=>{journals++;return null;}},signal);
 assert.deepEqual(ready.catalog,[item]);assert.deepEqual(ready.permissionKeys,[catalogView]);
 assert.equal(journals,1);assert.equal(verifies,3);assert.equal(requests,1);
 await assert.rejects(ready.ports.write(createCatalogCommand(input,"request-123"),signal),fail);
 assert.equal(requests,1);
 await assert.rejects(loadHoChecklistRuntime(bridge,ports,{...journal,read:async()=>{throw Error("storage denied");}},signal),/storage denied/);
});
test("PAP-2439 scope, capability or epoch change denies even a correct provider response",async()=>{
 let current:unknown=ho,requests=0;
 const life=new AbortController();
 const ports:ChecklistRuntimePorts={verify:async()=>current,request:async()=>{requests++;return {status:200,body:{data:[item]}};}};
 const ready=await loadHoChecklistRuntime(ho,ports,journal,life.signal);
 current={...ho,epoch:2};await assert.rejects(ready.ports.read(life.signal),fail);assert.equal(requests,1);
 current=ho;
 const changed={...ports,request:async()=>{current={...ho,permissionKeys:[catalogView]};return {status:200,body:{data:[item]}};}};
 await assert.rejects(loadHoChecklistRuntime(ho,changed,journal,life.signal),fail);
 current=ho;life.abort();await assert.rejects(ready.ports.read(new AbortController().signal),/abort/i);
});
test("PAP-2439 BO runtime loads exact class and Center and freezes writes when mode changes",async()=>{
 const configuration={assignment:{...scope,version:0,itemIds:[]},catalog:[{...item,status:"PUBLISHED" as const}]};
 let current:unknown=bo,requests=0;
 const signal=new AbortController().signal;
 const ports:ChecklistRuntimePorts={verify:async()=>current,request:async()=>{requests++;return {status:200,body:{data:configuration}};}};
 const ready=await loadBoChecklistRuntime(bo,ports,signal);
 assert.equal(ready.writable,true);assert.deepEqual(ready.configuration,configuration);
 current={...bo,scope:{...scope,runningClassId:id(7)}};
 await assert.rejects(ready.ports.save(assignmentCommand(configuration,scope,[item.itemId]),signal),fail);
 assert.equal(requests,1);
 const bridge:BoChecklistProof={...bo,mode:"BRIDGE"};current=bridge;
 const readOnly=await loadBoChecklistRuntime(bridge,ports,signal);
 assert.equal(readOnly.writable,false);
 await assert.rejects(readOnly.ports.save(assignmentCommand(configuration,scope,[item.itemId]),signal),fail);
});
test("PAP-2439 native boundaries do not mount fixture fallback after runtime error",()=>{
 const hoSource=readFileSync("app/ho/checklist/ChecklistRuntimeBoundary.tsx","utf8"),boSource=readFileSync("app/bo/running-classes/ChecklistAssignmentRuntimeBoundary.tsx","utf8");
 assert.match(hoSource,/indexedCatalogCreateJournal\(proof.operationScope\)/);
 assert.match(hoSource,/<RuntimeChecklistContent/);assert.doesNotMatch(hoSource,/<ChecklistContent/);
 assert.match(boSource,/<RuntimeRunningClassChecklistTab/);assert.doesNotMatch(boSource,/<RunningClassChecklistTab/);
 const loader=readFileSync("lib/checklist-runtime-load.ts","utf8"); for(const source of [hoSource,boSource]){assert.match(source,/useChecklistRuntimeLoad\(proofKey,ports,load\)/);assert.match(source,/state.kind==="error"/);assert.doesNotMatch(source,/<button/);}assert.match(loader,/controller.abort\(\)/);assert.match(loader,/return currentChecklistLoad\(binding,state\)/);
});

test("PAP-2439 canonical proof keys remain stable for permission order, but change on actual authority or epoch",()=>{
 assert.equal(checklistProofKey(ho),checklistProofKey({...ho,permissionKeys:[catalogManage,catalogView]}));
 assert.notEqual(checklistProofKey(ho),checklistProofKey({...ho,epoch:2}));
 assert.notEqual(checklistProofKey(ho),checklistProofKey({...ho,mode:"BRIDGE"}));
 assert.notEqual(checklistProofKey(bo),checklistProofKey({...bo,scope:{...scope,centerId:id(9)}}));
});
test("PAP-2439 render fence cannot expose previous ready or error on any new binding",()=>{
 const previous={},next={},again={};
 const ready={binding:previous,result:{kind:"ready" as const,value:"old catalog"}};
 assert.deepEqual(currentChecklistLoad(previous,ready),ready.result);
 for(const binding of [next,again]){
  assert.deepEqual(currentChecklistLoad(binding,ready),{kind:"loading"});
  assert.deepEqual(currentChecklistLoad(binding,{binding:previous,result:{kind:"error"}}),{kind:"loading"});
 }
 assert.deepEqual(currentChecklistLoad(next,null),{kind:"loading"});
});
