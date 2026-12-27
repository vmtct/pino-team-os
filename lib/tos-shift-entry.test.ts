import test from "node:test";
import assert from "node:assert/strict";
import {createShiftEntry} from "./tos-shift-entry";
const a={userId:"u",staffMemberId:"s",centerId:"c"};
const ctx={...a,email:"",centers:[{id:"c",key:"c",displayName:"C",timeZone:"Asia/Ho_Chi_Minh"}],termWeeks:[]};
test("shift entry is fresh, single use and scoped to both responses",async()=>{
 let t=0;
 const h=createShiftEntry(()=>t);
 h.start(a,async()=>ctx);
 assert.equal(await h.take(a),ctx);
 assert.equal(h.take(a),undefined);
 for(const other of [{userId:"x"},{staffMemberId:"x"},{centerId:"d"}]){
  h.start(a,async()=>ctx);
  assert.equal(h.take({...a,...other}),undefined);
 }
 for(const other of [{userId:"x"},{staffMemberId:"x"},{centers:[]},{founderMode:true}]){
  h.start(a,async()=>({...ctx,...other}));
  assert.equal(await h.take(a),undefined);
 }
 h.start(a,async()=>{throw Error("expired")});
 assert.equal(await h.take(a),undefined);
 h.start(a,async()=>ctx);
 const p=h.take(a);t=1500;assert.equal(await p,undefined);
});
