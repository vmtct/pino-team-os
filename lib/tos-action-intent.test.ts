import test from "node:test";
import assert from "node:assert/strict";
import {planTosAction,shiftActionGate,type ShiftActionState} from "./tos-action-intent";
const ready:ShiftActionState={locked:false,current:false,checkoutReady:false,recentlyClosed:false,cameraReady:true,assignmentReady:true,ambiguous:false};
test("ready intent is pending, never fabricated domain success",()=>{assert.equal(shiftActionGate(ready),undefined);assert.deepEqual(planTosAction("STAFF_CHECK_IN",undefined,"one","now"),{id:"one",action:"STAFF_CHECK_IN",at:"now",outcome:"PENDING"})});
for(const [name,state,code] of [
 ["unassigned",{assignmentReady:false},"NO_ACTIVE_ASSIGNMENT"],
 ["ambiguous",{assignmentReady:false,ambiguous:true},"ASSIGNMENT_AMBIGUOUS"],
 ["pending",{locked:true},"ACTION_PENDING"],
 ["read failed",{warning:true},"TIMEKEEPING_UNAVAILABLE"],
 ["checkout denied",{current:true},"CHECKOUT_NOT_VERIFIED"],
 ["closed",{recentlyClosed:true},"SHIFT_READBACK_REQUIRED"],
 ["camera denied",{cameraReady:false},"CHECKIN_NOT_VERIFIED"],
] as const)test(name,()=>{const gate=shiftActionGate({...ready,...state});assert.equal(gate?.code,code);assert.ok(gate?.message);const event=planTosAction("STAFF_CHECK_IN",gate,"one","now");assert.equal(event.outcome,"BLOCKED");assert.equal(event.reason,code);assert.equal("message" in event,false)});
test("verified checkout is admitted",()=>assert.equal(shiftActionGate({...ready,current:true,checkoutReady:true}),undefined));
