import test from "node:test";
import assert from "node:assert/strict";
import { BO_HOSTNAME, TOS_HOSTNAME } from "./host-boundary";
import { checkApiContract, checkPageContract, collectNavHrefs, verifyReleaseRouteContracts } from "./release-confidence-contract";

test("PAP-867: every advertised BO route and contracted API has a valid page/host/dispatch path", () => {
  assert.deepEqual(verifyReleaseRouteContracts(process.cwd()), []);
});
test("PAP-867: missing navigation page fails without any browser session", () => {
  assert.ok(checkPageContract(process.cwd(), BO_HOSTNAME, "/bo/not-a-real-menu").includes("missing_page"));
});
test("PAP-867: BO UI and API cannot leak through TOS", () => {
  assert.ok(checkPageContract(process.cwd(), TOS_HOSTNAME, "/bo/missions").includes("host_denied"));
  assert.ok(checkApiContract(process.cwd(), "/api/bo/missions/nonexistent", "lib/missing.ts", "fake").includes("missing_dispatch_target"));
});
test("PAP-867: nested navigation additions are automatically collected", () => {
  assert.deepEqual(collectNavHrefs([{href:"/bo",children:[{href:"/bo/new"},{href:"/bo/new"}]}]), ["/bo", "/bo/new"]);
});

test("PAP-1421 BO Bills stays accessible only on Staging and explicitly denied on Production", () => {
  const root=process.cwd(), route="/bo/bills";
  assert.deepEqual(checkPageContract(root, "bo.staging.pinohouse.art", route), []);
  assert.ok(checkPageContract(root, BO_HOSTNAME, route).includes("host_denied"));
  assert.ok(checkPageContract(root, TOS_HOSTNAME, route).includes("host_denied"));
});
test("PAP-1220 staged-only Classroom Diary stays in navigation coverage, not Production",()=>{
 const bo="bo.staging.pinohouse.art",route="/bo/classroom-diaries";
 assert.deepEqual(checkPageContract(process.cwd(),bo,route),[]);
 assert.ok(checkPageContract(process.cwd(),BO_HOSTNAME,route).includes("host_denied"));
});

// PAP-2134: registered navigation has Staging-only page admission, never Production.
test("PAP-2134 Post Draft canonical navigation stays BO Staging only",()=>{
 const root=process.cwd(), route="/bo/piner-posts";
 assert.deepEqual(checkPageContract(root,"bo.staging.pinohouse.art",route),[]);
 assert.ok(checkPageContract(root,BO_HOSTNAME,route).includes("host_denied"));
 assert.ok(checkPageContract(root,TOS_HOSTNAME,route).includes("host_denied"));
});

test("PAP-2147 Guest navigation is admitted only on BO Staging",()=>{
 const root=process.cwd(), route="/bo/guests";
 assert.deepEqual(checkPageContract(root,"bo.staging.pinohouse.art",route),[]);
 assert.ok(checkPageContract(root,BO_HOSTNAME,route).includes("host_denied"));
 assert.ok(checkPageContract(root,TOS_HOSTNAME,route).includes("host_denied"));
});

test("PAP-2164 Workshop navigation is admitted only on BO Staging",()=>{
 const root=process.cwd(), route="/bo/mytime-workshops";
 assert.deepEqual(checkPageContract(root,"bo.staging.pinohouse.art",route),[]);
 assert.ok(checkPageContract(root,BO_HOSTNAME,route).includes("host_denied"));
 assert.ok(checkPageContract(root,TOS_HOSTNAME,route).includes("host_denied"));
});
test("PAP-3165 BO Bản tin navigation is admitted only on BO Staging", () => {
  const root = process.cwd(), route = "/bo/news";
  assert.deepEqual(checkPageContract(root, "bo.staging.pinohouse.art", route), []);
  assert.ok(checkPageContract(root, BO_HOSTNAME, route).includes("host_denied"));
  assert.ok(checkPageContract(root, TOS_HOSTNAME, route).includes("host_denied"));
});

test("PAP-2838 release confidence tracks selected-Center World on Staging, not GLOBAL instance directory",()=>{
 const path="/api/bo/pinoria/avatars/01999999-9999-7999-8999-999999999999/world";
 assert.deepEqual(checkApiContract(process.cwd(),path,"lib/bo-avatar-world-handler.ts","isBoAvatarWorldPath","bo.staging.pinohouse.art"),[]);
 assert.ok(checkApiContract(process.cwd(),path,"lib/bo-avatar-world-handler.ts","isBoAvatarWorldPath").includes("bo_host_denied"));
});
