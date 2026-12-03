import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { handleHoStagingRequest, type HoStagingAssetsEnv } from "./ho-worker-routing";
import { decideHostBoundary } from "./host-boundary";

const ho = "ho.staging.pinohouse.art", origin = "https://" + ho;
const publicHost = "join.pinohouse.art";
const paths = ["/staff/register", "/staff/register/", "/staff/register/extra", "/api/staff-registration", "/api/staff-registration/"];
const methods = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];

test("PAP-2488 retires HO registration review before auth, app or static asset dispatch", async () => {
  let reached = 0;
  const env: HoStagingAssetsEnv = { ASSETS: { async fetch() { reached++; throw Error("Unexpected asset dispatch"); } } };
  for (const path of paths) for (const method of methods) {
    assert.equal(decideHostBoundary(ho, path, method).action, "not_found");
    for (const query of ["", "?m1Preview=1"]) for (const cookie of ["", "pino_staff_password_session=synthetic"]) {
      const response = await handleHoStagingRequest(new Request(origin + path + query, { method, headers: { host: ho, cookie, "x-pino-ho-auth-page": "1" } }), env, async () => { reached++; return new Response("unexpected"); });
      assert.equal(response.status, 404);
      assert.equal(response.headers.get("cache-control"), "no-store");
    }
  }
  assert.equal(reached, 0);
});

test("PAP-2488 public registration and existing Staff auth remain unchanged", async () => {
  for (const method of ["GET", "HEAD"]) assert.equal(decideHostBoundary(publicHost, "/staff/register", method).action, "next");
  for (const method of ["GET", "POST"]) assert.equal(decideHostBoundary(publicHost, "/api/staff-registration", method).action, "next");
  for (const host of ["bo.staging.pinohouse.art", "tos.staging.pinohouse.art", "bo.pinohouse.art", "ho.pinohouse.art"]) for (const method of ["GET", "HEAD", "POST"]) for (const p of ["/staff/register", "/api/staff-registration"]) assert.equal(decideHostBoundary(host, p, method).action, "not_found");
  for (const p of ["/staff-login", "/staff-password/change"]) assert.equal(decideHostBoundary(ho, p, "GET").action, "next");
  assert.equal(decideHostBoundary(ho, "/api/staff-auth/login", "POST").action, "next");
  const env: HoStagingAssetsEnv = { ASSETS: { async fetch() { throw Error("Unexpected static handoff"); } } };
  const r = await handleHoStagingRequest(new Request("https://" + publicHost + "/staff/register"), env, async () => new Response("public intake", { headers: { "cache-control": "no-store", "content-security-policy": "default-src self" } }));
  assert.equal(r.status, 200); assert.equal(r.headers.get("cache-control"), "no-store");
  assert.equal(r.headers.get("content-security-policy"), "default-src self"); assert.equal(r.headers.get("x-robots-tag"), null);
});

test("PAP-2488 removes only hosted review controls and preserves local preview provenance", () => {
  const conf = JSON.parse(readFileSync("wrangler.ho-staging.json", "utf8")) as { vars: Record<string, unknown> };
  assert.equal(conf.vars.APP_ENV, "staging"); assert.equal(Object.hasOwn(conf.vars, "STAFF_REGISTRATION_M1_REVIEW"), false);
  assert.doesNotMatch(readFileSync("wrangler.jsonc", "utf8"), /STAFF_REGISTRATION_M1_REVIEW/);
  const m = readFileSync("middleware.ts", "utf8");
  assert.match(m, /forwarded\.delete\("x-pino-ho-auth-page"\)/);
  assert.match(m, /if \(normalizeHostname\(host\) === HO_STAGING_HOSTNAME &&\s*\["\/staff-login", "\/staff-password\/change"\]\.includes\(request\.nextUrl\.pathname\)\) \{\s*forwarded\.set\("x-pino-ho-auth-page", "1"\);/);
  const layout = readFileSync("app/staff/register/layout.tsx", "utf8");
  assert.match(layout, /=== HO_STAGING_HOSTNAME\) notFound\(\)/);
  assert.doesNotMatch(layout, /StaffRegistrationStageProvider|authorizeStaffRegistrationStage/);
  for (const p of ["app/staff/register/StaffRegistrationStageProvider.tsx", "app/staff/register/StaffRegistrationStageProvider.module.css", "lib/staff-registration-stage-admission.server.ts"]) assert.equal(existsSync(p), false);
  assert.equal(existsSync("app/staff/register/staff-registration-review-fixture.ts"), true);
  assert.equal(existsSync("scripts/native-m1-local/staff-registration-entry.tsx"), true);
});
