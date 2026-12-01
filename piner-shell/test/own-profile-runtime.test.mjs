import assert from "node:assert/strict";
import {test} from "node:test";
import {readOwnProfileRuntime} from "../src/own-profile-runtime.mjs";

const origin="https://app.staging.pinohouse.art";
const chrome={runtime:true,selectedId:"synthetic-child"};
const review={allowed:true,program:"house"};
const req=(url=origin+"/piner/house",headers={},method="GET")=>new Request(url,{method,headers:{cookie:"__Host-PINO_AFTERSCHOOL=synthetic-test-only",...headers}});
function fixture(payload={data:{displayName:"QA Parent",code:null}},status=200){
 const calls=[];
 const env={APP_ENV:"staging",PINER_OWN_PROFILE_READ_ENABLED:"true",AFTERSCHOOL_PIN_WORKER:{async fetch(r){
  calls.push(r);
  return Response.json(payload,{status});
 }}};
 return {env,calls};
}
test("default off and denied review do not call Identity",async()=>{
 const {env,calls}=fixture();
 assert.equal((await readOwnProfileRuntime(req(),{...env,PINER_OWN_PROFILE_READ_ENABLED:"false"},chrome,review)).state,"disabled");
 for(const [r,e,c,v] of [
  [req(),env,chrome,{allowed:false}],
  [req(),env,{runtime:false},review],
  [req(),{...env,APP_ENV:"production"},chrome,review],
  [req("https://wrong.invalid/piner/house"),env,chrome,review],
  [req(undefined,{"sec-fetch-site":"cross-site"}),env,chrome,review],
  [req(undefined,{"sec-fetch-site":"same-site"}),env,chrome,review],
  [req(undefined,{origin:"https://wrong.invalid"}),env,chrome,review],
  [req(undefined,{cookie:"other=x"}),env,chrome,review],
  [req(undefined,{},"HEAD"),env,chrome,review],
 ])assert.deepEqual(await readOwnProfileRuntime(r,e,c,v),{state:"unavailable",person:null});
 assert.equal(calls.length,0);
});
test("requests only the authenticated own profile regardless of selected child or query",async()=>{
 const {env,calls}=fixture();
 const result=await readOwnProfileRuntime(req(origin+"/piner/house?personId=untrusted",{"cf-connecting-ip":"203.0.113.9"}),env,chrome,review);
 assert.deepEqual(result,{state:"ready",person:{displayName:"QA Parent",code:null}});
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,origin+"/api/piner/afterschool/own-profile");
 assert.equal(calls[0].method,"GET");
 assert.equal(calls[0].headers.get("authorization"),null);
 assert.equal(calls[0].headers.get("cookie"),"__Host-PINO_AFTERSCHOOL=synthetic-test-only");
});
test("unavailable, malformed, or extra upstream fields never select a sample",async()=>{
 for(const [payload,status] of [
  [{data:{displayName:"QA",code:null}},401],
  [{data:{displayName:"QA",code:null}},503],
  [{data:{displayName:"QA",code:null,personId:"extra"}},200],
  [{data:{displayName:"",code:null}},200],
  [{data:{displayName:"QA",code:"fake"}},200],
  [{data:{code:null}},200],
 ]){
  const {env}=fixture(payload,status);
  assert.deepEqual(await readOwnProfileRuntime(req(),env,chrome,review),{state:"unavailable",person:null});
 }
 const {env}=fixture();
 env.AFTERSCHOOL_PIN_WORKER.fetch=async()=>{throw Error("unavailable");};
 assert.deepEqual(await readOwnProfileRuntime(req(),env,chrome,review),{state:"unavailable",person:null});
});
test("genuinely absent name stays absent",async()=>{
 const {env}=fixture({data:{displayName:null,code:null}});
 assert.deepEqual(await readOwnProfileRuntime(req(),env,chrome,review),{state:"ready",person:{displayName:null,code:null}});
});
