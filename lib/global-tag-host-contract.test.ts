import test from "node:test";
import assert from "node:assert/strict";
import { decideHostBoundary } from "./host-boundary";
import { GLOBAL_TAG_HO_HOST as ho, GLOBAL_TAG_MANAGEMENT_ROOT as root, globalTagDefinitionHostDecision } from "./global-tag-host-contract";
const id="0198d050-56c1-7ac5-b9ab-b0e45d912345";
const methods=["GET","POST","PATCH","PUT","DELETE","HEAD","OPTIONS"];
test("PAP-2863 host boundary admits five exact HO Staging operations and no other host",()=>{
 for(const [path,allowed] of [[root,["GET","POST"]],[root+"/"+id,["GET","PATCH"]],[root+"/"+id+"/archive",["POST"]]] as const){
  for(const method of methods)assert.equal(decideHostBoundary(ho,path,method).action,(allowed as readonly string[]).includes(method)?"next":"not_found",path+" "+method);
  for(const host of ["bo.staging.pinohouse.art","tos.staging.pinohouse.art","ho.pinohouse.art","bo.pinohouse.art","tos.pinohouse.art","team.pinohouse.art","pino-team-os-staging.minhtri-van42.workers.dev","evil.invalid",ho+".evil.invalid",ho+":8443",ho+"."])for(const method of methods)assert.equal(decideHostBoundary(host,path,method).action,"not_found");
 }
});
test("PAP-2863 malformed family members remain hidden; unrelated routes retain authority",()=>{
 for(const path of [root+"/",root+"/bogus",root+"/"+id.toUpperCase(),root+"/"+id+"/archive/extra",root+"/%2e%2e",root.replace("global-tags","%67lobal-tags"),root.replace("global-tags","GLOBAL-TAGS")])for(const method of methods)assert.equal(decideHostBoundary(ho,path,method).action,"not_found",path);
 assert.equal(globalTagDefinitionHostDecision(ho,root+"-extra","GET"),null);
 assert.equal(globalTagDefinitionHostDecision(ho,"/api/founder/ai/change-sets","GET"),null);
 assert.equal(decideHostBoundary("bo.staging.pinohouse.art","/api/bo/context","GET").action,"next");
});

test("PAP-2876 admits only bounded central commands through the HO Staging host",()=>{
 const bulk="/api/founder/global-tags/associations";
 const mission=bulk+"/learning_mission/"+id;
 const specialty=bulk+"/learning_specialty_v2/"+id;
 const workshop=bulk+"/mytime_workshop_event/"+id;
 for(const [path,verb] of [[bulk,"POST"],[mission,"GET"],[specialty,"GET"],[workshop,"GET"]] as const){
  for(const method of methods)assert.equal(decideHostBoundary(ho,path,method).action,method===verb?"next":"not_found");
  for(const host of ["ho.pinohouse.art","bo.staging.pinohouse.art","tos.staging.pinohouse.art"])
   assert.equal(decideHostBoundary(host,path,verb).action,"not_found");
 }
 for(const path of [bulk+"/",bulk+"/table/"+id,bulk+"/learning_mission/"+id+"/extra",bulk.replace("associations","%61ssociations")])
  assert.equal(decideHostBoundary(ho,path,"POST").action,"not_found");
});

test("PAP-2887 Workshop admission is exact and staging-only",()=>{
 const root="/api/founder/global-tags/associations/mytime_workshop_event/";
 for(const path of [root+id.toUpperCase(),root+id+"/extra",root.replace("workshop","%77orkshop")+id,root.replace("event/","events/")+id])
  for(const method of methods)assert.equal(decideHostBoundary(ho,path,method).action,"not_found");
});


test("PAP-2889 Syllabus and Version admission remains exact HO Staging GET only",()=>{
 const bulk="/api/founder/global-tags/associations";
 for(const kind of ["learning_syllabus","learning_syllabus_version"]){
  const path=bulk+"/"+kind+"/"+id;
  for(const method of methods)assert.equal(decideHostBoundary(ho,path,method).action,method==="GET"?"next":"not_found");
  for(const host of ["bo.staging.pinohouse.art","tos.staging.pinohouse.art","ho.pinohouse.art","bo.pinohouse.art","tos.pinohouse.art","evil.invalid"])
   for(const method of methods)assert.equal(decideHostBoundary(host,path,method).action,"not_found");
  for(const bad of [path.replace(id,id.toUpperCase()),path+"/extra",path.replace(kind,kind+"s"),path.replace("learning","%6cearning")])
   for(const method of methods)assert.equal(decideHostBoundary(ho,bad,method).action,"not_found");
 }
});

test("PAP-2890 Pinoria Item admission is exact HO Staging GET only",()=>{
 const root="/api/founder/global-tags/associations/pinoria_item/";
 const path=root+id;
 for(const method of methods)assert.equal(decideHostBoundary(ho,path,method).action,method==="GET"?"next":"not_found");
 for(const host of ["bo.staging.pinohouse.art","tos.staging.pinohouse.art","ho.pinohouse.art","bo.pinohouse.art","tos.pinohouse.art","evil.invalid"])
  for(const method of methods)assert.equal(decideHostBoundary(host,path,method).action,"not_found");
 for(const bad of [root+id.toUpperCase(),path+"/extra",path.replace("pinoria_item","pinoria_items"),path.replace("pinoria","%70inoria")])
  for(const method of methods)assert.equal(decideHostBoundary(ho,bad,method).action,"not_found");
});
