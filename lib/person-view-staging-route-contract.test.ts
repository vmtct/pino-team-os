import {test} from "node:test";
import assert from "node:assert/strict";
import {describeStagingPersonViewRoute as classify} from "./person-view-staging-route-contract";
import {decideHostBoundary} from "./host-boundary";
const ho="https://ho.staging.pinohouse.art", bo="https://synthetic-bo-support.staging.pinohouse.art", tos="https://synthetic-tos-support.staging.pinohouse.art", piner="https://synthetic-piner-support.staging.pinohouse.art";
const service="synthetic-person-view-staging";
const expected={BO:{origin:bo,service},TOS:{origin:tos,service},PINER:{origin:piner,service}};
const domains=[{hostname:new URL(ho).hostname,service:"pino-team-os-staging",enabled:true},...Object.values(expected).map(x=>({hostname:new URL(x.origin).hostname,service:x.service,enabled:true}))];
const describe=(env:string,url:string,method:string)=>classify(env,url,method,{expected,domains});
const issue="/support/persons/019d2170-0000-7000-8000-000000000001/issue";
test("PAP-2454 offline exact Staging candidate route grammar only",()=>{
  assert.deepEqual(describe("staging",ho+issue,"POST"),{surface:"HO",operation:"issue"});
  for(const [origin,surface,read] of [[bo,"BO","directory"],[tos,"TOS","profile"],[piner,"PINER","portfolio"]] as const){
    assert.deepEqual(describe("staging",origin+"/support/view/launch","GET"),{surface,operation:"launch"});
    assert.deepEqual(describe("staging",origin+"/support/view/activate","POST"),{surface,operation:"activate"});
    assert.deepEqual(describe("staging",origin+"/support/view/exit","POST"),{surface,operation:"exit"});
    if(surface==="PINER"){assert.equal(describe("staging",origin+"/support/view/"+read,"GET"),null);assert.deepEqual(describe("staging",origin+"/support/view/"+read+"?kind=list&limit=10","GET"),{surface,operation:read,requiresCanonicalQueryValidation:true});}else assert.deepEqual(describe("staging",origin+"/support/view/"+read,"GET"),{surface,operation:read});
    for(const other of ["directory","profile","portfolio"].filter(x=>x!==read))assert.equal(describe("staging",origin+"/support/view/"+other,"GET"),null);
    assert.equal(describe("staging",origin+issue,"POST"),null);
  }
});
test("PAP-2454 denies environment/host/URL/verb/identifier ambiguity",()=>{
  for(const env of ["production","development",""])assert.equal(describe(env,ho+issue,"POST"),null);
  for(const host of ["http://ho.staging.pinohouse.art","https://ho.pinohouse.art","https://ho.staging.pinohouse.art:443","https://ho.staging.pinohouse.art.","https://HO.staging.pinohouse.art","https://ho.staging.pinohouse.art.evil.invalid","https://user@ho.staging.pinohouse.art"])
    assert.equal(describe("staging",host+issue,"POST"),null);
  for(const path of [issue+"/",issue+"?x=1",issue+"?",issue+"#x",issue+"#",issue.replace("019d2170","019D2170"),issue.replace("-7000-","-4000-"),issue.replace("/issue","/../issue"),issue.replace("persons","%70ersons"),"/support/persons/invalid/issue"])
    assert.equal(describe("staging",ho+path,"POST"),null);
  for(const method of ["GET","HEAD","PUT","PATCH","DELETE","OPTIONS","post"])assert.equal(describe("staging",ho+issue,method),null);
  for(const origin of [bo,tos,piner]){
    assert.equal(describe("staging",origin+"/support/view/activate","GET"),null);
    assert.equal(describe("staging",origin+"/support/view/exit","GET"),null);
    assert.equal(describe("staging",origin+"/support/view/launch","POST"),null);
  }
});
test("PAP-2454 current public Team routing remains unchanged; candidate is not admission",()=>{
  const host=new URL(ho).hostname;
  assert.equal(decideHostBoundary(host,issue,"POST").action,"not_found");
  assert.equal(decideHostBoundary(host,"/api/ho/identity/persons","GET").action,"next");
  assert.equal(decideHostBoundary(host,"/api/ho/identity/persons","POST").action,"not_found");
  // Generic unknown-host fallthrough is not authorization or a mounted route.
  assert.equal(decideHostBoundary("ho.pinohouse.art",issue,"POST").action,"next");
  assert.equal(describe("staging","https://ho.pinohouse.art"+issue,"POST"),null);
  assert.equal(describe("production",ho+issue,"POST"),null);
});

test("PAP-2454 Piner query candidates require canonical validation, never select authority",()=>{
  const url=piner+"/support/view/portfolio",id="019d2170-0000-7000-8000-000000000001";
  for(const query of ["kind=list&limit=10","kind=list&limit=10&cursorPostId="+id+"&cursorOccurredAt=2026-11-30T00%3A00%3A00Z&cursorEditorialVersion=2","kind=detail&postId="+id,"kind=media&postId="+id+"&attachmentId="+id+"&editorialVersion=2"]){
    assert.deepEqual(describe("staging",url+"?"+query,"GET"),{surface:"PINER",operation:"portfolio",requiresCanonicalQueryValidation:true});
  }
  for(const query of ["kind=list&limit=10&limit=5","kind=list&limit=10&personId="+id,"kind=list&limit=10&cursorPostId="+id,"kind=detail&postId="+id+"&program=MYTIME","kind=media&postId="+id,"kind=export","kind=list&limit="+"1".repeat(1024)]){
    assert.equal(describe("staging",url+"?"+query,"GET"),null);
  }
  for(const origin of [ho,bo,tos,piner]) assert.equal(describe("staging",origin+"/support/view/launch?kind=list&limit=10","GET"),null);
  // Value validation is deliberately not replicated: no value or authority is emitted.
  assert.deepEqual(describe("staging",url+"?kind=detail&postId=invalid","GET"),{surface:"PINER",operation:"portfolio",requiresCanonicalQueryValidation:true});
});

test("PAP-2454 offline classification requires explicit matching separated topology; no normal app target",()=>{
  for(const origin of ["https://bo.staging.pinohouse.art","https://tos.staging.pinohouse.art","https://app.staging.pinohouse.art"])assert.equal(describe("staging",origin+"/support/view/launch","GET"),null);
  assert.equal(classify("staging",ho+issue,"POST"),null);
  assert.equal(classify("staging",ho+issue,"POST",{expected,domains:domains.slice(0,3)}),null);
  assert.equal(classify("staging",bo+"/support/view/launch","GET",{expected,domains:[]}),null);
  const aliased={...expected,BO:{origin:tos,service}};
  assert.equal(classify("staging",ho+issue,"POST",{expected:aliased,domains}),null);
});
