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

test("PAP-2457 Staging mounts only after member authentication and matching Identity proof",async()=>{
 const {default: staging}=await import("../src/staging-worker.mjs");
 const session={authenticated:true,expiresAt:"2099-01-01T00:00:00Z"};
 const config={...env,AFTERSCHOOL_PIN_WORKER:{fetch:async request=>Response.json({data:new URL(request.url).pathname.endsWith("/students")?[]:session})}};
 const request=(path, signed=true, method="GET")=>new Request(origin+path,{method,headers:signed?{cookie:"__Host-PINO_AFTERSCHOOL=synthetic"}:{}});
 for(const program of ["house","mytime"]) for(const tab of ["","/grid","/reels","/community"]){
  const response=await staging.fetch(request("/piner/"+program+tab),config);
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/data-member-destinations="true"/);
  assert.match(html,/data-world-style="4"/);
  assert.match(html,/piner-member-destinations\.css/);
  assert.match(html,/piner-member-destinations\.js/);
  assert.doesNotMatch(html,/\sstyle="/);
  assert.match(response.headers.get("Content-Security-Policy"),/style-src 'self'/);
  assert.equal(response.headers.get("Vary"),"Cookie");
 }
 assert.equal((await staging.fetch(request("/piner/house",false),config)).status,302);
 for(const off of [{...config,PINER_MEMBER_DESTINATIONS_REVIEW_ENABLED:"false"},
  {...config,PINER_SYNTHETIC_REVIEW:{verifyMemberDestinations:async()=>({allowed:true,program:"house"})}}]){
  const denied=await staging.fetch(request("/piner/mytime"),off);
  assert.equal(denied.status,200);
  assert.doesNotMatch(await denied.text(),/data-member-destinations="true"/);
 }
 for(const ext of ["css","js"]){
  const path="/piner-member-destinations."+ext;
  const resource=await staging.fetch(request(path,false),config);
  assert.equal(resource.status,200);
  assert.match(resource.headers.get("Content-Type"),ext==="css"?/text\/css/:/javascript/);
  assert.doesNotMatch(await resource.text(),/PERSON-MOCK-001|__m1_assets/);
  assert.equal((await staging.fetch(request(path,false,"POST"),config)).status,405);
  assert.equal((await staging.fetch(request(path,false),{...config,APP_ENV:"production"})).status,404);
 }
});
