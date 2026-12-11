import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {resolveTosVNextHomeShiftEntry as resolve,tosVNextScopedHref as href} from "./tos-vnext-canonical-entry";
import {safeTosStagingReturnTo as safe,tosStagingAuthPath as auth,tosStagingReturnFromSearch as fromSearch} from "./tos-staging-return-to";
import {requiresTosStaffSession,decideHostBoundary} from "./host-boundary";
import {tosClassroomOpeningPath} from "./tos-vnext-pathnames";
const id="019d9881-1025-7000-8000-000000000400",day="2026-11-29",center="01a208c1-8909-7aee-891b-109558e986f9",path=tosClassroomOpeningPath(id,day)!;
test("PAP-2450 occurrence opening entry requires explicit Center and exact canonical path",()=>{
 assert.deepEqual(resolve(path,{centerId:center}),{route:{path,app:"classroom",view:"opening",runningClassId:id,localDate:day,teachingContextKey:id+":"+day,tab:null},centerId:center});
 assert.equal(resolve(path,{}),null);
 for(const query of [{centerId:"foreign"},{centerId:[center,center]},{centerId:center,cameraReview:"1"},{centerId:center,skip:"1"},{centerId:center,classId:id}])assert.equal(resolve(path,query),null);
 assert.equal(href(path,center),path+"?centerId="+center);
 assert.throws(()=>href(path,null));
 assert.equal(safe(path),null);
 assert.equal(safe(path+"?centerId="+center),href(path,center));
 assert.equal(fromSearch(new URL(auth("/staff-login",href(path,center)),"https://tos.staging.pinohouse.art").search),href(path,center));
 for(const bad of [path+"/",path.replace(day,"2026-11-31"),path.replace(id,id.toUpperCase()),path.replace("/opening","/students"),path.replace("/opening","/%6fpening")])assert.equal(safe(bad+"?centerId="+center),null);
});
test("PAP-2450 occurrence opening remains protected by exact TOS staging host and staff session",()=>{
 const source=readFileSync("lib/host-boundary.ts","utf8");
 assert.match(source,/isScopedTosCanonicalPath\(pathname\) \? \{ action: "next" \}/);
 for(const method of ["GET","HEAD"])assert.deepEqual(decideHostBoundary("tos.staging.pinohouse.art",path,method),{action:"next"});
 for(const method of ["POST","PATCH","DELETE"])assert.deepEqual(decideHostBoundary("tos.staging.pinohouse.art",path,method),{action:"not_found"});
 for(const host of ["tos.pinohouse.art","bo.staging.pinohouse.art","ho.staging.pinohouse.art"])assert.deepEqual(decideHostBoundary(host,path,"GET"),{action:"not_found"});
 // PAP-2450 canonical static child routes now have a Staging syntax fence plus a mandatory page-level Center/Staff gate.
 for(const route of ["/tos/station/tv","/tos/training/certificates","/tos/shift-lead","/tos/reception/arrivals"]) {
  assert.equal(resolve(route,{}),null);assert.equal(safe(route),null);
  assert.equal(resolve(route,{centerId:center})?.centerId,center);assert.equal(safe(route+"?centerId="+center),route+"?centerId="+center);
  for(const method of ["GET","HEAD"])assert.deepEqual(decideHostBoundary("tos.staging.pinohouse.art",route,method),{action:"next"});
  for(const method of ["POST","PATCH","DELETE"])assert.deepEqual(decideHostBoundary("tos.staging.pinohouse.art",route,method),{action:"not_found"});
  for(const host of ["tos.pinohouse.art","bo.staging.pinohouse.art","ho.staging.pinohouse.art"])assert.deepEqual(decideHostBoundary(host,route,"GET"),{action:"not_found"});
  assert.equal(requiresTosStaffSession("tos.staging.pinohouse.art",route),true);
 }
 assert.deepEqual(decideHostBoundary("tos.staging.pinohouse.art","/tos/station/unknown","GET"),{action:"not_found"});
 assert.equal(requiresTosStaffSession("tos.staging.pinohouse.art",path),true);
 assert.equal(requiresTosStaffSession("tos.staging.pinohouse.art",path+"/unknown"),false);
 const page=readFileSync("app/tos/[[...segments]]/page.tsx","utf8");
 assert.match(page,/await authorizeTosV4Staging\(incoming,env\)/);
 assert.match(page,/if\(!isTosVNextCenterAuthorized\(entry.centerId,actor.centers\)\)forbidden\(\)/);
 assert.match(page,/if\(\("view" in entry.route\|\|newStaffEntry\)&&\(actor.founderMode===true\|\|typeof actor.staffMemberId!==/);
 const shell=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8");
 assert.match(shell,/openingRoute=\{canonicalEntry&&"view" in canonicalEntry.route\?canonicalEntry.route:undefined\}/);
 assert.doesNotMatch(page,/setSession|confirmedSkip|initialView/);
});
