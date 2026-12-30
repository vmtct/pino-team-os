import test from "node:test";
import assert from "node:assert/strict";
import { BO_STAGING_HOSTNAME, HO_STAGING_HOSTNAME, TOS_STAGING_HOSTNAME, BO_HOSTNAME, decideHostBoundary, requiresBoStaffPasswordSession, requiresTosStaffSession, RETIRED_TEAM_HOSTNAME, STAFF_REGISTRATION_HOSTNAME, TOS_HOSTNAME } from "./host-boundary";

test("PAP-2389 exact Parent page is BO Staging read-only ingress",()=>{
  for(const path of ["/bo/parents","/bo/parents/"]) {
    for(const method of ["GET","HEAD"]) assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME,path,method).action,"next");
    for(const method of ["POST","PATCH","DELETE","PUT"]) assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME,path,method).action,"not_found");
    for(const host of [BO_HOSTNAME,HO_STAGING_HOSTNAME,TOS_STAGING_HOSTNAME]) assert.equal(decideHostBoundary(host,path,"GET").action,"not_found");
  }
  for(const path of ["/bo/parents/child","/bo/Parents","/bo/parents/../staff"]) assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME,path,"GET").action,"not_found");
});

const roleId = "0198d050-56c1-7ac5-b9ab-b0e45d912345";

test("PAP-1886 native Accounts page is BO Staging and session gated", () => {
  const staging = "bo.staging.pinohouse.art";
  const path = "/bo/afterschool-accounts";
  assert.deepEqual(decideHostBoundary(staging, path, "GET"), { action: "next" });
  assert.deepEqual(decideHostBoundary(staging, path, "HEAD"), { action: "next" });
  assert.equal(requiresBoStaffPasswordSession(staging, path), true);
  assert.deepEqual(decideHostBoundary(staging, path, "POST"), { action: "not_found" });
  assert.deepEqual(decideHostBoundary(BO_HOSTNAME, path, "GET"), { action: "not_found" });
  assert.deepEqual(decideHostBoundary("ho.staging.pinohouse.art", path, "GET"), { action: "not_found" });
});

test("PAP-1886 Afterschool directory admits only BO Staging GET", () => {
  const staging = "bo.staging.pinohouse.art";
  const path = "/api/bo/identity/afterschool-users";
  assert.deepEqual(decideHostBoundary(staging, path, "GET"), { action: "next" });
  for (const host of [BO_HOSTNAME, "ho.staging.pinohouse.art", "tos.staging.pinohouse.art"]) {
    assert.deepEqual(decideHostBoundary(host, path, "GET"), { action: "not_found" });
  }
  for (const method of ["HEAD", "POST", "PATCH", "DELETE"]) {
    assert.deepEqual(decideHostBoundary(staging, path, method), { action: "not_found" });
  }
  assert.deepEqual(decideHostBoundary(staging, path + "/other", "GET"), { action: "not_found" });
});

test("PAP-938 canonical staging root enters DS V4 without changing production", () => {
  const staging = "tos.staging.pinohouse.art";
  assert.deepEqual(decideHostBoundary(staging, "/"), { action: "redirect", pathname: "/tos-v4" });
  assert.deepEqual(decideHostBoundary(staging, "/", "HEAD"), { action: "redirect", pathname: "/tos-v4" });
  assert.deepEqual(decideHostBoundary(staging, "/", "POST"), { action: "next" });
  assert.deepEqual(decideHostBoundary(staging, "/tos-v4"), { action: "next" });
  assert.deepEqual(decideHostBoundary(TOS_HOSTNAME, "/"), { action: "next" });
  assert.deepEqual(decideHostBoundary(TOS_HOSTNAME, "/tos-v4"), { action: "not_found" });
  assert.deepEqual(decideHostBoundary("pino-team-os-staging.minhtri-van42.workers.dev", "/"), { action: "next" });
});

test("PAP-989 staging BO and TOS hosts preserve isolation, redirects and staff session gates", () => {
  const bo = "bo.staging.pinohouse.art";
  const tos = "tos.staging.pinohouse.art";
  assert.deepEqual(decideHostBoundary(bo, "/"), { action: "redirect", pathname: "/bo" });
  assert.deepEqual(decideHostBoundary(bo, "/bo"), { action: "next" });
  assert.deepEqual(decideHostBoundary(bo, "/staff-login"), { action: "next" });
  assert.deepEqual(decideHostBoundary(bo, "/api/bo/context"), { action: "next" });
  for (const css of ["styles.css", "playground.css", "playground-v22.css", "playground-v23.css", "full-detail-v24.css", "full-detail-v25.css"]) assert.deepEqual(decideHostBoundary(bo, "/bo-skeleton/" + css), { action: "next" });
  for (const unapproved of ["/bo-skeleton/playground.js", "/bo-skeleton/raw.css", "/bo-authority-source/playground.html", "/bo-skeleton/extra/styles.css"]) assert.deepEqual(decideHostBoundary(bo, unapproved), { action: "not_found" });
  assert.deepEqual(decideHostBoundary(bo, "/dashboard"), { action: "not_found" });
  assert.deepEqual(decideHostBoundary(bo, "/staff/register"), { action: "not_found" });
  assert.equal(requiresBoStaffPasswordSession(bo, "/bo/learners"), true);
  assert.equal(requiresBoStaffPasswordSession(bo, "/staff-login"), false);
  assert.deepEqual(decideHostBoundary(tos, "/bo"), { action: "not_found" });
  assert.deepEqual(decideHostBoundary(tos, "/api/bo/context"), { action: "not_found" });
  assert.deepEqual(decideHostBoundary(tos, "/dashboard"), { action: "next" });
  assert.deepEqual(decideHostBoundary(tos, "/staff/register"), { action: "not_found" });
  assert.equal(requiresTosStaffSession(tos, "/dashboard"), true);
  assert.equal(requiresTosStaffSession(tos, "/staff-login"), false);
  assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art.evil.example", "/bo"), { action: "next" });
});

test("PAP-1111 assignment Note edit is exact POST on BO Staging only", () => {
  const route="/api/bo/workforce/planning/assignment/note", bo="bo.staging.pinohouse.art";
  assert.deepEqual(decideHostBoundary(bo,route,"POST"),{action:"next"});
  for(const method of ["GET","HEAD","PATCH","PUT","DELETE","OPTIONS"]) assert.deepEqual(decideHostBoundary(bo,route,method),{action:"not_found"},method);
  for(const host of ["bo.pinohouse.art","ho.staging.pinohouse.art","tos.staging.pinohouse.art","join.pinohouse.art"]) assert.deepEqual(decideHostBoundary(host,route,"POST"),{action:"not_found"},host);
  for(const malformed of [route+"/extra",route+"/",route+"%2fextra",route.toUpperCase(),"/api/bo/workforce/planning/assignment/notes"]) assert.deepEqual(decideHostBoundary(bo,malformed,"POST"),{action:"not_found"},malformed);
});

test("PAP-1353 exact Self Item paths/verbs are BO Staging only", () => {
  const bo = "bo.staging.pinohouse.art";
  const self = "01a18140-10b8-70d3-ad6b-3e747a0cddea";
  const item = "01a194f0-9bd0-7896-89a0-677a620e3ecd";
  const prefix = "/api/bo/pinoria/selfs/" + self + "/";
  const reads = [prefix + "items", prefix + "catalog"];
  const commands = [prefix + "items/" + item + "/grant", prefix + "items/" + item + "/revoke"];
  for (const path of reads) {
    assert.deepEqual(decideHostBoundary(bo, path, "GET"), { action: "next" }, path);
    for (const verb of ["HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"])
      assert.deepEqual(decideHostBoundary(bo, path, verb), { action: "not_found" }, path + " " + verb);
  }
  for (const path of commands) {
    assert.deepEqual(decideHostBoundary(bo, path, "POST"), { action: "next" }, path);
    for (const verb of ["GET", "HEAD", "PUT", "PATCH", "DELETE", "OPTIONS"])
      assert.deepEqual(decideHostBoundary(bo, path, verb), { action: "not_found" }, path + " " + verb);
  }
  for (const host of ["bo.pinohouse.art", "ho.staging.pinohouse.art", "tos.staging.pinohouse.art", "join.pinohouse.art"]) {
    for (const path of [...reads, ...commands])
      assert.deepEqual(decideHostBoundary(host, path, reads.includes(path) ? "GET" : "POST"), { action: "not_found" }, host + path);
  }
  for (const path of [
    prefix, prefix + "items/", prefix + "catalog/extra",
    prefix + "items/" + item + "/delete", prefix + "items/not-a-uuid/grant",
    prefix.replace(self, "01a18140-10b8-60d3-ad6b-3e747a0cddea") + "items",
    prefix + "items/" + item.replace("-7896-", "-6896-") + "/revoke",
    prefix + "items/" + item + "/grant/extra",
    "/api/bo/pinoria/selfs",
  ]) {
    for (const verb of ["GET", "POST"])
      assert.deepEqual(decideHostBoundary(bo, path, verb), { action: "not_found" }, path + " " + verb);
  }
});
test("PAP-1625 Self Directory GET and Create Self POST are exact Staging-BO-only", () => {
  const route="/api/bo/pinoria/avatars";
  for(const method of ["GET","POST"]) assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art",route,method), {action:"next"});
  for(const method of ["HEAD","PUT","PATCH","DELETE"]) assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art",route,method),{action:"not_found"},method);
  for(const host of ["bo.pinohouse.art","ho.staging.pinohouse.art","tos.staging.pinohouse.art"]) assert.deepEqual(decideHostBoundary(host,route),{action:"not_found"},host);
  for(const path of [route+"/extra",route+"/PERSON:abc",route+"%2f",route.slice(0,-1)]) assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art",path),{action:"not_found"},path);
});
test("PAP-982 TDD Self Directory page is staging BO GET/HEAD only", () => {
  for (const m of ["GET","HEAD"]) assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art","/bo/pinoria-avatars",m),{action:"next"});
  for (const host of ["bo.pinohouse.art","ho.staging.pinohouse.art","tos.staging.pinohouse.art"]) assert.deepEqual(decideHostBoundary(host,"/bo/pinoria-avatars"),{action:"not_found"});
  for (const path of ["/bo/pinoria-avatars/extra","/bo/pinoria-avatars%2f"]) assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art",path),{action:"not_found"});
  for (const m of ["POST","PUT","DELETE"]) assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art","/bo/pinoria-avatars",m),{action:"not_found"});
});
test("PAP-979 exact subject audit path stays BO-only with no global shortcut", () => {
  assert.deepEqual(decideHostBoundary(BO_HOSTNAME, "/api/bo/audit/subject"), { action: "next" });
  assert.deepEqual(decideHostBoundary(TOS_HOSTNAME, "/api/bo/audit/subject"), { action: "not_found" });
  for (const path of ["/api/bo/audit", "/api/bo/audit/subject/extra"]) assert.deepEqual(decideHostBoundary(BO_HOSTNAME, path), { action: "not_found" });
});

test("TOS keeps its root, operational routes, APIs, and Founder behavior", () => {
  for (const pathname of ["/", "/dashboard", "/schedule", "/classroom", "/training", "/open-studio", "/pinoria", "/pinoria/attendance", "/staff-password/forgot", "/staff-password/reset", "/api/staff-auth/forgot-password", "/api/staff-auth/reset-password", "/api/workforce/context", "/api/workforce/training/self", "/api/workforce/training/assignments/0198d050-56c1-7ac5-b9ab-b0e45d912345/lessons/complete", "/api/tos-learning/sessions/day", "/api/tos-learning/open-studio/day", "/founder", "/api/founder/sessions"]) {
    assert.deepEqual(decideHostBoundary(TOS_HOSTNAME, pathname), { action: "next" }, pathname);
  }
});

test("TOS operational pages require a Staff session cookie", () => {
  for (const pathname of ["/", "/dashboard", "/schedule", "/classroom", "/training", "/open-studio", "/pinoria", "/pinoria/attendance", "/pinoria-tv", "/tv", `/tv/${roleId}`, "/timesheet", "/check-in", "/info"]) assert.equal(requiresTosStaffSession(TOS_HOSTNAME, pathname), true, pathname);
  for (const pathname of ["/staff-login", "/staff-password/change", "/staff-password/forgot", "/staff-password/reset", "/api/staff-auth/forgot-password", "/api/staff-auth/reset-password", "/api/staff-auth/change-password", "/api/workforce/context", "/companion", "/_next/static/app.js"]) assert.equal(requiresTosStaffSession(TOS_HOSTNAME, pathname), false, pathname);

  assert.equal(requiresTosStaffSession(BO_HOSTNAME, "/dashboard"), false);
});

test("TOS cannot reach BO routes or the BO API", () => {
  for (const pathname of ["/bo", "/bo/", "/bo/anything", "/api/bo", "/api/bo/context", "/api/bo/access/roles", "/bo/system/users"]) {
    assert.deepEqual(decideHostBoundary(TOS_HOSTNAME, pathname), { action: "not_found" }, pathname);
  }
});

test("BO exposes local Staff password login while keeping BO pages password-gated", () => {
  for (const pathname of ["/staff-login", "/staff-password/change", "/api/staff-auth/login", "/api/staff-auth/status", "/api/staff-auth/change-password", "/api/staff-auth/logout"]) {
    assert.deepEqual(decideHostBoundary(BO_HOSTNAME, pathname), { action: "next" }, pathname);
    assert.equal(requiresBoStaffPasswordSession(BO_HOSTNAME, pathname), false, pathname);
  }
  for (const pathname of ["/bo", "/bo/profile", "/bo/training/builder", "/bo/training/builder/"]) assert.equal(requiresBoStaffPasswordSession(BO_HOSTNAME, pathname), true, pathname);

  assert.equal(requiresBoStaffPasswordSession(TOS_HOSTNAME, "/bo"), false);
});

test("BO root redirects on the same host and only governed BO routes are available", () => {
  assert.deepEqual(decideHostBoundary(BO_HOSTNAME, "/"), { action: "redirect", pathname: "/bo" });
  assert.deepEqual(decideHostBoundary("bo.pinohouse.art.", "/api/founder/ai/change-sets"), { action: "next" });
  assert.deepEqual(decideHostBoundary("BO.PINOHOUSE.ART.:443", "/api/founder/ai/change-sets"), { action: "next" });
  for (const pathname of [
    "/bo", "/bo/", "/bo/profile", "/bo/staff", "/bo/workforce", "/bo/workforce/check-in-exceptions", "/bo/workforce/timekeeping", "/bo/workforce/duty-exceptions", "/bo/training", "/bo/training/builder", "/bo/training/builder/", "/bo/learners", "/bo/subscriptions", "/bo/open-studio", "/bo/delivery-activation", "/bo/calendar",
    "/bo/running-classes", "/bo/sessions", "/bo/registrations", "/bo/syllabus", "/bo/practice", "/bo/pinoria-wish", "/bo/pinoria-companions", "/bo/pinoria-ward/learners", "/bo/pinoria-effects", "/bo/content",
    "/bo/system/audit", "/bo/system/ai-data",
    "/api/founder/ai/change-sets", "/api/founder/web-cms/manifests/sync", `/api/founder/ai/change-sets/${roleId}`, `/api/founder/ai/change-sets/${roleId}/approve`, `/api/founder/ai/change-sets/${roleId}/reject`, `/api/founder/ai/change-sets/${roleId}/reconcile`,
    "/api/founder/pinoria/wish/catalog", `/api/founder/pinoria/wish/catalog/bearers/${roleId}`, `/api/founder/pinoria/wish/catalog/wearables/${roleId}/projection`, "/api/founder/pinoria/wish/banners", `/api/founder/pinoria/wish/banners/${roleId}/validation`, "/api/founder/pinoria/wish/rules", "/api/founder/pinoria/wish/release-phases", `/api/founder/pinoria/wish/release-phases/${roleId}/assign`, "/api/founder/pinoria/wish/resources/energy-seeds/learners", `/api/founder/pinoria/wish/resources/energy-seeds/learners/${roleId}/corrections`, "/api/founder/pinoria/companions/species", `/api/founder/pinoria/companions/species/${roleId}/activate`, "/api/founder/pinoria/companions/eggs",
    "/api/bo/context", "/api/bo/legacy-imports/pap21/dry-run", "/api/bo/legacy-imports/pap21/execute", "/api/bo/tv/displays", "/api/bo/tv/devices", `/api/bo/tv/devices/${roleId}/update`, "/api/bo/pinoria/effects/catalog", "/api/bo/pinoria/worlds", "/api/bo/pinoria/worlds/media", `/api/bo/pinoria/worlds/${roleId}/scenes`, "/api/bo/pinoria/onboarding/sets", `/api/bo/pinoria/onboarding/sets/${roleId}`, `/api/bo/pinoria/onboarding/students/${roleId}`, `/api/bo/pinoria/onboarding/students/${roleId}/grant`, `/api/bo/pinoria/onboarding/staff/${roleId}`, `/api/bo/pinoria/onboarding/staff/${roleId}/grant`, "/api/bo/pinoria/ward/sets", `/api/bo/pinoria/ward/sets/${roleId}`, `/api/bo/pinoria/ward/sets/${roleId}/members`, "/api/bo/pinoria/ward/set-webm-assets", "/api/bo/pinoria/ward/learners", `/api/bo/pinoria/ward/learners/${roleId}`, `/api/bo/pinoria/ward/learners/${roleId}/grants`, `/api/bo/pinoria/ward/learners/${roleId}/revocations`, `/api/bo/pinoria/ward/learners/${roleId}/loadout`, "/api/bo/web-cms/slots", `/api/bo/web-cms/slots/${roleId}`, `/api/bo/web-cms/slots/${roleId}/history`, `/api/bo/web-cms/slots/${roleId}/draft`, `/api/bo/web-cms/slots/${roleId}/publish`, `/api/bo/web-cms/slots/${roleId}/rollback`, "/api/bo/pinoria/ward/catalog", "/api/bo/pinoria/ward/catalog/items", `/api/bo/pinoria/ward/catalog/items/${roleId}`, "/api/bo/pinoria/ward/catalog/variants", `/api/bo/pinoria/ward/catalog/variants/${roleId}`, "/api/bo/learners", "/api/bo/identity/parents", "/api/bo/student-intakes", `/api/bo/student-intakes/${roleId}/void`, "/api/bo/practice/authoring-context", "/api/bo/practice/repertoire-access/context", "/api/bo/practice/repertoire-access", "/api/bo/practice/repertoire-access/grants", `/api/bo/practice/repertoire-access/grants/${roleId}/revoke`, "/api/bo/practice/resources", "/api/bo/practice/media", `/api/bo/practice/resources/${roleId}`, `/api/bo/practice/resources/${roleId}/drafts`, `/api/bo/practice/versions/${roleId}`, `/api/bo/practice/versions/${roleId}/pages`, `/api/bo/practice/versions/${roleId}/publish`, "/api/bo/open-studio/operations", "/api/bo/open-studio/listing-catalog", "/api/bo/open-studio/learners", "/api/bo/open-studio/passes", "/api/bo/open-studio/listings",
    "/api/bo/open-studio/member-path-centers/assign", "/api/bo/open-studio/passes/issue-monthly-path", "/api/bo/open-studio/admission",
    `/api/bo/open-studio/passes/${roleId}/claim-eligibility`, `/api/bo/open-studio/students/${roleId}/lifecycle`, `/api/bo/students/${roleId}/lifecycle`, `/api/bo/students/${roleId}/pinoria`, `/api/bo/students/${roleId}/pinoria/companions/${roleId}/feed`, `/api/bo/identity/parents/${roleId}/pin/reset`,
    "/api/bo/subscriptions", `/api/bo/subscriptions/${roleId}/renew`, `/api/bo/subscriptions/${roleId}/neutralize`, `/api/bo/subscriptions/${roleId}/projected-completion`,
    "/api/bo/billing/product-plans", "/api/bo/billing/sales",
    `/api/bo/billing/bills/${roleId}`, `/api/bo/billing/bills/${roleId}/transactions`, `/api/bo/billing/bills/${roleId}/void`, `/api/bo/billing/transactions/${roleId}/void`,
    "/api/bo/enrollments", `/api/bo/enrollments/${roleId}/end`,
    "/api/bo/centers", "/api/bo/delivery/bootstrap-state", "/api/bo/delivery/enrollment-activation", "/api/bo/delivery/terms", "/api/bo/delivery/term-weeks", `/api/bo/delivery/term-weeks/${roleId}/update`, `/api/bo/delivery/term-weeks/${roleId}/delete`, `/api/bo/delivery/terms/${roleId}/neutralize`, "/api/bo/delivery/learning-spaces", `/api/bo/delivery/learning-spaces/${roleId}/lifecycle`, `/api/bo/delivery/running-classes/${roleId}/lifecycle`, "/api/bo/delivery/calendar-scope", "/api/bo/delivery/calendar-exclusions", "/api/bo/delivery/calendar-exclusions/preview", `/api/bo/delivery/calendar-exclusions/${roleId}`,
    "/api/bo/delivery/running-classes", "/api/bo/delivery/running-class-blocks", "/api/bo/delivery/materializations",
    "/api/bo/policies/delivery/materialization.v1/versions",
    "/api/bo/policies/delivery/future_reservation.v1/stream", "/api/bo/policies/delivery/future_reservation.v1/effective", "/api/bo/policies/delivery/future_reservation.v1/versions", "/api/bo/policies/delivery/future_reservation.v1/versions/" + roleId + "/publish", `/api/bo/policies/delivery/materialization.v1/versions/${roleId}/publish`,
    "/api/bo/policies/open_studio/monthly_path_pass.v1/stream", "/api/bo/policies/open_studio/monthly_path_pass.v1/effective",
    "/api/bo/policies/open_studio/monthly_path_pass.v1/versions", `/api/bo/policies/open_studio/monthly_path_pass.v1/versions/${roleId}/publish`,
    "/api/bo/policies/open_studio/bring_a_friend.v1/stream", "/api/bo/policies/open_studio/public_acquisition.v1/versions", "/api/bo/policies/open_studio/cancellation.v1/effective",
    "/api/bo/path-programs", "/api/bo/running-classes", "/api/bo/syllabi", "/api/bo/sessions",
    "/api/bo/learning/syllabi", "/api/bo/learning/syllabi/owners", "/api/bo/learning/syllabi/media", `/api/bo/learning/syllabi/media/${roleId}/preview`, `/api/bo/learning/syllabi/${roleId}`, `/api/bo/learning/syllabi/${roleId}/draft`, `/api/bo/learning/syllabi/${roleId}/publish`, `/api/bo/learning/syllabi/${roleId}/next-draft`, `/api/bo/learning/syllabi/${roleId}/archive`, `/api/bo/learning/syllabi/versions/${roleId}/artchitect-profile`, `/api/bo/learning/syllabi/versions/${roleId}/pianohouse-profile`, `/api/bo/learning/syllabi/versions/${roleId}/little-piner-profile`,
    "/api/bo/access/roles", "/api/bo/access/permissions", "/api/bo/access/audit", "/api/bo/access/users",
    `/api/bo/access/roles/${roleId}`, `/api/bo/access/roles/${roleId}/duplicate`, `/api/bo/access/roles/${roleId}/update`, `/api/bo/access/roles/${roleId}/archive`,
    `/api/bo/access/users/${roleId}/staff-password/reset`,
    "/api/bo/workforce/staff-records", "/api/bo/workforce/staff-onboarding", "/api/bo/workforce/staff-registration-settings", "/api/bo/workforce/staff-registration-requests", "/api/bo/workforce/timekeeping", "/api/bo/workforce/timekeeping/centers", "/api/bo/workforce/duty/checkout-exceptions", `/api/bo/workforce/duty/checkout-exceptions/${roleId}/approve`, `/api/bo/workforce/timekeeping/${roleId}/corrections`, `/api/bo/workforce/timekeeping/${roleId}/resolve-missed-checkout`, "/api/bo/workforce/planning/check-in-exceptions", "/api/bo/workforce/planning/check-in-exceptions/centers", `/api/bo/workforce/planning/check-in-exceptions/${roleId}`, `/api/bo/workforce/planning/check-in-exceptions/${roleId}/approve`, `/api/bo/workforce/planning/check-in-exceptions/${roleId}/decline`, `/api/bo/workforce/staff-registration-requests/${roleId}/approve`, `/api/bo/workforce/staff-registration-requests/${roleId}/reject`, "/api/bo/workforce/training/catalog", "/api/bo/workforce/training/modules", `/api/bo/workforce/training/modules/${roleId}/next-draft`, `/api/bo/workforce/training/modules/${roleId}/retire`, `/api/bo/workforce/training/assignments/${roleId}/signoff`, `/api/bo/workforce/training/qualifications/${roleId}/revoke`, "/api/bo/workforce/planning/bootstrap", "/api/bo/workforce/planning/shift-templates", `/api/bo/workforce/planning/shift-templates/${roleId}/status`, `/api/bo/workforce/planning/availability/${roleId}/void`, "/api/bo/workforce/planning/weekly", "/api/bo/workforce/planning/operational-assignment", "/api/bo/workforce/planning/assignment", "/api/bo/workforce/planning/assignment/cancel",
    "/api/bo/access/assignments", "/api/bo/access/assignments/remove", "/api/bo/access/users/status", "/api/bo/access/perimeter-reconcile",
    `/api/bo/workforce/staff-records/${roleId}`, `/api/bo/workforce/staff-records/${roleId}/status`, `/api/bo/workforce/staff-records/${roleId}/pinoria`,
    "/staff-login", "/staff-password/change", "/api/staff-auth/login", "/api/staff-auth/logout", "/api/staff-auth/status", "/api/staff-auth/change-password", `/api/bo/sessions/${roleId}/registrations`, `/api/bo/delivery/sessions/${roleId}/syllabus-binding`,
    "/_next/static/app.js", "/favicon.ico",
  ]) {
    assert.deepEqual(decideHostBoundary(BO_HOSTNAME, pathname), { action: "next" }, pathname);
  }
});

test("BO cannot reach TOS, Companion, Founder, or unapproved BO routes", () => {
  for (const pathname of [
    "/bo/workforce-term-weeks", "/bo/pinoria-world", "/bo/pinoria-ward", "/bo/pinoria-ward/sets", "/bo/system/users", "/bo/system/roles",
    "/dashboard", "/schedule", "/classroom", "/timesheet", "/check-in", "/companion",
    "/bo/tvs", "/bo/tvs/", "/bo/tvs/tv_123",
    "/api/workforce/context", "/api/tos-learning/sessions/day", "/api/tos-learning/open-studio/day", "/api/companion/login",
    "/founder", "/founder/sessions", "/api/founder/sessions", "/api/founder/pinoria/wish/catalog/extra", "/api/founder/pinoria/wish/catalog/wearables", `/api/founder/pinoria/wish/catalog/wearables/${roleId}`, `/api/founder/pinoria/wish/catalog/wearables/${roleId}/projection/extra`, "/api/founder/pinoria/wish/catalog/wearables/not-a-canonical-id/projection", "/api/founder/pinoria/wish/catalog/variants", `/api/founder/pinoria/wish/catalog/variants/${roleId}`, `/api/founder/pinoria/wish/banners/${roleId}/delete`, `/api/founder/pinoria/wish/release-phases/${roleId}/assign/extra`, "/api/founder/pinoria/companions/species/not-a-canonical-id", `/api/founder/pinoria/companions/species/${roleId}/delete`, "/api/founder/web-cms/manifests", "/api/founder/web-cms/manifests/sync/extra", "/api/founder/web-cms/slots", "/api/founder/ai/change-sets/not-a-canonical-id", "/api/founder/ai/change-sets/------------------------------------", "/api/founder/ai/change-sets/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", `/api/founder/ai/change-sets/${roleId}/delete`, `/api/founder/ai/change-sets/${roleId}/approve/extra`, "/bo/users", "/bo/bookings", "/api/bo/users", "/api/bo/bookings", "/bo/training/builder/extra",
    `/api/bo/billing/product-plans/${roleId}/configure`, "/api/bo/billing/product-plans/not-a-canonical-id/configure", "/api/bo/billing/sales/extra", `/api/bo/billing/bills/${roleId}/delete`, "/api/bo/billing/bills/not-a-canonical-id", `/api/bo/billing/transactions/${roleId}/void/extra`,
    "/api/bo/legacy-imports/pap21", "/api/bo/legacy-imports/pap21/dry-run/extra", "/api/bo/legacy-imports/pap21/execute/extra",
    "/api/bo/web-cms/manifests/sync", "/api/bo/web-cms/slots/not-a-canonical-id", `/api/bo/web-cms/slots/${roleId}/retire`, `/api/bo/web-cms/slots/${roleId}/draft/extra`,
    "/bo/pinoria-world/extra", "/bo/pinoria-wish/extra", "/bo/pinoria-companions/extra", "/api/bo/pinoria/worlds/extra", `/api/bo/pinoria/worlds/${roleId}/scenes/extra`, "/api/bo/pinoria/worlds/learners/not-a-canonical-id", `/api/bo/pinoria/worlds/instances/${roleId}/delete/extra`, "/api/bo/pinoria/onboarding/sets/extra", `/api/bo/pinoria/onboarding/students/${roleId}/grant/extra`, "/api/bo/pinoria/ward/sets/not-a-canonical-id", `/api/bo/pinoria/ward/sets/${roleId}/delete`, `/api/bo/pinoria/ward/sets/${roleId}/members/extra`, "/api/bo/pinoria/ward/set-webm-assets/extra",
    "/api/bo/pinoria/ward/learners/not-a-canonical-id", `/api/bo/pinoria/ward/learners/${roleId}/delete`, `/api/bo/pinoria/ward/learners/${roleId}/loadout/extra`,
    "/api/bo/access/permissions/export", "/api/bo/access/audit/export", `/api/bo/access/roles/${roleId}/delete`,
    "/api/bo/delivery/learning-spaces/anything", "/api/bo/delivery/enrollment-activation/anything", "/api/bo/delivery/term-weeks/not-a-canonical-id/update", `/api/bo/delivery/term-weeks/${roleId}/remove`, `/api/bo/practice/resources/${roleId}/draft`, `/api/bo/practice/resources/${roleId}/publish`, `/api/bo/practice/versions/${roleId}/delete`,
    "/api/bo/policies/delivery/materialization.v1/versions/not-a-canonical-id/publish",
    "/api/bo/policies/delivery/future_reservation.v1/versions/not-a-canonical-id/publish", "/api/bo/policies/delivery/future_reservation.v1/delete", "/api/bo/delivery/sessions/not-a-canonical-id/syllabus-binding", `/api/bo/delivery/sessions/${roleId}/syllabus-binding/extra`,
    "/api/bo/policies/open_studio/monthly_path_pass.v1/versions/not-a-canonical-id/publish", "/api/bo/policies/open_studio/unknown.v1/stream",
    "/api/bo/learning/syllabi/media/not-a-canonical-id/preview", "/api/bo/learning/syllabi/media/extra", "/api/bo/learning/syllabi/versions/not-a-canonical-id/artchitect-profile", `/api/bo/learning/syllabi/${roleId}/delete`,
    "/api/bo/policies/open_studio/monthly_path_pass.v1/delete", "/api/bo/sessions/not-a-canonical-id/registrations",
    "/api/bo/open-studio/listing-catalog/extra", "/api/bo/open-studio/learners/extra", "/api/bo/open-studio/students/not-a-canonical-id/lifecycle", "/api/bo/open-studio/students/0198d050-56c1-4ac5-b9ab-b0e45d912345/lifecycle", "/api/bo/open-studio/students/0198d050-56c1-7ac5-79ab-b0e45d912345/lifecycle", "/api/bo/open-studio/students/0198D050-56C1-7AC5-B9AB-B0E45D912345/lifecycle", `/api/bo/open-studio/students/${roleId}/lifecycle/extra`,
    `/api/bo/student-intakes/${roleId}/void/extra`, "/api/bo/student-intakes/not-a-canonical-id/void", "/api/bo/workforce/staff-records/not-a-canonical-id", `/api/bo/students/${roleId}/pinoria/companions/${roleId}/ritual`, `/api/bo/students/${roleId}/pinoria/companions/not-a-canonical-id/feed`, "/api/bo/workforce/training/delete-all", "/api/bo/workforce/training/modules/not-a-canonical-id/retire", "/api/bo/workforce/planning/anything", "/api/bo/workforce/planning/operational-assignment/extra", "/api/bo/workforce/planning/assignment/cancel/anything", "/api/bo/workforce/timekeeping/not-a-canonical-id/corrections", `/api/bo/workforce/timekeeping/${roleId}/delete`, `/api/bo/workforce/timekeeping/${roleId}/corrections/extra`, "/api/bo/workforce/duty/checkout-exceptions/not-a-canonical-id/approve", `/api/bo/workforce/duty/checkout-exceptions/${roleId}/delete`, `/api/bo/workforce/duty/checkout-exceptions/${roleId}/approve/extra`,
    `/api/bo/workforce/staff-records/${roleId}/anything`, `/api/bo/workforce/staff-records/${roleId}/pinoria/anything`, `/api/bo/access/users/${roleId}/staff-password/reset/again`, "/staff-password/forgot", "/staff-password/reset", "/api/staff-auth/forgot-password", "/api/staff-auth/reset-password", "/staff-pin/change", "/api/staff-pin/login", "/api/staff-pin/status", "/api/staff-pin/change", "/api/staff-pin/configure",

  ]) {
    assert.deepEqual(decideHostBoundary(BO_HOSTNAME, pathname), { action: "not_found" }, pathname);
  }
});

test("the retired team hostname always returns not found without a redirect", () => {
  for (const pathname of ["/", "/dashboard", "/bo", "/founder"]) {
    assert.deepEqual(decideHostBoundary(RETIRED_TEAM_HOSTNAME, pathname), { action: "not_found" }, pathname);
  }
});

test("join host is bounded to the employee registration surface", () => {
  for (const pathname of ["/staff/register", "/staff/register/", "/api/staff-registration", "/api/staff-registration/", "/_next/static/app.js", "/favicon.ico"]) assert.deepEqual(decideHostBoundary(STAFF_REGISTRATION_HOSTNAME, pathname), { action: "next" }, pathname);
  for (const pathname of ["/", "/bo", "/bo/staff", "/api/bo/workforce/staff-registration-requests", "/staff-login"]) assert.deepEqual(decideHostBoundary(STAFF_REGISTRATION_HOSTNAME, pathname), { action: "not_found" }, pathname);
});

test("staff registration paths are denied outside join while local and preview development remain usable", () => {
  for (const host of [TOS_HOSTNAME, BO_HOSTNAME, RETIRED_TEAM_HOSTNAME, "www.pinohouse.art"]) {
    for (const pathname of ["/staff/register", "/api/staff-registration"]) assert.deepEqual(decideHostBoundary(host, pathname), { action: "not_found" }, `${host}${pathname}`);
  }
  assert.deepEqual(decideHostBoundary("localhost:3000", "/staff/register"), { action: "next" });
  assert.deepEqual(decideHostBoundary("preview.example.workers.dev", "/api/staff-registration"), { action: "next" });
});

test("local and preview hosts retain existing development behavior", () => {
  assert.deepEqual(decideHostBoundary("localhost:3000", "/dashboard"), { action: "next" });
  assert.deepEqual(decideHostBoundary("preview.example.workers.dev", "/bo"), { action: "next" });
});


test("PAP-863: exact P0 BO pages and transport APIs are admitted, but never on TOS host", () => {
  const id = "0198d050-56c1-7ac5-b9ab-b0e45d912345";
  const approved = [
    "/bo/student-visits", "/bo/missions", "/bo/workforce/compensation",
    "/bo/workforce/payroll", "/bo/workforce/payroll/extra-time", "/bo/pinoria-tv-policy",
    "/api/bo/learning/missions", "/api/bo/learning/missions/" + id,
    "/api/bo/student-visits", "/api/bo/student-visits/check-in", "/api/bo/student-visits/" + id,
    "/api/bo/student-visits/" + id + "/check-out", "/api/bo/student-visits/" + id + "/correct",
    "/api/bo/workforce/payroll/periods", "/api/bo/workforce/payroll/periods/" + id,
    "/api/bo/workforce/payroll/periods/" + id + "/staff-rollup",
    "/api/bo/workforce/payroll/periods/" + id + "/settlements",
    "/api/bo/workforce/payroll/periods/" + id + "/staff/" + id + "/preview",
    "/api/bo/workforce/payroll/periods/" + id + "/staff/" + id + "/finalize",
    "/api/bo/workforce/payroll/settlements/" + id + "/paid",
    "/api/bo/workforce/payroll/extra-time/reviews",
    "/api/bo/workforce/payroll/extra-time/reviews/" + id,
    "/api/bo/workforce/payroll/extra-time/reviews/" + id + "/decision",
    "/api/bo/workforce/staff-records/" + id + "/private/compensation",
    "/api/bo/workforce/staff-records/" + id + "/private/compensation/" + id,
    ...["head","versions","version","active","drafts","publish","revert"]
      .map(suffix => "/api/bo/pinoria/tv-config/policy/" + suffix),
  ];
  for (const route of approved) {
    assert.deepEqual(decideHostBoundary(BO_HOSTNAME, route), {action:"next"}, route);
    assert.deepEqual(decideHostBoundary(TOS_HOSTNAME, route), {action:"not_found"}, route);
    if (route.startsWith("/bo/")) assert.equal(requiresBoStaffPasswordSession(BO_HOSTNAME, route), true, route);
  }
});

test("PAP-863: BO P0 allowlist cannot widen to arbitrary private API or unapproved routes", () => {
  for (const route of [
    "/bo/workforce/payroll/any", "/bo/missions/delete", "/bo/student-visits/extra",
    "/api/bo/learning/missions/forged", "/api/bo/student-visits/extra",
    "/api/bo/student-visits/check-in/extra", "/api/bo/workforce/payroll/periods/forged",
    "/api/bo/workforce/payroll/periods/0000/staff-rollup",
    "/api/bo/workforce/payroll/extra-time/reviews/forged/decision",
    "/api/bo/workforce/staff-records/forged/private/compensation",
    "/api/bo/pinoria/tv-config/policy/delete", "/api/bo/pinoria/worlds/instances/private",
    "/api/bo/any-private-resource", "/api/bo/admin", "/api/tos-learning/sessions/day",
  ]) assert.deepEqual(decideHostBoundary(BO_HOSTNAME, route), {action:"not_found"}, route);
});

test("Shared Views BO paths are host-isolated and module-scoped", () => {
  for (const path of ["/api/bo/views/students", "/api/bo/views/classes", "/api/bo/views/subscriptions", "/api/bo/views/subscriptions/reorder", "/api/bo/views/subscriptions/0198d050-56c1-7ac5-b9ab-b0e45d912345/rename", "/api/bo/views/classes/reorder", "/api/bo/views/students/0198d050-56c1-7ac5-b9ab-b0e45d912345/rename", "/api/bo/views/students/0198d050-56c1-7ac5-b9ab-b0e45d912345"]) {
    assert.deepEqual(decideHostBoundary(BO_HOSTNAME, path), { action: "next" }, path);
    assert.deepEqual(decideHostBoundary(TOS_HOSTNAME, path), { action: "not_found" }, path);
  }
  for (const path of ["/api/bo/views/other", "/api/bo/views/students/garbage", "/api/bo/views/classes/abc/more", "/api/bo/views/subscriptions/garbage", "/api/bo/views/subscriptions/123/rename", "/api/bo/views/subscriptions/0198d050-56c1-7ac5-b9ab-b0e45d912345/private", "/api/bo/views/subscriptions-extra"]) {
    assert.deepEqual(decideHostBoundary(BO_HOSTNAME, path), { action: "not_found" }, path);
  }
});

import { boPublicViewCoreRoute } from "./bo-public-view-route-guard";

test("Shared Views transport operations pass both BO host and Core route guards", () => {
  const id = "12345678-1234-4123-8123-123456789abc";
  for (const moduleKey of ["students", "classes", "subscriptions"]) {
    for (const [suffix, method] of [["", "GET"], ["", "POST"], ["/reorder", "PUT"], ["/" + id, "PATCH"], ["/" + id, "DELETE"], ["/" + id + "/rename", "PATCH"]] as const) {
      const path = "/api/bo/views/" + moduleKey + suffix;
      assert.deepEqual(decideHostBoundary(BO_HOSTNAME, path), { action: "next" }, path);
      assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art", path), { action: "next" }, path);
      assert.deepEqual(decideHostBoundary(TOS_HOSTNAME, path), { action: "not_found" }, path);
      assert.deepEqual(decideHostBoundary("ho.staging.pinohouse.art", path), { action: "not_found" }, path);
      assert.equal(boPublicViewCoreRoute(path.slice("/api/bo/".length), method), path.slice("/api/bo/".length));
    }
  }
});


test("HO staging serves only the consolidated authenticated CSS authority route", () => {
  const ho = "ho.staging.pinohouse.art";
  const bo = "bo.staging.pinohouse.art";
  for (const method of ["GET", "HEAD"]) {
    assert.deepEqual(decideHostBoundary(ho, "/bo-skeleton/ho-scoped.css", method), { action: "next" });
  }
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    assert.deepEqual(decideHostBoundary(ho, "/bo-skeleton/ho-scoped.css", method), { action: "not_found" });
  }
  for (const retired of ["styles.css", "playground.css", "playground-v22.css", "playground-v23.css", "full-detail-v24.css", "full-detail-v25.css"]) {
    assert.deepEqual(decideHostBoundary(ho, "/bo-skeleton/" + retired), { action: "not_found" });
  }
  assert.deepEqual(decideHostBoundary(bo, "/bo-skeleton/ho-scoped.css"), { action: "not_found" });
  // TOS/general hosts are filtered again by the authenticated skeleton controller;
  // their existing broad public route policy must not be narrowed by HO changes.
  assert.deepEqual(decideHostBoundary("tos.staging.pinohouse.art", "/bo-skeleton/ho-scoped.css"), { action: "next" });
  // PAP-1017: Production HO is not a generic host; unmounted ingress must fail closed.
  assert.deepEqual(decideHostBoundary("ho.pinohouse.art", "/bo-skeleton/ho-scoped.css"), { action: "not_found" });
});

test("PAP-1016 retired HO prototype is never served on any host or method", () => {
  for (const host of ["ho.staging.pinohouse.art", "ho.pinohouse.art", "bo.staging.pinohouse.art", "tos.staging.pinohouse.art", "pino-team-os-staging.minhtri-van42.workers.dev"]) {
    for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]) {
      for (const path of ["/prototype", "/prototype/", "/prototype/anything"]) {
        assert.deepEqual(decideHostBoundary(host, path, method), { action: "not_found" }, `${host} ${method} ${path}`);
      }
    }
  }
  for (const path of ["/ho", "/ho/centers", "/ho/system/users", "/ho/learning/missions", "/ho/pinoria/worlds"]) {
    assert.deepEqual(decideHostBoundary("ho.staging.pinohouse.art", path, "GET"), { action: "next" }, path);
  }
});

test("PAP-1028 canonical BO legacy stylesheets are exact GET/HEAD-only assets",()=>{
  for (const host of ["bo.staging.pinohouse.art","bo.pinohouse.art"]) {
    for (const css of ["/team-legacy-global.css","/bo-legacy-foundation.css"]) {
      for (const method of ["GET","HEAD"]) assert.deepEqual(decideHostBoundary(host,css,method),{action:"next"});
      for (const method of ["POST","PUT","DELETE"]) assert.deepEqual(decideHostBoundary(host,css,method),{action:"not_found"});
      for (const bad of [css+".js",css+"/extra",css+"%2Fextra"]) assert.deepEqual(decideHostBoundary(host,bad),{action:"not_found"});
    }
  }
  for (const host of ["tos.staging.pinohouse.art","join.pinohouse.art","ho.staging.pinohouse.art"]) {
    assert.deepEqual(decideHostBoundary(host,"/bo/workforce-term-weeks"),{action:"not_found"});
  }
});


test("PAP-1035 staging Worker-first Enrollment GET admission is exact, never Production or write",()=>{
 const bo="bo.staging.pinohouse.art",u="019d9881-1025-7000-8000-000000001244";
 const approved=[
  `/api/bo/subscriptions/${u}`,`/api/bo/subscriptions/${u}/enrollments`,
  `/api/bo/subscriptions/${u}/placement`,`/api/bo/enrollments/${u}`, "/api/bo/enrollments/capacity"
 ];
 for(const p of approved){
  for(const method of ["GET","HEAD"]) assert.deepEqual(decideHostBoundary(bo,p,method),{action:"next"},p+" "+method);
  for(const method of ["POST","PATCH","PUT","DELETE","OPTIONS"]) assert.deepEqual(decideHostBoundary(bo,p,method),{action:"not_found"},p+" "+method);
  for(const host of [BO_HOSTNAME,TOS_HOSTNAME,"tos.staging.pinohouse.art","ho.staging.pinohouse.art","bo.staging.pinohouse.art.evil.test"])
   assert.deepEqual(decideHostBoundary(host,p,"GET"), host==="bo.staging.pinohouse.art.evil.test"?{action:"next"}:{action:"not_found"},host+" "+p);
 }
 for(const p of [
  "/api/bo/subscriptions/bad","/api/bo/subscriptions/"+u+"/children",
  "/api/bo/subscriptions/"+u+"/placement/extra","/api/bo/enrollments/"+u+"/unknown-read",
  "/api/bo/enrollments/capacity/extra","/api/bo/enrollments/no"
 ]) assert.deepEqual(decideHostBoundary(bo,p),{action:"not_found"},p);
});

test("PAP-3165 BO Bản tin page and proxy: Staging-only exact host/verb fence", () => {
  const staging = "bo.staging.pinohouse.art", other = ["bo.pinohouse.art", "ho.staging.pinohouse.art", "tos.staging.pinohouse.art"];
  const page = "/bo/news", list = "/api/bo/news";
  const id = "01912345-6789-7abc-8def-0123456789ab";
  const detail = `${list}/${id}`;
  const respond = `${list}/${id}/blocks/EX-01/responses`;
  assert.deepEqual(decideHostBoundary(staging, page, "GET"), { action: "next" });
  assert.deepEqual(decideHostBoundary(staging, page, "HEAD"), { action: "next" });
  assert.equal(requiresBoStaffPasswordSession(staging, page), true);
  assert.deepEqual(decideHostBoundary(staging, list, "GET"), { action: "next" });
  assert.deepEqual(decideHostBoundary(staging, list, "PUT"), { action: "next" });
  assert.deepEqual(decideHostBoundary(staging, detail, "GET"), { action: "next" });
  assert.deepEqual(decideHostBoundary(staging, respond, "POST"), { action: "next" });
  for (const host of other) {
    for (const [p, m] of [[page, "GET"], [list, "GET"], [list, "PUT"], [detail, "GET"], [respond, "POST"]] as const) {
      assert.deepEqual(decideHostBoundary(host, p, m), { action: "not_found" }, `${host} ${m} ${p}`);
    }
  }
  for (const m of ["POST", "PATCH", "DELETE"]) {
    assert.deepEqual(decideHostBoundary(staging, list, m), { action: "not_found" }, `list ${m}`);
    assert.deepEqual(decideHostBoundary(staging, detail, m), { action: "not_found" }, `detail ${m}`);
  }
  assert.deepEqual(decideHostBoundary(staging, respond, "GET"), { action: "not_found" });
  for (const bad of [`${list}/`, `${list}/not-a-uuid`, `${list}/${id}/blocks/../responses`, `${list}/${id}/blocks/EX-01/extra`, `${list}/${id}/extra`]) {
    assert.deepEqual(decideHostBoundary(staging, bad, "POST"), { action: "not_found" }, bad);
  }
});

test("PAP-1220 Classroom Diary path and Core read facade: BO Staging-only, no HO/Production/write",()=>{
  const staging="bo.staging.pinohouse.art",other=["bo.pinohouse.art","ho.staging.pinohouse.art","tos.staging.pinohouse.art"];
  const page="/bo/classroom-diaries",list="/api/bo/learning/path-diaries";
  const diaryId="01912345-6789-7abc-8def-0123456789ab",detail=list+"/"+diaryId;
  assert.deepEqual(decideHostBoundary(staging,page,"GET"),{action:"next"});
  assert.deepEqual(decideHostBoundary(staging,page,"HEAD"),{action:"next"});
  for(const p of [list,detail]) assert.deepEqual(decideHostBoundary(staging,p,"GET"),{action:"next"},p);
  assert.equal(requiresBoStaffPasswordSession(staging,page),true);
  for(const host of other)for(const p of [page,list,detail])
    assert.deepEqual(decideHostBoundary(host,p,"GET"),{action:"not_found"},host+" "+p);
  for(const method of ["POST","PATCH","PUT","DELETE","OPTIONS"])for(const p of [page,list,detail])
    assert.deepEqual(decideHostBoundary(staging,p,method),{action:"not_found"},method+" "+p);
  assert.deepEqual(decideHostBoundary(staging,list,"HEAD"),{action:"not_found"});
  for(const bad of [page+"/extra",page+"%2f",list+"/unknown",detail+"/evidence",list+"/"+diaryId+"/missions",list+"/wrong",list+"/"])
    assert.deepEqual(decideHostBoundary(staging,bad,"GET"),{action:"not_found"},bad);
});
test("PAP-1252 BO TV Health GET is exact Staging-only host ingress", () => {
  const route = "/api/bo/tv/operator-health";
  const bo = "bo.staging.pinohouse.art";
  assert.deepEqual(decideHostBoundary(bo, route, "GET"), { action: "next" });
  for (const method of ["HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
    assert.deepEqual(decideHostBoundary(bo, route, method), { action: "not_found" }, method);
  }
  for (const host of ["bo.pinohouse.art", "ho.staging.pinohouse.art", "tos.staging.pinohouse.art", "join.pinohouse.art"]) {
    assert.deepEqual(decideHostBoundary(host, route, "GET"), { action: "not_found" }, host);
  }
  for (const path of [route + "/extra", route + "/", route + "%2fextra", route.toUpperCase(), "/api/bo/tv/operator-healthz"]) {
    assert.deepEqual(decideHostBoundary(bo, path, "GET"), { action: "not_found" }, path);
  }
});

test("PAP-1332 exact BO Staging Mission linked Diary GET enters existing BFF only", () => {
  const id = "01a19638-51bf-7444-8a3e-10adc1b2bf20";
  const base = "/api/bo/learning/mission-assignments/" + id;
  const path = base + "/diaries";
  const bo = "bo.staging.pinohouse.art";
  assert.deepEqual(decideHostBoundary(bo, path, "GET"), {action:"next"});
  assert.deepEqual(decideHostBoundary(bo, path + "/", "GET"), {action:"next"});
  // Existing Assignment read/write/cancel remains unchanged.
  assert.deepEqual(decideHostBoundary(bo, base, "GET"), {action:"next"});
  assert.deepEqual(decideHostBoundary(bo, base, "PUT"), {action:"next"});
  assert.deepEqual(decideHostBoundary(bo, base + "/cancel", "POST"), {action:"next"});
  for (const method of ["HEAD","OPTIONS","POST","PUT","PATCH","DELETE"])
    assert.deepEqual(decideHostBoundary(bo, path, method), {action:"not_found"}, method);
  // Not an authority for Production or adjacent HO/TOS/foreign hosts.
  for (const host of ["bo.pinohouse.art","ho.staging.pinohouse.art","tos.staging.pinohouse.art",
    "pino-team-os-staging.minhtri-van42.workers.dev","bo.staging.pinohouse.art.evil.example"])
    assert.deepEqual(decideHostBoundary(host, path, "GET"), {action:"not_found"}, host);
  for (const invalid of [base + "/diaries/extra",base + "/diary",base + "/cancel/diaries",
    "/api/bo/learning/mission-assignments/0000/diaries",base + "/diaries%2f",
    "/api/bo/learning/mission-assignments//diaries"])
    assert.deepEqual(decideHostBoundary(bo, invalid, "GET"), {action:"not_found"}, invalid);
});

test("PAP-1181: exact Staging BO affiliation host/verb fence excludes every production and adjacent route", () => {
  const path = "/api/bo/staging-fixtures/center-affiliations";
  const staging = "bo.staging.pinohouse.art";
  assert.deepEqual(decideHostBoundary(staging, path, "POST"), { action: "next" });
  for (const verb of ["GET", "HEAD", "PUT", "PATCH", "DELETE", "OPTIONS"])
    assert.deepEqual(decideHostBoundary(staging, path, verb), { action: "not_found" }, verb);
  for (const host of ["bo.pinohouse.art", "ho.staging.pinohouse.art", "tos.staging.pinohouse.art",
    "pino-team-os-staging.minhtri-van42.workers.dev", "bo.staging.pinohouse.art.evil.example"])
    assert.deepEqual(decideHostBoundary(host, path, "POST"), { action: "not_found" }, host);
  for (const wrong of [path + "/", path + "/extra", path + "%2fextra", path.toUpperCase(),
    "/api/bo/staging-fixtures/center-affiliations-other",
    "/api/bo/staging-fixtures/center-affiliations//"])
    assert.deepEqual(decideHostBoundary(staging, wrong, "POST"), { action: "not_found" }, wrong);
});

test("PAP-1479 Student name-only PATCH is BO-Staging-only and never a wildcard", () => {
  const id = "01a1a61c-ab78-7ade-8a26-37c0aaef0332";
  const path = "/api/bo/students/" + id;
  const bo = "bo.staging.pinohouse.art";
  assert.deepEqual(decideHostBoundary(bo, path, "PATCH"), { action: "next" });
  for (const method of ["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS"])
    assert.deepEqual(decideHostBoundary(bo, path, method), { action: "not_found" }, method);
  for (const host of ["bo.pinohouse.art", "ho.staging.pinohouse.art",
    "tos.staging.pinohouse.art", "pino-team-os-staging.minhtri-van42.workers.dev",
    "bo.staging.pinohouse.art.evil.example"])
    assert.deepEqual(decideHostBoundary(host, path, "PATCH"), { action: "not_found" }, host);
  for (const invalid of [path + "/", path + "/edit", path + "%2F", path.toUpperCase(),
    "/api/bo/students/not-a-uuid", "/api/bo/students/" + id.slice(0,-1) + "z",
    "/api/bo/students/" + id.replace("-7ade-", "-4ade-")])
    assert.deepEqual(decideHostBoundary(bo, invalid, "PATCH"), { action: "not_found" }, invalid);
  // Existing lifecycle read remains a separate, read-only route.
  assert.deepEqual(decideHostBoundary(bo, path + "/lifecycle", "GET"), { action: "next" });
});


// PAP-1486 / Epic PAP-1097 PNR-WARD — regression for real G4 404 on
// POST /set/starter. The BFF itself already handled the route, but
// global host boundary silently denied Starter and Set member media.
test("PAP-1486 admits exact Self Set Starter/Apply/Clear and member media only on BO Staging", () => {
  const bo="bo.staging.pinohouse.art",self="01a18140-10b8-70d3-ad6b-3e747a0cddea";
  const root="/api/bo/pinoria/selfs/"+self+"/set";
  const reads=[root,root+"/media/0",root+"/media/7"];
  const commands=[root+"/starter",root+"/apply",root+"/clear"];
  for(const path of reads){
    assert.deepEqual(decideHostBoundary(bo,path,"GET"),{action:"next"},path);
    for(const verb of ["POST","PATCH","PUT","DELETE","HEAD","OPTIONS"])
      assert.deepEqual(decideHostBoundary(bo,path,verb),{action:"not_found"},path+" "+verb);
  }
  for(const path of commands){
    assert.deepEqual(decideHostBoundary(bo,path,"POST"),{action:"next"},path);
    for(const verb of ["GET","PATCH","PUT","DELETE","HEAD","OPTIONS"])
      assert.deepEqual(decideHostBoundary(bo,path,verb),{action:"not_found"},path+" "+verb);
  }
  for(const host of ["bo.pinohouse.art","tos.staging.pinohouse.art","ho.staging.pinohouse.art","join.pinohouse.art"]){
    for(const path of [...reads,...commands])
      assert.deepEqual(decideHostBoundary(host,path,commands.includes(path)?"POST":"GET"),{action:"not_found"},host+path);
  }
  for(const path of [
    root+"/media/8",root+"/media/-1",root+"/media/00",root+"/media/x",
    root+"/starter/extra",root+"/starter/",root+"/apply/extra",root+"/erase",
    root+"/clear/extra",root+"/media/0/raw",
    root.replace(self,"01a18140-10b8-60d3-ad6b-3e747a0cddea")+"/starter",
    root.replace(self,"forged")+"/starter"
  ])for(const method of ["GET","POST"])
    assert.deepEqual(decideHostBoundary(bo,path,method),{action:"not_found"},path+" "+method);
});

test("PAP-1979 exact published Starter catalog is GET on BO Staging only",()=>{
 const path="/api/bo/pinoria/avatars/starter-sets";
 assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art",path,"GET"),{action:"next"});
 for(const host of [BO_HOSTNAME,"ho.staging.pinohouse.art","tos.staging.pinohouse.art","unknown.invalid"])
  assert.deepEqual(decideHostBoundary(host,path,"GET"),{action:"not_found"});
 for(const method of ["HEAD","POST","PATCH","DELETE"])assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art",path,method),{action:"not_found"});
 assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art",path+"/extra","GET"),{action:"not_found"});
});

test("PAP-2067 Afterschool PIN commands are exact BO Staging POST routes", () => {
  const staging = "bo.staging.pinohouse.art";
  const root = "/api/bo/identity/afterschool-users/" + roleId + "/pin/";
  for (const command of ["issue-initial", "reset"]) {
    assert.deepEqual(decideHostBoundary(staging, root + command, "POST"), { action: "next" });
    assert.deepEqual(decideHostBoundary(staging, root + command, "GET"), { action: "not_found" });
    assert.deepEqual(decideHostBoundary(BO_HOSTNAME, root + command, "POST"), { action: "not_found" });
    assert.deepEqual(decideHostBoundary("ho.staging.pinohouse.art", root + command, "POST"), { action: "not_found" });
  }
  assert.deepEqual(decideHostBoundary(staging, root + "reset/extra", "POST"), { action: "not_found" });
  assert.deepEqual(decideHostBoundary(staging, root.replace(roleId, "invalid") + "reset", "POST"), { action: "not_found" });
});

// PAP-2097 — only exact HO Staging definition catalog GET/POST.
test("HO World private facade host and method fence",()=>{const path="/api/ho/pinoria/worlds",host="ho.staging.pinohouse.art";for(const method of ["GET","POST"])assert.deepEqual(decideHostBoundary(host,path,method),{action:"next"});for(const method of ["PATCH","PUT","DELETE","HEAD"])assert.deepEqual(decideHostBoundary(host,path,method),{action:"not_found"});for(const other of ["bo.staging.pinohouse.art","tos.staging.pinohouse.art","ho.pinohouse.art",BO_HOSTNAME])for(const method of ["GET","POST"])assert.deepEqual(decideHostBoundary(other,path,method),{action:"not_found"});for(const suffix of ["/","/instances","/"+roleId])assert.deepEqual(decideHostBoundary(host,path+suffix,"POST"),{action:"not_found"});const id="019a0000-0000-7000-8000-000000000001";for(const [suffix,allowed] of [["/media","POST"],["/"+id,"PATCH"],["/"+id+"/scenes","POST"],["/scenes/"+id+"/save","PUT"]]){for(const m of ["GET","POST","PATCH","PUT","DELETE","HEAD"]){assert.deepEqual(decideHostBoundary(host,path+suffix,m),{action:m===allowed?"next":"not_found"});for(const other of ["bo.staging.pinohouse.art","tos.staging.pinohouse.art","ho.pinohouse.art",BO_HOSTNAME])assert.deepEqual(decideHostBoundary(other,path+suffix,m),{action:"not_found"});}}for(const suffix of ["/bad/scenes","/scenes/"+id+"/save/extra","/"+id+"/layers","/instances/"+id+"/save", "/"+id+"/scenes/"])for(const m of ["POST","PATCH","PUT"])assert.deepEqual(decideHostBoundary(host,path+suffix,m),{action:"not_found"});});

 test("PAP-1886 History exact host and method fence",()=>{
  const p="/api/bo/identity/afterschool-users/"+roleId+"/history";
  assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art",p,"GET"),{action:"next"});
  for(const host of [BO_HOSTNAME,"ho.staging.pinohouse.art","tos.staging.pinohouse.art","example.invalid"])
    assert.deepEqual(decideHostBoundary(host,p,"GET"),{action:"not_found"});
  for(const method of ["POST","HEAD","DELETE","PATCH"]) assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art",p,method),{action:"not_found"});
  assert.deepEqual(decideHostBoundary("bo.staging.pinohouse.art",p+"/other","GET"),{action:"not_found"});
 });

// PAP-2134 · BO Post Draft + PAP-2228 · Piner Post: exact Staging-only draft verbs and Person GET; no aliases or Publish.
test("PAP-2228 Piner Post Person lookup + PAP-2134 BO Post Draft exact host and method fence",()=>{
 const page="/bo/piner-posts",base="/api/bo/learning/piner-posts",people=base+"/people",record=base+"/01912345-6789-7abc-8def-0123456789ab";
 const methods=["GET","HEAD","POST","PATCH","PUT","DELETE","OPTIONS"];
 for(const [path,allowed] of [[page,["GET","HEAD"]],[base,["GET","POST"]],[people,["GET"]],[record,["GET","PATCH"]]] as const){
  for(const method of methods){assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,path,method),{action:(allowed as readonly string[]).includes(method)?"next":"not_found"});}
  for(const host of [BO_HOSTNAME,TOS_HOSTNAME,TOS_STAGING_HOSTNAME,HO_STAGING_HOSTNAME,"localhost","unknown.invalid"])for(const method of methods)assert.deepEqual(decideHostBoundary(host,path,method),{action:"not_found"});
 }
 assert.equal(requiresBoStaffPasswordSession(BO_STAGING_HOSTNAME,page),true);
 for(const path of [base+"/",base+"/publish",people+"/",people+"/extra",record+"/media",base+"/01912345-6789-4abc-8def-0123456789ab",base+"%2f",base.toUpperCase(),page+"/extra",page+"/"])assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,path,"GET"),{action:"not_found"});
});

test("PAP-2030 exact historical Wish Item record is HO staging GET only",()=>{
 const p="/api/ho/pinoria/pls-wish/config/item-record/"+roleId+"/3";
 assert.deepEqual(decideHostBoundary("ho.staging.pinohouse.art",p,"GET"),{action:"next"});
 for(const host of ["ho.staging.pinohouse.art","bo.staging.pinohouse.art","tos.staging.pinohouse.art",BO_HOSTNAME])for(const method of ["POST","PATCH","DELETE"])assert.deepEqual(decideHostBoundary(host,p,method),{action:"not_found"});
 for(const host of ["bo.staging.pinohouse.art","tos.staging.pinohouse.art",BO_HOSTNAME])assert.deepEqual(decideHostBoundary(host,p,"GET"),{action:"not_found"});
 for(const suffix of ["/x","/0","/3/extra"])assert.deepEqual(decideHostBoundary("ho.staging.pinohouse.art","/api/ho/pinoria/pls-wish/config/item-record/"+roleId+suffix,"GET"),{action:"not_found"});
});
test("PAP-2371 exact HO Learning Space ingress only",()=>{
 const root="/api/ho/learning-spaces",host=HO_STAGING_HOSTNAME,id=roleId;
 for(const [suffix,methods] of [["",["GET","POST"]],["/"+id,["GET","PATCH","DELETE"]],["/"+id+"/classes",["GET"]],["/"+id+"/history",["GET"]],["/",[]],["/bad",[]],["/"+id+"/extra",[]]] as const){
  for(const m of ["GET","HEAD","POST","PATCH","DELETE","PUT","OPTIONS"]){assert.deepEqual(decideHostBoundary(host,root+suffix,m),{action:(methods as readonly string[]).includes(m)?"next":"not_found"});for(const other of [BO_STAGING_HOSTNAME,TOS_STAGING_HOSTNAME,BO_HOSTNAME,"ho.pinohouse.art"])assert.deepEqual(decideHostBoundary(other,root+suffix,m),{action:"not_found"});}
 }
 assert.deepEqual(decideHostBoundary(host,"/api/HO/learning-spaces","GET"),{action:"not_found"});
});

test("PAP-2358 exact HO Staging Staff create and historical receipt only",()=>{
  for(const path of ["/api/ho/staff/create","/api/ho/staff/create/receipt"]){
    assert.deepEqual(decideHostBoundary(HO_STAGING_HOSTNAME,path,"POST"),{action:"next"});
    for(const method of ["GET","HEAD","PATCH","DELETE"])assert.deepEqual(decideHostBoundary(HO_STAGING_HOSTNAME,path,method),{action:"not_found"});
    for(const host of [BO_HOSTNAME,BO_STAGING_HOSTNAME,TOS_HOSTNAME,TOS_STAGING_HOSTNAME,"ho.pinohouse.art","localhost"])
      assert.deepEqual(decideHostBoundary(host,path,"POST"),{action:"not_found"});
  }
  for(const path of ["/api/ho/staff/create/other","/api/ho/staff/create/receipt/other","/api/ho/staff/CREATE","/api/ho/staff/create/"])
    assert.deepEqual(decideHostBoundary(HO_STAGING_HOSTNAME,path,"POST"),{action:"not_found"});
});

test("PAP-2358 exact HO Staging Staff directory GET only",()=>{
  const base="/api/ho/staff/directory",id="01900000-0000-7000-8000-000000000001";
  for(const path of [base,base+"/"+id]){
    assert.deepEqual(decideHostBoundary(HO_STAGING_HOSTNAME,path,"GET"),{action:"next"});
    for(const method of ["HEAD","POST","PATCH","DELETE","PUT","OPTIONS"])assert.deepEqual(decideHostBoundary(HO_STAGING_HOSTNAME,path,method),{action:"not_found"});
    for(const host of [BO_HOSTNAME,BO_STAGING_HOSTNAME,TOS_HOSTNAME,TOS_STAGING_HOSTNAME,"ho.pinohouse.art","localhost"])assert.deepEqual(decideHostBoundary(host,path,"GET"),{action:"not_found"});
  }
  for(const path of [base+"/",base+"/bad",base+"/"+id+"/extra",base+"/01900000-0000-4000-8000-000000000001","/api/ho/staff/DIRECTORY"])
    assert.deepEqual(decideHostBoundary(HO_STAGING_HOSTNAME,path,"GET"),{action:"not_found"});
});

test("PAP-2450 exact canonical TOS static namespace is Staging GET/HEAD and session gated", () => {
  const hosts = [TOS_STAGING_HOSTNAME,"pino-team-os-staging.minhtri-van42.workers.dev"];
  const paths = ["/tos","/tos/shift","/tos/shift/today","/tos/shift/schedule","/tos/shift/history","/tos/shift/income","/tos/shift-lead","/tos/classroom","/tos/classroom/019d9881-1025-7000-8000-000000000400/2026-11-29/opening"];
  for (const path of paths) {
    for (const host of hosts) {
      for (const method of ["GET","HEAD"]) assert.deepEqual(decideHostBoundary(host,path,method),{action:"next"});
      assert.equal(requiresTosStaffSession(host,path),true);
      for (const method of ["POST","PATCH","PUT","DELETE","OPTIONS"]) assert.deepEqual(decideHostBoundary(host,path,method),{action:"not_found"});
    }
    for (const host of [TOS_HOSTNAME,BO_HOSTNAME,BO_STAGING_HOSTNAME,HO_STAGING_HOSTNAME,"localhost","unknown.example"]) assert.deepEqual(decideHostBoundary(host,path),{action:"not_found"});
  }
  for (const path of ["/tos/","/tos/unknown","/tos/shift/today/","/tos/shift/%74oday","/tos/shift/today/extra","/tos/classroom/PAYROLL-CAMERA-MOCK-001","/tos/reception/arrivals","/tos/station/tv","/tos/classroom/record","/tos/training/certificates"]) assert.deepEqual(decideHostBoundary(TOS_STAGING_HOSTNAME,path),{action:"not_found"});
});

test("PAP-2838 retired GLOBAL instance host boundary is fail closed without altering HO catalog or scoped World",()=>{
 const id="0198d050-56c1-7ac5-b9ab-b0e45d912345",root="/api/bo/pinoria/worlds";
 const retired=[root+"/instances",root+"/learners",root+"/learners/"+id,root+"/learners/"+id+"/instances",root+"/instances/"+id,root+"/instances/"+id+"/set-live",root+"/instances/"+id+"/revoke",root+"/instances/"+id+"/reactivate",root+"/instances/"+id+"/scenes/"+id,root+"/instances/"+id+"/layers/"+id,root+"/students/"+id+"/live"];
 for(const host of [BO_STAGING_HOSTNAME,BO_HOSTNAME,HO_STAGING_HOSTNAME,TOS_STAGING_HOSTNAME,TOS_HOSTNAME])for(const method of ["GET","HEAD","POST","PUT","PATCH","DELETE"])for(const path of retired){assert.equal(decideHostBoundary(host,path,method).action,"not_found",host+" "+method+" "+path);assert.equal(decideHostBoundary(host,path+"/",method).action,"not_found")}
 assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME,"/api/ho/pinoria/worlds","GET").action,"next");
 assert.equal(decideHostBoundary(HO_STAGING_HOSTNAME,"/api/ho/pinoria/worlds","POST").action,"next");
 assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME,root,"GET").action,"next");
 const scoped="/api/bo/pinoria/avatars/"+id+"/world";
 assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME,scoped,"GET").action,"next");
 assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME,scoped+"/commands","POST").action,"next");
 assert.equal(decideHostBoundary(BO_HOSTNAME,scoped,"GET").action,"not_found");
 assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME,scoped+"/preview","GET").action,"next"); // PAP-2186 exact approved read-only ingress
});

test("PAP-2186 exact revision-bound Avatar World preview ingress",()=>{
 const id="0198d050-56c1-7ac5-b9ab-b0e45d912345", root="/api/bo/pinoria/avatars/"+id+"/world";
 for(const suffix of ["/preview","/preview/media"]){
  assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,root+suffix,"GET"),{action:"next"});
  for(const method of ["POST","PATCH","PUT","DELETE","HEAD","OPTIONS"])assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,root+suffix,method),{action:"not_found"});
  for(const host of [HO_STAGING_HOSTNAME,TOS_STAGING_HOSTNAME,BO_HOSTNAME,TOS_HOSTNAME,"ho.pinohouse.art","pino-team-os-staging.minhtri-van42.workers.dev","localhost","unknown.invalid"])assert.deepEqual(decideHostBoundary(host,root+suffix,"GET"),{action:"not_found"});
 }
 for(const p of [root+"/preview/",root+"/preview/media/",root+"/preview/media/extra",root+"/preview/extra",root+"/PREVIEW",root.replace(id,"bad")+"/preview",root.replace(id,"0198d050-56c1-4ac5-b9ab-b0e45d912345")+"/preview"])assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,p,"GET"),{action:"not_found"});
 assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,root,"GET"),{action:"next"});
 assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,root+"/commands","POST"),{action:"next"});
 assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME,root+"/commands","GET"),{action:"not_found"});
});

test("PAP-2524 exact BO Staging private lesson mapping ingress only", () => {
  const mission = "0198d050-56c1-7ac5-b9ab-b0e45d912345";
  const path = "/api/bo/learning/missions/" + mission + "/lesson-source";
  for (const method of ["GET", "PATCH"]) {
    assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME, path, method).action, "next");
    for (const host of [BO_HOSTNAME, HO_STAGING_HOSTNAME, TOS_STAGING_HOSTNAME, TOS_HOSTNAME, "localhost", "preview.workers.dev"]) {
      assert.equal(decideHostBoundary(host, path, method).action, "not_found");
    }
  }
  for (const method of ["HEAD", "POST", "PUT", "DELETE", "OPTIONS"]) {
    assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME, path, method).action, "not_found");
  }
  for (const malformed of [path + "/", path + "/child", path.replace(mission, "bad"), path.replace(mission, mission.toUpperCase()), path.replace("lesson-source", "Lesson-Source")]) {
    assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME, malformed, "GET").action, "not_found");
    assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME, malformed, "PATCH").action, "not_found");
  }
});
