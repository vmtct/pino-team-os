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
