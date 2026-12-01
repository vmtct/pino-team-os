import test from "node:test";
import assert from "node:assert/strict";
import {configuredChecklistRuntime,checklistRuntimeHostDecision} from "./checklist-runtime-ingress";
import {decideHostBoundary} from "./host-boundary";
const ho="ho.staging.pinohouse.art",bo="bo.staging.pinohouse.art",id="00000000-0000-7000-8000-000000000004",root="/api/ho/checklist",assignment="/api/bo/delivery/running-classes/"+id+"/checklist";
test("PAP-2489 runtime is default off; only exact staging configuration with fixture disabled admits",()=>{
 for(const env of [{},{APP_ENV:"staging"},{APP_ENV:"production",CHECKLIST_M3_RUNTIME:"enabled"},{APP_ENV:"staging",CHECKLIST_M3_RUNTIME:"true"},{APP_ENV:"staging",CHECKLIST_M3_RUNTIME:"enabled",CHECKLIST_M1_REVIEW:"enabled"},{APP_ENV:"staging",CHECKLIST_M3_RUNTIME:"enabled",CHECKLIST_M1_REVIEW:"typo"}])assert.equal(configuredChecklistRuntime(env),false);
 assert.equal(configuredChecklistRuntime({APP_ENV:"staging",CHECKLIST_M3_RUNTIME:"enabled"}),true);
 assert.equal(configuredChecklistRuntime({APP_ENV:"staging",CHECKLIST_M3_RUNTIME:"enabled",CHECKLIST_M1_REVIEW:"disabled"}),true);
});
test("PAP-2489 exact private Checklist namespace, host and methods only",()=>{
 const cases=[[ho,root,"GET"],[ho,root,"POST"],[ho,root+"/capabilities","GET"],[ho,root+"/"+id,"PATCH"],[bo,assignment,"GET"],[bo,assignment,"PATCH"],[bo,assignment+"/capabilities","GET"]];
 for(const [host,path,method] of cases)assert.equal(checklistRuntimeHostDecision(host,path,method),"next");
 for(const [host,path,method] of cases)for(const foreign of [host===ho?bo:ho,"ho.pinohouse.art","bo.pinohouse.art","tos.staging.pinohouse.art","localhost","example.invalid"])assert.equal(checklistRuntimeHostDecision(foreign,path,method),"not_found");
 for(const [host,path,method] of [[ho,root,"DELETE"],[ho,root+"/capabilities","PATCH"],[ho,root+"/"+id,"GET"],[ho,root+"/bad","PATCH"],[ho,root.toUpperCase(),"GET"],[ho,root+"/","GET"],[bo,assignment,"POST"],[bo,assignment+"/capabilities","PATCH"],[bo,assignment+"/extra","GET"],[bo,assignment.replace(id,"bad"),"GET"],[bo,assignment.toUpperCase(),"GET"]])assert.equal(checklistRuntimeHostDecision(host,path,method),"not_found");
 for(const path of ["/api/bo/delivery/running-classes","/api/bo/delivery/running-classes/"+id+"/inline","/api/ho/learning-spaces","/bo/running-classes","/ho/checklist"])assert.equal(checklistRuntimeHostDecision(bo,path,"GET"),null);
});

test("PAP-2489 actual shared host boundary routes only exact staging Checklist methods",()=>{
 const cases=[[ho,root,"GET"],[ho,root,"POST"],[ho,root+"/capabilities","GET"],[ho,root+"/"+id,"PATCH"],[bo,assignment,"GET"],[bo,assignment,"PATCH"],[bo,assignment+"/capabilities","GET"]];
 for(const [host,path,method] of cases){
  assert.deepEqual(decideHostBoundary(host,path,method),{action:"next"});
  for(const foreign of [host===ho?bo:ho,"bo.pinohouse.art","ho.pinohouse.art","tos.staging.pinohouse.art","localhost","example.invalid"])assert.deepEqual(decideHostBoundary(foreign,path,method),{action:"not_found"});
 }
 for(const [host,path,method] of [[ho,root,"DELETE"],[ho,root+"/capabilities","PATCH"],[ho,root+"/"+id,"GET"],[ho,root+"/bad","PATCH"],[ho,root.toUpperCase(),"GET"],[ho,root+"/","GET"],[bo,assignment,"POST"],[bo,assignment+"/capabilities","PATCH"],[bo,assignment+"/extra","GET"],[bo,assignment.replace(id,"bad"),"GET"],[bo,assignment.toUpperCase(),"GET"]])assert.deepEqual(decideHostBoundary(host,path,method),{action:"not_found"});
 assert.deepEqual(decideHostBoundary(bo,"/api/bo/delivery/running-classes","GET"),{action:"next"});
 assert.deepEqual(decideHostBoundary(bo,"/api/bo/delivery/running-classes/"+id+"/inline","PATCH"),{action:"next"});
});
