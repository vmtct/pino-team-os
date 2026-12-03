import test from "node:test";
import assert from "node:assert/strict";
import {createStaffMissionReadClient,StaffMissionReadError} from "./staff-mission-read-client-candidate";
const id=(n:number)=>"01990000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),assignment=id(2),mission=id(3),staff=id(4),at="2026-11-29T00:00:00.000Z";
const row={id:assignment,missionId:mission,missionCode:"TRAIN",missionName:"Training",plsValueSnapshot:60,status:"ASSIGNED",version:3,assignedAt:at,updatedAt:at,staffMemberId:staff,staffDisplayLabel:"Staff One",cancelWindowOpen:false};
const catalog={id:mission,code:"TRAIN",name:"Training",version:4,plsValue:90,reconciliation:"READY",prerequisiteMissionId:null};
const signal=new AbortController().signal;
const page=(items:unknown[])=>({items,nextCursor:null});
function fixture(data:unknown,status=200){
 const calls:{url:string;init?:RequestInit}[]=[];
 const api=createStaffMissionReadClient(async(url,init)=>{calls.push({url:String(url),init});return Response.json({data},{status});});
 return {api,calls};
}
test("TOS catalog and own assignments preserve distinct current and snapshot values",async()=>{
 const x=fixture(page([catalog]));
 const cat=await x.api.tosCatalog(center,{limit:10},signal);
 assert.equal(cat.items[0]?.plsValue,90);assert.equal("eligible" in cat.items[0]!,false);
 assert.equal(x.calls[0]?.url,"/api/tos-learning/learning/staff-mission-catalog?centerId="+center+"&limit=10");
 const y=fixture(page([row]));const own=await y.api.tosAssignments(center,{},signal);
 assert.equal(own.items[0]?.plsValueSnapshot,60);assert.equal(own.items[0]?.cancelWindowOpen,false);
 assert.equal(y.calls[0]?.init?.credentials,"same-origin");assert.equal(y.calls[0]?.init?.redirect,"error");
});
test("BO read uses canonical Staff presentation and exact detail; no classroom data",async()=>{
 const x=fixture(page([row]));const list=await x.api.boAssignments(center,{},signal);
 assert.deepEqual(list.items[0]?.presentation,{category:"Staff Training",subject:{kind:"Staff",displayName:"Staff One"},status:"ASSIGNED",execution:"IN_PROGRESS"});
 const detail=await x.api.boDetail(center,assignment,signal);assert.equal(detail.assignment.id,assignment);
 assert.equal(x.calls[1]?.url,"/api/bo/learning/staff-mission-assignments/"+assignment+"?centerId="+center);
 await assert.rejects(()=>x.api.boDetail(center,id(99),signal));
});
test("invalid scope, abort and denied read do not create empty successful projections",async()=>{
 const x=fixture(page([row]));await assert.rejects(()=>x.api.boAssignments("bad",{},signal));assert.equal(x.calls.length,0);
 const ctrl=new AbortController();ctrl.abort();await assert.rejects(()=>x.api.tosAssignments(center,{},ctrl.signal));assert.equal(x.calls.length,0);
 const y=fixture(null,403);await assert.rejects(()=>y.api.tosAssignments(center,{},signal),e=>e instanceof StaffMissionReadError&&e.status===403);
 const z=fixture(page([{...row,personId:id(99)}]));await assert.rejects(()=>z.api.tosAssignments(center,{},signal));
});
