import test from "node:test";
import assert from "node:assert/strict";
import {createStaffTrainingMissionReaderCandidate,projectStaffTrainingStatus} from "./tos-staff-training-mission-contract-candidate";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={centerId:id(1),staffMemberId:id(2)},at="2026-12-02T00:00:00.000Z";
const mission={id:id(3),code:"TRAIN",name:"Training",version:1,plsValue:30,reconciliation:"READY",prerequisiteMissionId:null};
const a={id:id(4),missionId:id(3),missionCode:"TRAIN",missionName:"Training",plsValueSnapshot:30,status:"ASSIGNED",version:1,assignedAt:at,updatedAt:at,staffMemberId:id(2),staffDisplayLabel:"QA Staff",cancelWindowOpen:true};
const response=(items:unknown[],nextCursor:unknown=null)=>({status:200,body:{data:{items,nextCursor}}});
const signal=()=>new AbortController().signal;
test("canonical catalog and own assignment pass; no legacy eligibility or qualification",async()=>{
 const requests:unknown[]=[];const c=createStaffTrainingMissionReaderCandidate(scope,async r=>{requests.push(r);return response(r.path.endsWith("catalog")?[mission]:[a]);},async()=>{});
 assert.deepEqual((await c.catalog(signal())).items,[mission]);const row=(await c.assignments(signal())).items[0]!;
 assert.deepEqual(projectStaffTrainingStatus(row),{assignmentId:a.id,missionId:a.missionId,status:"ASSIGNED",version:1,cancelWindowOpen:true,plsValueSnapshot:30});
 assert.deepEqual(requests,[{method:"GET",path:"learning/staff-mission-catalog",body:{centerId:scope.centerId,limit:50}},{method:"GET",path:"learning/staff-mission-assignments",body:{centerId:scope.centerId,limit:50}}]);
});
test("foreign Staff, forged Person or impossible cancellation deny",async()=>{
 for(const bad of [{...a,staffMemberId:id(8)},{...a,personId:id(9)},{...a,status:"COMPLETED"},{...a,version:2}]){
  const c=createStaffTrainingMissionReaderCandidate(scope,async()=>response([bad]),async()=>{});
  await assert.rejects(c.assignments(signal()));
 }
});
test("strict cursor, page ordering and scope recheck",async()=>{
 for(const [rows,cursor] of [[[mission,mission],null],[[mission],id(9)]] as const){
  const c=createStaffTrainingMissionReaderCandidate(scope,async()=>response([...rows],cursor),async()=>{});
  await assert.rejects(c.catalog(signal(),2));
 }
 let checks=0;
 const c=createStaffTrainingMissionReaderCandidate(scope,async()=>response([mission]),async()=>{if(++checks===2)throw Error("scope changed");});
 await assert.rejects(c.catalog(signal()),/scope changed/);
});

test("exact own assignment readback uses only Center and canonical assignment path",async()=>{
 const requests:unknown[]=[];
 const c=createStaffTrainingMissionReaderCandidate(scope,async r=>{requests.push(r);return response([a]);},async()=>{});
 assert.deepEqual(await c.detail(a.id,signal()),a);
 assert.deepEqual(requests,[{method:"GET",path:"learning/staff-mission-assignments/"+a.id,body:{centerId:scope.centerId}}]);
 for(const rows of [[],[{...a,id:id(8)}],[{...a,staffMemberId:id(9)}]]){
  const bad=createStaffTrainingMissionReaderCandidate(scope,async()=>response(rows),async()=>{});
  await assert.rejects(bad.detail(a.id,signal()));
 }
});
