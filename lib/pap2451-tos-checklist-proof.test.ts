import assert from "node:assert/strict";
import test from "node:test";
import {parseClassOpening} from "./tos-class-opening-client";
import {verifyTosChecklistReviewProof} from "./pap2451-tos-checklist-proof";
const center="11111111-1111-7111-8111-111111111111",bo="22222222-2222-7222-8222-222222222222",tos="33333333-3333-7333-8333-333333333333",classId="44444444-4444-7444-8444-444444444444";
const config={centerId:center,boActorId:bo,tosActorId:tos},scope={centerId:center,runningClassId:classId,localDate:"2026-11-29"};
const actor={userId:tos,staffMemberId:"staff",founderMode:false,credentialKind:"password",centerIds:[center],classroomAllowed:true};
const day={centerId:center,today:scope.localDate,classes:[{id:classId+":"+scope.localDate,runningClassId:classId}]};
const valid={actor:async()=>actor,day:async()=>day,opening:async()=>({canConfirm:true,opening:null}),currentLocalDate:()=>scope.localDate};
test("TOS review requires real scoped actor, exact current occurrence and fresh opening permission",async()=>{
 const calls:string[]=[];
 const proof=await verifyTosChecklistReviewProof(config,scope,{...valid,actor:async()=>{calls.push("actor");return actor},day:async()=>{calls.push("day");return day},opening:async s=>{assert.deepEqual(s,scope);calls.push("opening");return {canConfirm:true,opening:null}}});
 assert.deepEqual(calls,["actor","day","opening","actor","opening"]);
 assert.deepEqual(proof,{surface:"TOS",actorId:tos,...scope});
 assert.equal(Object.isFrozen(proof),true);
});
test("TOS review fails closed on foreign actors, roles, Center, occurrence and stale date",async()=>{
 for(const patch of [{userId:bo},{founderMode:true},{staffMemberId:null},{credentialKind:"support"},{centerIds:[bo]},{classroomAllowed:false}]){
  await assert.rejects(verifyTosChecklistReviewProof(config,scope,{...valid,actor:async()=>({...actor,...patch})}));
 }
 for(const patch of [{centerId:bo},{today:"2026-11-28"},{classes:[]},{classes:[...day.classes,...day.classes]},{classes:[{...day.classes[0],runningClassId:bo}]}]){
  await assert.rejects(verifyTosChecklistReviewProof(config,scope,{...valid,day:async()=>({...day,...patch})}));
 }
 await assert.rejects(verifyTosChecklistReviewProof(config,{...scope,centerId:bo},valid));
 await assert.rejects(verifyTosChecklistReviewProof(config,{...scope,runningClassId:"RUNNING-CLASS-MOCK-001"},valid));
 await assert.rejects(verifyTosChecklistReviewProof(config,scope,{...valid,currentLocalDate:()=>"2026-11-30"}));
});
test("TOS review denies revoked permission, changed identity or already committed opening",async()=>{
 await assert.rejects(verifyTosChecklistReviewProof(config,scope,{...valid,opening:async()=>({canConfirm:false,opening:null})}));
 let n=0;
 await assert.rejects(verifyTosChecklistReviewProof(config,scope,{...valid,actor:async()=>++n===1?actor:{...actor,staffMemberId:"other"}}));
 n=0;
 await assert.rejects(verifyTosChecklistReviewProof(config,scope,{...valid,opening:async()=>({canConfirm:++n===1,opening:null})}));
});

// Real parsed legacy receipt, not an invented truthy object.
test("TOS review never replaces a committed OPEN receipt, including a concurrent first open",async()=>{
 const at="2026-11-29T08:00:00.000Z",receiptId="55555555-5555-7555-8555-555555555555",eventId="66666666-6666-7666-8666-666666666666",assetId="77777777-7777-7777-8777-777777777777";
 const committed=parseClassOpening({...scope,state:"OPENED",canConfirm:false,canAppend:false,openedByLegalFullName:"Synthetic QA",receipt:{kind:"CLASS_FIRST_OPENED",source:"DELIVERY_COMMITTED_OPEN",receiptId,...scope,occurrenceKey:scope.runningClassId+":"+scope.localDate,openedAt:at},history:[{eventId,roundId:eventId,version:1,kind:"SUBMISSION",actorLegalFullName:"Synthetic QA",occurredAt:at,privateAssetId:assetId,verdict:null,reason:null}]},scope);
 assert.equal(committed.opening?.receiptId,receiptId);
 await assert.rejects(verifyTosChecklistReviewProof(config,scope,{...valid,opening:async()=>committed}));
 let count=0;
 await assert.rejects(verifyTosChecklistReviewProof(config,scope,{...valid,opening:async()=>++count===1?{canConfirm:true,opening:null}:committed}));
 assert.equal(count,2);
 await assert.rejects(verifyTosChecklistReviewProof(config,scope,{...valid,opening:async()=>({...committed,canConfirm:true})}));
});
