import test from "node:test";
import assert from "node:assert/strict";
import {createStaffTrainingMissionCommandCandidate} from "./tos-staff-training-mission-command-candidate";
import {composeStaffTrainingJournalCandidate} from "./tos-staff-training-mission-journal-candidate";
import type {StaffTrainingAssignment} from "./tos-staff-training-mission-contract-candidate";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={actorId:id(1),centerId:id(2),staffMemberId:id(3)},at="2026-12-02T00:00:00.000Z";
const a:StaffTrainingAssignment={id:id(4),missionId:id(5),missionCode:"TRAIN",missionName:"Training",plsValueSnapshot:30,status:"ASSIGNED",version:1,assignedAt:at,updatedAt:at,staffMemberId:scope.staffMemberId,staffDisplayLabel:"QA",cancelWindowOpen:true};
const receipt={id:a.id,centerId:scope.centerId,missionId:a.missionId,staffMemberId:a.staffMemberId,missionVersion:1,plsValueSnapshot:30,assignedAt:at,missionCode:a.missionCode,missionName:a.missionName};
type Attempt=ReturnType<ReturnType<typeof createStaffTrainingMissionCommandCandidate>["prepareRegister"]>;
const signal=()=>new AbortController().signal;
function fixture(){
 let pending:Attempt|null=null,ambiguous=true,wrong=false;
 const calls:unknown[]=[];
 const verify=async()=>{};
 const command=()=>createStaffTrainingMissionCommandCandidate(scope,{verify,call:async r=>{calls.push(r);if(ambiguous)throw Error("ambiguous");return {status:200,body:{data:receipt}};},detail:async()=>wrong?{...a,missionId:id(99)}:a});
 const journal={read:async()=>pending,reserve:async (v:Attempt)=>{if(pending)return false;pending=v;return true;},complete:async(v:Attempt)=>{assert.deepEqual(v,pending);pending=null;}};
 const make=()=>composeStaffTrainingJournalCandidate(command(),journal,verify);
 return {make,calls,allow:()=>{ambiguous=false;},wrong:(v:boolean)=>{wrong=v;},pending:()=>pending};
}
test("ambiguous write survives reconstruction and no fresh nonce may replace it",async()=>{
 const f=fixture(),c=f.make();
 await assert.rejects(c.register(a.missionId,id(20),signal()),/ambiguous/);
 assert.equal(f.calls.length,1);
 const reopened=f.make(),pending=await reopened.read(signal());assert.ok(pending);
 await assert.rejects(reopened.register(a.missionId,id(21),signal()));
 await assert.rejects(reopened.reconcile({...pending,key:"staff-training-v1:"+id(21)},signal()));
 assert.equal(f.calls.length,1);f.allow();
 assert.equal((await reopened.reconcile(pending,signal())).assignment.id,a.id);
 assert.deepEqual(f.calls[0],f.calls[1]);assert.equal(await reopened.read(signal()),null);
});
test("bad readback retains pending; only verified result clears journal",async()=>{
 const f=fixture();f.allow();f.wrong(true);
 const c=f.make();await assert.rejects(c.register(a.missionId,id(22),signal()));
 const pending=await c.read(signal());assert.ok(pending);f.wrong(false);
 await c.reconcile(pending,signal());assert.equal(f.pending(),null);
});
test("two compositions reserve one fresh sender only",async()=>{
 const f=fixture(),p=f.make(),q=f.make();f.allow();
 const result=await Promise.allSettled([p.register(a.missionId,id(23),signal()),q.register(a.missionId,id(24),signal())]);
 assert.equal(result.filter(r=>r.status==="fulfilled").length,1);assert.equal(f.calls.length,1);
});
