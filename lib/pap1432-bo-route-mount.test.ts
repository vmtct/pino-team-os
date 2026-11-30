import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decideHostBoundary,BO_STAGING_HOSTNAME,BO_HOSTNAME,HO_STAGING_HOSTNAME,TOS_STAGING_HOSTNAME} from "./host-boundary";
const id="01912345-6789-7abc-8def-0123456789ab";
const list="/api/bo/workforce/timekeeping/photo-evidence",media="/api/bo/workforce/timekeeping/"+id+"/photo/"+id+"/media";
test("PAP-1432 exact BO Staging GET-only evidence route boundary",()=>{
 for(const path of [list,media]){
  assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME,path,"GET").action,"next");
  for(const method of ["HEAD","POST","PUT","PATCH","DELETE"])assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME,path,method).action,"not_found");
  for(const host of [BO_HOSTNAME,HO_STAGING_HOSTNAME,TOS_STAGING_HOSTNAME])assert.equal(decideHostBoundary(host,path,"GET").action,"not_found");
 }
 for(const path of [list+"/",list+"/other",media+"/",media.replace("/media","/status"),media.replace(id,"bad")])assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME,path,"GET").action,"not_found");
});
test("PAP-1432 routes mount dedicated GET handlers, not generic operational read",()=>{
 for(const [path,handler] of [["photo-evidence","handleBoTimekeepingEvidenceList"],["[sessionId]/photo/[staffMemberId]/media","handleBoTimekeepingPhoto"]]){
 const source=readFileSync(new URL("../app/api/bo/workforce/timekeeping/"+path+"/route.ts",import.meta.url),"utf8");
 assert.match(source,new RegExp("return "+handler+"\\(request,env"));
 assert.match(source,/export async function GET/);
 assert.doesNotMatch(source,/export (?:async function|const) (?:POST|PUT|PATCH|DELETE|HEAD)/);
 }
});
