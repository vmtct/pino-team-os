import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {boChecklistContext,readBoChecklistAdmission} from "./checklist-bo-admission";
import {browserChecklistPorts,checklistExpectedPrincipalHeader} from "./checklist-configuration-browser";
import {assignmentView,assignmentManage,checklistRuntimeWritable} from "./checklist-configuration-session";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const actor=id(1),center=id(2),classId=id(3);
test("PAP-2489 BO context admits only real selected Center/class and current actor",()=>{
 const good=boChecklistContext(actor,center,classId,center,1,0);
 assert.deepEqual(good,{surface:"BO",actorId:actor,environment:"staging",epoch:1,scope:{centerId:center,runningClassId:classId}});
 assert.equal(boChecklistContext(actor,center,classId,center,1,2)?.epoch,3);
 for(const [a,c,r,rc,v,e] of [[undefined,center,classId,center,1,0],[actor,center,classId,id(9),1,0],[actor,center,"RUNNING-CLASS-MOCK-001",center,1,0],[actor,"bad",classId,"bad",1,0],[actor,center,classId,center,0,0],[actor,center,classId,center,1,-1]] as const)assert.equal(boChecklistContext(a,c,r,rc,v,e),null);
});
test("PAP-2489 BO tab requires current exact authenticated capability; deny scope, actor, mode and stale proof",async()=>{
 const context=boChecklistContext(actor,center,classId,center,1,0)!;
 const receipt={surface:"BO",actorId:actor,environment:"staging",mode:"CHECKLIST_V1",permissionKeys:[assignmentView,assignmentManage],scope:context.scope};
 const ports=(body:unknown,status=200)=>browserChecklistPorts(context,async(input,init)=>{
  assert.equal(String(input),"/api/bo/delivery/running-classes/"+classId+"/checklist/capabilities?centerId="+center);
  assert.equal(init?.method,"GET");assert.equal(new Headers(init?.headers).get(checklistExpectedPrincipalHeader),actor);
  return Response.json({data:body},{status});
 });
 const signal=new AbortController().signal;
 const good=await readBoChecklistAdmission(context,ports(receipt),signal);
 assert.equal(checklistRuntimeWritable(good),true);
 assert.equal(checklistRuntimeWritable(await readBoChecklistAdmission(context,ports({...receipt,mode:"BRIDGE"}),signal)),false);
 for(const change of [{actorId:id(8)},{scope:{...context.scope,centerId:id(8)}},{scope:{...context.scope,runningClassId:id(8)}},{mode:"HOLD"},{permissionKeys:[assignmentManage]}]){
  await assert.rejects(readBoChecklistAdmission(context,ports({...receipt,...change}),signal));
 }
 await assert.rejects(readBoChecklistAdmission(context,ports(receipt,403),signal));
 const stale={...good,epoch:0};
 await assert.rejects(readBoChecklistAdmission(context,{...ports(receipt),verify:async()=>stale},signal));
 const aborted=new AbortController();aborted.abort();
 await assert.rejects(readBoChecklistAdmission(context,ports(receipt),aborted.signal));
});
test("PAP-2489 native BO detail mounts only a capability-admitted real class, not a fixture",()=>{
 const page=readFileSync("app/bo/running-classes/page.tsx","utf8"),entry=readFileSync("app/bo/running-classes/RunningClassNativeEntry.tsx","utf8"),workspace=readFileSync("app/bo/components/registration/BoRegistrationWorkspace.tsx","utf8"),detail=readFileSync("app/bo/components/registration/BoFullDetail.tsx","utf8"),hook=readFileSync("app/bo/running-classes/useBoChecklistAdmission.ts","utf8");
 assert.match(page,/if\(configuredChecklistRuntime\(env\)\)return <RunningClassNativeEntry expectedActorId=\{actor\.userId\} checklistRuntime\/>/);
 assert.match(entry,/runningClassChecklistActorId:checklistRuntime\?expectedActorId:undefined/);
 assert.match(workspace,/runningClassChecklistActorId=\{liveReady\?source\.runningClassChecklistActorId:undefined\}/);
 assert.match(detail,/useBoChecklistAdmission\(runningClassChecklistActorId,centerReady\?centerId:"",!reviewOnly&&!runningClassReview&&runningClassLive\?classRecord:undefined\)/);
 assert.match(detail,/activeTab === "Checklist" && liveChecklist/);
 assert.match(detail,/<ChecklistAssignmentRuntimeBoundary/);
 assert.match(hook,/state\?\.binding===binding/);
 assert.match(hook,/return\(\)=>controller\.abort\(\)/);
});
