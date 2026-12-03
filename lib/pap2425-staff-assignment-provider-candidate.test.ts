import test from "node:test";
import assert from "node:assert/strict";
import {TddRegistry} from "./workspace-schema";
import {staffMissionFields,staffMissionQuery,staffMissionReadDefinition,staffMissionReadPermission,staffMissionReadProvider} from "../app/bo/missions/staff-assignment-provider-candidate";
const id=(n:number)=>"01990000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),at="2026-11-29T00:00:00.000Z",scope={surface:"BO" as const,centerId:center},signal=new AbortController().signal;
const item=(n:number,status:"ASSIGNED"|"COMPLETED"|"CANCELLED"="ASSIGNED",version=1)=>({id:id(n),missionId:id(900),missionCode:"TRAIN",missionName:"Training",plsValueSnapshot:60,status,version,assignedAt:at,updatedAt:at,staffMemberId:id(901),staffDisplayLabel:"Staff One",cancelWindowOpen:status==="ASSIGNED"&&version===1});
const reply=(items:unknown[],nextCursor:string|null=null)=>Response.json({data:{items,nextCursor}});
test("candidate schema reuses approved Missions anatomy with Staff permission only; no inline edits or student tabs",()=>{
 const registry=new TddRegistry();
 const schema=registry.register({...staffMissionReadDefinition,data:{id:"test",list:async()=>({rows:[],total:0}),detail:async()=>null}});
 assert.equal(schema.key,"missions");assert.equal(schema.capabilities.read,staffMissionReadPermission);
 assert.ok(staffMissionFields.every(f=>f.permission===staffMissionReadPermission&&f.readOnly&&!f.capabilities.inlineEdit));
 assert.equal(schema.table.inlineEdit.enabled,false);assert.deepEqual(schema.actions,[]);assert.deepEqual(schema.detail.businessTabs,[]);
 assert.equal(schema.capabilities.edit,undefined);assert.equal(staffMissionReadProvider.mutation,undefined);
});
test("canonical Staff records use one Center-bound local-ui list; exact keyset, no invented Student/C1/audit fields",async()=>{
 const rows=Array.from({length:100},(_,i)=>item(10+i));
 const calls:string[]=[];
 const result=await staffMissionReadProvider.list(staffMissionQuery,scope,async(url,init)=>{
  calls.push(String(url));assert.equal(init?.method,"GET");assert.equal(init?.cache,"no-store");
  return calls.length===1?reply(rows,id(109)):reply([item(110,"COMPLETED",2)]);
 },signal);
 assert.equal(result.total,101);assert.equal(result.records.length,101);assert.ok(calls[1]?.includes("afterId="+id(109)));
 const last=result.records.at(-1)!;assert.equal(last.centerId,center);assert.equal(last.version,"2");assert.equal(last.row.student,"Staff One");
 assert.equal(last.row.category,"Staff Training");assert.equal(last.row.executionStatus,"Hoàn tất");assert.equal(last.row.executionVersion,null);
 assert.equal(last.row.context,null);assert.equal(last.row.createdBy,"—");assert.equal(last.row.updatedBy,"—");assert.equal("staffMemberId" in last.row,false);assert.equal("personId" in last.row,false);
});
test("exact detail, absence and authorization fail closed; cancelled date not inferred from updatedAt",async()=>{
 const found=await staffMissionReadProvider.detail(id(10),scope,async()=>reply([item(10,"CANCELLED",2)]),signal);
 assert.equal(found?.version,"2");assert.equal(found?.row.executionStatus,null);assert.equal(found?.row.cancelledAt,null);
 assert.equal(await staffMissionReadProvider.detail(id(10),scope,async()=>new Response(null,{status:404}),signal),null);
 await assert.rejects(()=>staffMissionReadProvider.detail(id(10),scope,async()=>reply([item(11)]),signal));
 await assert.rejects(()=>staffMissionReadProvider.detail(id(10),scope,async()=>new Response(null,{status:403}),signal));
 await assert.rejects(()=>staffMissionReadProvider.list(staffMissionQuery,scope,async()=>new Response(null,{status:403}),signal));
});
test("no partial success on wrong Center/surface, abort, or repeated page",async()=>{
 let calls=0;const rows=Array.from({length:100},(_,i)=>item(10+i));
 const fetcher:typeof fetch=async()=>{calls++;return reply(rows,id(109));};
 await assert.rejects(()=>staffMissionReadProvider.list(staffMissionQuery,{surface:"HO"},fetcher,signal));assert.equal(calls,0);
 const aborted=new AbortController();aborted.abort();await assert.rejects(()=>staffMissionReadProvider.list(staffMissionQuery,scope,fetcher,aborted.signal));assert.equal(calls,0);
 await assert.rejects(()=>staffMissionReadProvider.list(staffMissionQuery,scope,fetcher,signal));assert.equal(calls,2);
});
