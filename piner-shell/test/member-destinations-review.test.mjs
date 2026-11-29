import test from "node:test";
import assert from "node:assert/strict";
import {readMemberDestinationsReview as read} from "../src/member-destinations-review.mjs";
const origin = "https://app.staging.pinohouse.art";
const member = {runtime:true};
const env = {
  APP_ENV:"staging", PINER_MEMBER_DESTINATIONS_REVIEW_ENABLED:"true",
  PINER_SYNTHETIC_REVIEW:{verifyMemberDestinations:async request=>({
    allowed:true,program:new URL(request.url).pathname.split("/")[2]
  })}
};
const deny={allowed:false};

test("PAP-2457 consumes only the exact program proof for all eight member routes",async()=>{
  for(const program of ["house","mytime"]) {
    for(const tab of ["","/grid","/reels","/community"]) {
      for(const method of ["GET","HEAD"]) {
        assert.deepEqual(await read(new Request(origin+"/piner/"+program+tab,{method}),env,member),{allowed:true,program});
      }
    }
  }
});

test("PAP-2457 fails closed before RPC for missing staging, member, route or method admission",async()=>{
  let calls=0;
  const guarded={...env,PINER_SYNTHETIC_REVIEW:{verifyMemberDestinations:async()=>{calls++;return {allowed:true,program:"house"};}}};
  const req=new Request(origin+"/piner/house");
  for(const [request,config,chrome] of [
    [req,{...guarded,APP_ENV:"production"},member],[req,{...guarded,PINER_MEMBER_DESTINATIONS_REVIEW_ENABLED:"false"},member],
    [req,guarded,null],[new Request(origin+"/piner"),guarded,member],
    [new Request(origin+"/piner/house/reels/"),guarded,member],
    [new Request(origin+"/piner/house",{method:"POST"}),guarded,member],
    [new Request(origin+"/piner/house",{headers:{"sec-fetch-site":"same-site"}}),guarded,member],
    [new Request("https://app.pinohouse.art/piner/house"),guarded,member]
  ]) assert.deepEqual(await read(request,config,chrome),deny);
  assert.equal(calls,0);
});

test("PAP-2457 rejects Feed-only bindings, wrong or extra proof, and unavailable Identity",async()=>{
  const request=new Request(origin+"/piner/house");
  for(const binding of [
    {verify:async()=>({allowed:true,program:"house"})},
    {verifyMemberDestinations:async()=>({allowed:true,program:"mytime"})},
    {verifyMemberDestinations:async()=>({allowed:true,program:"house",extra:true})},
    {verifyMemberDestinations:async()=>{throw Error("unavailable");}}
  ]) assert.deepEqual(await read(request,{...env,PINER_SYNTHETIC_REVIEW:binding},member),deny);
});
