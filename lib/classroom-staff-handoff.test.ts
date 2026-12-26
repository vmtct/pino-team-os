import test from "node:test";
import assert from "node:assert/strict";
import {createStaffHandoff} from "./classroom-staff-handoff";
const ctx={userId:"a",staffMemberId:"s",email:"",centers:[{id:"c",key:"c",displayName:"C",timeZone:"Asia/Ho_Chi_Minh"}],termWeeks:[]};
const actor={userId:"a",staffMemberId:"s",centerId:"c"};
test("Class entry must match the server-authorized staff, user and Center exactly once",()=>{
 const h=createStaffHandoff();
 for(const mismatch of [{userId:"x"},{staffMemberId:"x"},{centerId:"x"}]){
  h.offer(ctx,"c");assert.equal(h.take({...actor,...mismatch}),undefined);assert.equal(h.take(actor),undefined);
 }
 h.offer({...ctx,founderMode:true},"c");assert.equal(h.take(actor),undefined);
 h.offer(ctx,"x");assert.equal(h.take({...actor,centerId:"x"}),undefined);
 h.offer(ctx,"c");assert.equal(h.take(actor),ctx);assert.equal(h.take(actor),undefined);
});
