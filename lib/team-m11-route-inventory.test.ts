import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {m11BoSourceInventory,m11TosSourceInventory} from "./team-m11-route-inventory";
import {resolveTosVNextHomeShiftEntry,isTosVNextCenterAuthorized} from "./tos-vnext-canonical-entry";
import {TOS_VNEXT_DEFAULT_PATH} from "./tos-vnext-pathnames";
import {safeTosStagingReturnTo} from "./tos-staging-return-to";
import {readTosM11CanonicalTab,nextTosM11CanonicalTabHref} from "./tos-m11-canonical-tabs";
import {decideHostBoundary,requiresTosStaffSession} from "./host-boundary";
const center="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002";
const origin="https://tos.staging.pinohouse.art";
test("M11 exact BO census: 23 Stage pages, 14 denied, 7 legacy host only, 2 native read pilot",()=>{
 const rows=m11BoSourceInventory();
 assert.equal(rows.length,23);
 assert.equal(rows.filter(r=>r.disposition==="HOST_DENIED").length,14);
 assert.equal(rows.filter(r=>r.disposition==="LEGACY_HOST_ONLY").length,7);
 assert.deepEqual(rows.filter(r=>r.disposition==="EXISTING_READ_PILOT").map(r=>r.path),["/bo/workforce-availability","/bo/workforce-assignments"]);
 assert.ok(rows.every(r=>existsSync(r.sourcePage)&&r.productScopeLocked===false&&r.coreActionParityVerified===false&&r.hostedAuthorized===false&&r.productionAuthorized===false));
});
test("M11 all six exact Stage app entries; current Production host denies every new path",()=>{
 const rows=m11TosSourceInventory(center);assert.equal(rows.length,6);
 assert.ok(rows.every(r=>r.stageEntry&&r.stageHost==="next"&&r.productionHost==="not_found"&&r.remaining.length>0&&!r.functionalParityVerified&&!r.productionAuthorized));
 for(const path of Object.values(TOS_VNEXT_DEFAULT_PATH)){
  assert.equal(safeTosStagingReturnTo(path+"?centerId="+center),path+"?centerId="+center);
  assert.equal(requiresTosStaffSession("tos.staging.pinohouse.art",path),true);
  for(const method of ["POST","PATCH","PUT","DELETE","OPTIONS"])assert.equal(decideHostBoundary("tos.staging.pinohouse.art",path,method).action,"not_found");
  assert.equal(decideHostBoundary("bo.staging.pinohouse.art",path).action,"not_found");
 }
});
test("PAP-2450 new canonical Stage entries require exact explicit Center and no extra selector",()=>{
 for(const path of ["/tos/reception","/tos/reception/arrivals","/tos/station","/tos/station/tv","/tos/shift-lead","/tos/training","/tos/training/certificates"]){
  assert.equal(resolveTosVNextHomeShiftEntry(path,{}),null,path);
  assert.ok(resolveTosVNextHomeShiftEntry(path,{centerId:center}),path);
  for(const query of [{centerId:[center,center]},{centerId:center,fixture:"1"},{centerId:"bad"},{centerId:center,returnTo:"/bo"}])assert.equal(resolveTosVNextHomeShiftEntry(path,query),null);
 }
 assert.equal(isTosVNextCenterAuthorized(center,[{id:other}]),false);
 assert.equal(isTosVNextCenterAuthorized(center,[{id:center}]),true);
});
test("PAP-2450 exact tab bridge preserves same-app same-Center URL and denies cross scope",()=>{
 const url=new URL(origin+"/tos/reception/overview?centerId="+center);
 assert.equal(readTosM11CanonicalTab(url,"reception",center),"overview");
 assert.equal(nextTosM11CanonicalTabHref(url,"reception",center,"arrivals"),"/tos/reception/arrivals?centerId="+center);
 assert.equal(readTosM11CanonicalTab(new URL(origin+"/tos/reception/arrivals?centerId="+center),"reception",center),"arrivals");
 for(const raw of ["https://tos.pinohouse.art/tos/reception/overview?centerId="+center,origin+"/tos/reception/overview?centerId="+other,origin+"/tos/reception/overview?centerId="+center+"&centerId="+center,origin+"/tos/reception/overview?centerId="+center+"&cameraReview=1",origin+"/tos/station/overview?centerId="+center,origin+"/tos/reception?centerId="+center,origin+"/tos/reception/overview?centerId="+center+"#x"]){
  assert.equal(readTosM11CanonicalTab(new URL(raw),"reception",center),null,raw);
  assert.equal(nextTosM11CanonicalTabHref(new URL(raw),"reception",center,"arrivals"),null,raw);
 }
 assert.equal(nextTosM11CanonicalTabHref(new URL(origin+"/tos/station/overview?centerId="+center),"station",center,"tv"),"/tos/station/tv?centerId="+center);
 assert.equal(nextTosM11CanonicalTabHref(new URL(origin+"/tos/training/progress?centerId="+center),"training",center,"certificates"),"/tos/training/certificates?centerId="+center);
});
test("M11 Roles production branch stays read-only and TOS staging page remains independently authorized",()=>{
 const roles=readFileSync("app/ho/system/roles/page.tsx","utf8");
 assert.match(roles,/if\(await hoAccessDirectoryRenderMode\("\/ho\/system\/roles"\)\)\s*return <HoWorkspace module="roles" productionReadOnly productionAccessReadOnly\/>/);
 assert.match(roles,/return <HoRolesTdd nativeLifecycle\/>/);
 const guard=readFileSync("lib/ho-access-directory-render.server.ts","utf8");assert.match(guard,/actor\.permissionKeys\.includes\(permission\)/);
 const page=readFileSync("app/tos/[[...segments]]/page.tsx","utf8");assert.match(page,/authorizeTosV4Staging\(incoming,env\)/);assert.match(page,/isTosVNextCenterAuthorized\(entry\.centerId,actor\.centers\)/);assert.match(page,/newStaffEntry/);assert.match(page,/incoming\.get\(M11_TOS_ROUTE_HEADER\)!==route\.path/);assert.match(page,/const actor=await authorizeTosV4Production\(incoming,env\);[\s\S]*return <TosM11Shell[\s\S]*const actor=await authorizeTosV4Staging\(incoming,env\);/);
 const client=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8");assert.match(client,/TOS_VNEXT_DEFAULT_PATH\[next\]/);assert.match(client,/canonicalCenterId=\{canonicalEntry\?\.route\.app==="reception"/);
 const hook=readFileSync("app/components/tos-vnext/useTosCanonicalTab.ts","utf8");assert.match(hook,/window\.history\.pushState\(null,"",href\)/);assert.match(hook,/addEventListener\("popstate",sync\)/);
});
