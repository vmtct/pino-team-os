import test from "node:test";
import assert from "node:assert/strict";
import {checklistCapabilityRequest,decodeChecklistCapability,readChecklistCapability,checklistCapabilityPorts,type ExpectedChecklistContext} from "./checklist-configuration-capability";
import {loadHoChecklistRuntime,loadBoChecklistRuntime,catalogView,catalogManage,assignmentView,assignmentManage} from "./checklist-configuration-session";
import {createCatalogCommand,assignmentCommand,parseAssignmentConfiguration} from "./checklist-configuration-contract";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={centerId:id(1),runningClassId:id(2)},actorId=id(3),item={itemId:id(4),label:"Desk",mode:"CHECK" as const,status:"DRAFT" as const,version:1};
const ho={surface:"HO",environment:"staging",actorId,epoch:7} as const;
const bo={...ho,surface:"BO",scope} as const;
const rawHo={surface:"HO",actorId,environment:"staging",mode:"CHECKLIST_V1",permissionKeys:[catalogView,catalogManage]};
const rawBo={...rawHo,surface:"BO",scope,permissionKeys:[assignmentView,assignmentManage]};
const failure=/CHECKLIST_(CAPABILITY|RUNTIME)_UNVERIFIED/;
const signal=new AbortController().signal;
test("PAP-2439 exact Core capability descriptor, scope and stable actor journal namespace",()=>{
 assert.deepEqual(checklistCapabilityRequest(ho),{method:"GET",surface:"HO",path:"ho/checklist/capabilities",url:"/api/ho/checklist/capabilities"});
 const path="running-classes/"+scope.runningClassId+"/checklist/capabilities";
 assert.deepEqual(checklistCapabilityRequest(bo),{method:"GET",surface:"BO",path,url:"/api/bo/delivery/"+path+"?centerId="+scope.centerId,resource:{centerId:scope.centerId}});
 const first=decodeChecklistCapability(rawHo,ho),second=decodeChecklistCapability(rawHo,{...ho,epoch:8});
 assert.equal(first.operationScope,second.operationScope);assert.notEqual(first.epoch,second.epoch);
 assert.notEqual(first.operationScope,decodeChecklistCapability({...rawHo,actorId:id(9)},{...ho,actorId:id(9)}).operationScope);
 assert.notEqual(first.operationScope,decodeChecklistCapability({...rawHo,environment:"development"},{...ho,environment:"development"}).operationScope);
 assert.notEqual(first.operationScope,decodeChecklistCapability(rawBo,bo).operationScope);
});
test("PAP-2439 capability must match admitted actor, environment, surface, scope and exact feature keys",()=>{
 for(const row of [{...rawHo,actorId:id(9)},{...rawHo,environment:"development"},{...rawHo,surface:"BO"},{...rawHo,mode:"HOLD"},{...rawHo,permissionKeys:[catalogManage]},{...rawHo,permissionKeys:[catalogView,catalogView]},{...rawHo,permissionKeys:[catalogView,"preview"]},{...rawHo,token:"not-allowed"}])assert.throws(()=>decodeChecklistCapability(row,ho),failure);
 assert.throws(()=>decodeChecklistCapability({...rawBo,scope:{...scope,centerId:id(9)}},bo),failure);
 assert.throws(()=>decodeChecklistCapability({...rawBo,scope:{...scope,runningClassId:id(9)}},bo),failure);
 assert.throws(()=>checklistCapabilityRequest({...ho,actorId:"unverified"}),failure);
 assert.throws(()=>checklistCapabilityRequest({...ho,environment:"production"} as unknown as ExpectedChecklistContext),failure);
});
test("PAP-2439 read rejects noncanonical envelope, wrong status and aborted result",async()=>{
 for(const status of [201,401,403,404,409,500,503])await assert.rejects(readChecklistCapability(ho,async()=>({status,body:{data:rawHo}}),signal),failure);
 await assert.rejects(readChecklistCapability(ho,async()=>({status:200,body:{data:rawHo,extra:true}}),signal),failure);
 const cancel=new AbortController();
 await assert.rejects(readChecklistCapability(ho,async()=>{cancel.abort();return {status:200,body:{data:rawHo}};},cancel.signal),/abort/i);
});
test("PAP-2439 provider mode and effective keys independently fence HO write, no fallback",async()=>{
 let receipt=rawHo,reads=0,writes=0;
 const ports=checklistCapabilityPorts(ho,async()=>({status:200,body:{data:receipt}}),async r=>{if(r.command.method==="GET"){reads++;return {status:200,body:{data:[]}};}writes++;return {status:201,body:{data:item}};});
 const proof=await ports.verify(signal),journal={read:async()=>null,claim:async()=>true,clear:async()=>true};
 assert.equal((proof as {surface:string}).surface,"HO");
 const ready=await loadHoChecklistRuntime(decodeChecklistCapability(rawHo,ho) as Extract<ReturnType<typeof decodeChecklistCapability>,{surface:"HO"}>,ports,journal,signal);
 receipt={...rawHo,mode:"BRIDGE"};
 await assert.rejects(ready.ports.write(createCatalogCommand({label:item.label,mode:item.mode,status:item.status},"request-123"),signal),failure);
 assert.equal(writes,0);assert.equal(reads,1);
});
test("PAP-2439 BO read-only receipt preserves exact scope and does not admit configuration mutation",async()=>{
 const row={...rawBo,permissionKeys:[assignmentView]},configuration={assignment:{...scope,version:0,itemIds:[]},catalog:[{...item,status:"PUBLISHED"}]};
 let writes=0;
 const ports=checklistCapabilityPorts(bo,async()=>({status:200,body:{data:row}}),async r=>{if(r.command.method!=="GET")writes++;return {status:200,body:{data:configuration}};});
 const proof=decodeChecklistCapability(row,bo);
 assert.equal(proof.surface,"BO");if(proof.surface!=="BO")throw Error("Wrong surface");
 const ready=await loadBoChecklistRuntime(proof,ports,signal);
 assert.equal(ready.writable,false);
 await assert.rejects(ready.ports.save(assignmentCommand(parseAssignmentConfiguration(ready.configuration,scope),scope,[item.itemId]),signal),failure);
 assert.equal(writes,0);
});
