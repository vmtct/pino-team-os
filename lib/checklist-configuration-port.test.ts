import test from "node:test";
import assert from "node:assert/strict";
import {configurationRoute,configurationCommand,catalogConfigurationPorts,assignmentConfigurationPorts,type ConfigurationRequest} from "./checklist-configuration-port";
import {createCatalogCommand,updateCatalogCommand,assignmentCommand} from "./checklist-configuration-contract";
import {saveVerifiedAssignment} from "./checklist-assignment-runtime";
import {saveVerifiedCatalog} from "./checklist-catalog-runtime";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={centerId:id(1),runningClassId:id(2)},itemId=id(3);
const a={itemId,label:"Desk",mode:"CHECK" as const,status:"PUBLISHED" as const,version:1};
const input={label:a.label,mode:a.mode,status:a.status};
const ho="/api/ho/checklist",bo="/api/bo/delivery/running-classes/"+scope.runningClassId+"/checklist?centerId="+scope.centerId;
const fail=/CHECKLIST_CONFIGURATION_(?:PORT_)?UNVERIFIED/;
test("PAP-2439 exact distinct configuration route namespace and Center mapping",()=>{
 assert.deepEqual(configurationRoute("HO",ho,"GET"),{surface:"HO",method:"GET",url:ho,path:"ho/checklist",status:200});
 const route=configurationRoute("BO",bo,"PATCH")!;
 assert.deepEqual(route.resource,{centerId:scope.centerId});
 assert.deepEqual(route.scope,scope);
 assert.equal(route.path,"running-classes/"+scope.runningClassId+"/checklist");
 for(const url of [bo+"&centerId="+id(9),bo+"&x=1",bo.replace(scope.centerId,"undefined"),bo+"#hash",bo.replace("/checklist","/%63hecklist"),"https://example.invalid"+bo,bo.replace("/api/bo","//api/bo")])assert.equal(configurationRoute("BO",url,"GET"),null);
 for(const [surface,url,method] of [["HO",bo,"GET"],["BO",ho,"GET"],["HO",ho+"?centerId="+scope.centerId,"GET"],["HO",ho+"/"+itemId,"DELETE"],["HO",ho,"PATCH"],["BO",bo,"POST"]])assert.equal(configurationRoute(surface as "HO"|"BO",url!,method!),null);
});
test("PAP-2439 configuration command rejects extra data, unexpected idempotency and forged descriptors",()=>{
 const post=configurationRoute("HO",ho,"POST")!,patch=configurationRoute("HO",ho+"/"+itemId,"PATCH")!,assign=configurationRoute("BO",bo,"PATCH")!;
 assert.deepEqual(configurationCommand(post,input,"request-123"),createCatalogCommand(input,"request-123"));
 assert.deepEqual(configurationCommand(patch,{...input,expectedVersion:1}),updateCatalogCommand(a,input));
 assert.deepEqual(configurationCommand(assign,{expectedVersion:0,itemIds:[itemId]}).resource,{centerId:scope.centerId});
 assert.throws(()=>configurationCommand(post,{...input,actorId:id(8)},"request-123"),fail);
 assert.throws(()=>configurationCommand(post,input),fail);
 assert.throws(()=>configurationCommand(patch,{...input,expectedVersion:1},"request-123"),fail);
 assert.throws(()=>configurationCommand(assign,{expectedVersion:0,itemIds:[itemId,itemId]}),fail);
 assert.throws(()=>configurationCommand(assign,{expectedVersion:0,itemIds:[itemId],centerId:id(8)}),fail);
 assert.throws(()=>configurationCommand({...assign,resource:{centerId:id(8)}},{expectedVersion:0,itemIds:[]}),fail);
});
test("PAP-2439 catalog port requires exact status, original create key and fresh catalog readback",async()=>{
 const calls:ConfigurationRequest[]=[],signal=new AbortController().signal;
 const ports=catalogConfigurationPorts(async(r,s)=>{assert.equal(s,signal);calls.push(r);return r.command.method==="POST"?{status:201,body:{data:a}}:{status:200,body:{data:[a]}};});
 const result=await saveVerifiedCatalog([],input,{kind:"CREATE",key:"request-123"},ports,signal);
 assert.deepEqual(result.saved,a);assert.equal(calls[0]?.command.idempotencyKey,"request-123");assert.equal(calls[1]?.command.method,"GET");
 for(const status of [200,401,403,404,409,503]){
  const rejected=catalogConfigurationPorts(async()=>({status,body:{data:a}}));
  await assert.rejects(rejected.write(createCatalogCommand(input,"request-123"),signal),fail);
 }
 const extra=catalogConfigurationPorts(async()=>({status:200,body:{data:[a],other:true}}));
 await assert.rejects(extra.read(signal),fail);
});
test("PAP-2439 assignment port enforces fixed Center/class and ordered CAS, no fallback or post-abort success",async()=>{
 const prior={assignment:{...scope,version:0,itemIds:[]},catalog:[a]},saved={...scope,version:1,itemIds:[itemId]},current={assignment:saved,catalog:[a]};
 const calls:ConfigurationRequest[]=[],signal=new AbortController().signal;
 const ports=assignmentConfigurationPorts(async r=>{calls.push(r);return r.command.method==="PATCH"?{status:200,body:{data:saved}}:{status:200,body:{data:current}};},scope);
 assert.deepEqual(await saveVerifiedAssignment(scope,prior,[itemId],ports,signal),current);
 assert.deepEqual(calls.map(r=>r.command),[assignmentCommand(prior,scope,[itemId]),{method:"GET",path:"running-classes/"+scope.runningClassId+"/checklist",resource:{centerId:scope.centerId}}]);
 await assert.rejects(ports.read({...scope,centerId:id(8)},signal),fail);
 const other=assignmentConfigurationPorts(async()=>({status:200,body:{data:{...current,assignment:{...saved,runningClassId:id(9)}}}}),scope);
 await assert.rejects(other.read(scope,signal),fail);
 const cancel=new AbortController(),aborted=assignmentConfigurationPorts(async()=>{cancel.abort();return {status:200,body:{data:current}};},scope);
 await assert.rejects(aborted.read(scope,cancel.signal),/abort/i);
 assert.equal(calls.length,2);
});
