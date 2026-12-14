import test from "node:test";
import assert from "node:assert/strict";
import {makeRuntimeGiftReviewEvent,projectRuntimeGiftTvOutcome,type RuntimeGiftViewerScope} from "./pap2768-student-house-runtime-event";
import {createRuntimeGiftSession,observeRuntimeGiftVisit,beginRuntimeGiftCommand,completeRuntimeGiftCommand} from "./pap2768-student-house-runtime-session";
import {giftIntent} from "./pap2768-student-house-gift";
import type {GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const a:GiftRuntimeReviewAdmission={environment:"staging",actorId:id(1),centerId:id(2),fixtureStudentProfileId:id(3),visitId:id(4),authorizedCenterIds:[id(2)],canChoose:true};
const visit={id:id(4),studentProfileId:id(3),displayName:"QA fixture",checkedInAt:"2026-12-14T03:00:00Z",checkedOutAt:null,version:1};
const item={itemId:id(5),displayName:"QA item",image:{mimeType:"image/png",bytesBase64:"AAAA"}};
const projection={data:{centerId:id(2),visitId:id(4),policyRef:"tvp2-house-ambient-"+id(2),items:[item]}};
const viewer:RuntimeGiftViewerScope={canView:true,centerId:id(2),visitId:id(4),visitVersion:1,policyRef:projection.data.policyRef};
const opened=()=>observeRuntimeGiftVisit(createRuntimeGiftSession(a),visit,projection);
function resolved(action:"SELECT"|"SKIP"="SELECT"){
 const s=opened();
 const p=beginRuntimeGiftCommand(s,giftIntent(s.turn,{centerId:a.centerId,authorizedCenterIds:a.authorizedCenterIds,canChoose:true},action,action==="SELECT"?item.itemId:null)!);
 return completeRuntimeGiftCommand(p,p.sequence,visit,projection,"CONFIRM");
}
test("only resolved review emits minimal display event; TV reads its own media",async()=>{
 assert.equal(await makeRuntimeGiftReviewEvent(opened()),null);
 const event=(await makeRuntimeGiftReviewEvent(resolved()))!;
 assert.deepEqual(Object.keys(event).sort(),["centerId","itemId","kind","offerDigest","status","visitId","visitVersion"].sort());
 assert.deepEqual(await projectRuntimeGiftTvOutcome(event,viewer,projection),{status:"GRANTED",receipt:item});
});
test("Skip has no receipt; zero-offer is not grant",async()=>{
 const event=await makeRuntimeGiftReviewEvent(resolved("SKIP"));
 assert.deepEqual(await projectRuntimeGiftTvOutcome(event,viewer,projection),{status:"SKIPPED",receipt:null});
 assert.equal(await projectRuntimeGiftTvOutcome({...event,itemId:item.itemId},viewer,projection),null);
});
test("TV authority, policy, Center, Visit and current version remain independent",async()=>{
 const e=await makeRuntimeGiftReviewEvent(resolved());
 for(const change of [{canView:false},{policyRef:"wrong"},{centerId:id(8)},{visitId:id(8)},{visitVersion:2}]){
  assert.equal(await projectRuntimeGiftTvOutcome(e,{...viewer,...change},projection),null);
 }
});
test("changed offer, image, wrong item, forged kind and extra fields fail closed",async()=>{
 const e=await makeRuntimeGiftReviewEvent(resolved());
 for(const p of [null,{data:{...projection.data,items:[]}},{data:{...projection.data,items:[{...item,image:{...item.image,bytesBase64:"AAAB"}}]}}]){
  assert.equal(await projectRuntimeGiftTvOutcome(e,viewer,p),null);
 }
 for(const bad of [{...e,itemId:id(9)},{...e,kind:"REAL_GRANT"},{...e,name:"forged"}]){
  assert.equal(await projectRuntimeGiftTvOutcome(bad,viewer,projection),null);
 }
});
