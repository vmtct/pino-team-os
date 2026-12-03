import assert from "node:assert/strict";
import test from "node:test";
import { BoShellGateError } from "./bo-shell-gate";
import { handleBoContextRequest } from "./bo-context-handler";
import { handleBoOperationalReadRequest } from "./bo-read-handler";
import { authorizeHoShell, authorizeHoProductionShell, type HoEnv } from "./ho-auth";
import { HO_PRODUCTION_HOSTNAME, HO_PRODUCTION_ORIGIN, decideHoProductionIngress, safeHoProductionReturnTo, hoProductionRouteAllowed, targetsHoProductionHost } from "./ho-production-admission";
import { decideHostBoundary } from "./host-boundary";

const founderId = "synthetic-prod-founder";
const managerId = "synthetic-manager";
const production = {
  APP_ENV: "production",
  HO_PRODUCTION_ADMISSION: "enabled",
  HO_PRODUCTION_FOUNDER_USER_IDS: founderId,
};

function request(host = HO_PRODUCTION_HOSTNAME, passwordSession = true): Headers {
  const headers = new Headers({ host });
  if (passwordSession) headers.set("cookie", "pino_staff_password_session=synthetic-session");
  return headers;
}

function fixture(userId = founderId, founderProof: unknown = true, status = 200) {
  const calls: string[] = [];
  const binding: HoEnv["PINO_BO_CORE"] = {
    async executeWithStaffPassword(req, token) {
      assert.equal(token, "synthetic-session");
      assert.equal(req.method, "GET");
      calls.push(req.path);
      if (req.path === "context") {
        return { status: 200, requestId: "synthetic-context", body: { data: { userId, email: "test@example.invalid", surface: "BO", entitled: true } } };
      }
      if (req.path === "centers") {
        return { status: 200, requestId: "synthetic-centers", body: { data: [{ id: "synthetic-center" }] } };
      }
      assert.equal(req.path, "ho/admission");
      return { status, requestId: "synthetic-admission", body: { data: { admitted: founderProof } } };
    },
  };
  return { calls, env: { ...production, PINO_BO_CORE: binding } };
}

function denied(status: number) {
  return (error: unknown) => error instanceof BoShellGateError && error.status === status;
}

test("PAP-1017 requires explicit Production activation and a separate Founder cohort", async () => {
  const { calls, env } = fixture();
  for (const partialEnv of [
    { HO_PRODUCTION_ADMISSION: undefined },
    { HO_PRODUCTION_ADMISSION: "true" },
    { APP_ENV: undefined },
    { APP_ENV: "staging" },
    { HO_PRODUCTION_FOUNDER_USER_IDS: " , ", HO_PILOT_FOUNDER_USER_IDS: founderId },
  ]) {
    await assert.rejects(authorizeHoProductionShell(request(), { ...env, ...partialEnv }), denied(404));
  }
  assert.deepEqual(calls, []);
});

test("PAP-1017 denies wrong hosts, port aliases and forwarded-host inference before Core", async () => {
  const { calls, env } = fixture();
  for (const host of ["bo.pinohouse.art", "tos.pinohouse.art", "ho.staging.pinohouse.art", "ho.pinohouse.art:443", "ho.pinohouse.art.example.invalid"]) {
    const headers = request(host);
    headers.set("x-forwarded-host", HO_PRODUCTION_HOSTNAME);
    await assert.rejects(authorizeHoProductionShell(headers, env), denied(404));
  }
  assert.deepEqual(calls, []);
});

test("PAP-1017 anonymous or support-session-only requests cannot use HO", async () => {
  const { calls, env } = fixture();
  const anonymous = request(HO_PRODUCTION_HOSTNAME, false);
  await assert.rejects(authorizeHoProductionShell(anonymous, env), denied(401));
  anonymous.set("cookie", "pino_support_session=synthetic-only");
  await assert.rejects(authorizeHoProductionShell(anonymous, env), denied(401));
  assert.deepEqual(calls, []);
});

for (const userId of [managerId, "synthetic-staff"]) {
  test("PAP-1017 rejects an authenticated out-of-cohort actor " + userId, async () => {
    const { calls, env } = fixture(userId);
    await assert.rejects(authorizeHoProductionShell(request(), env), denied(403));
    assert.deepEqual(calls, ["context"]);
  });
}

test("PAP-1017 a cohort entry cannot grant Founder access to a Manager", async () => {
  const { calls, env } = fixture(managerId, false, 403);
  await assert.rejects(authorizeHoProductionShell(request(), { ...env, HO_PRODUCTION_FOUNDER_USER_IDS: managerId }), denied(403));
  assert.deepEqual(calls, ["context", "ho/admission"]);
});

test("PAP-1017 rejects malformed Founder proof and fails closed when Core is unavailable", async () => {
  const malformed = fixture(founderId, "true");
  const unavailable = fixture(founderId, false, 503);
  await assert.rejects(authorizeHoProductionShell(request(), malformed.env), denied(403));
  await assert.rejects(authorizeHoProductionShell(request(), unavailable.env), denied(503));
});

test("PAP-1017 exact Production host, cohort and canonical Founder proof admit the Founder", async () => {
  const { calls, env } = fixture();
  const result = await authorizeHoProductionShell(request(), env);
  assert.equal(result.userId, founderId);
  assert.deepEqual(calls, ["context", "ho/admission"]);
});

test("PAP-1017 Staging retains its separate cohort and the same Founder proof", async () => {
  const { calls, env } = fixture();
  const host = "ho.staging.pinohouse.art";
  await assert.rejects(authorizeHoShell(request(host), { ...env, APP_ENV: "staging" }), denied(403));
  const result = await authorizeHoShell(request(host), {
    ...env,
    APP_ENV: "staging",
    HO_PILOT_FOUNDER_USER_IDS: founderId,
  });
  assert.equal(result.userId, founderId);
  assert.deepEqual(calls, ["context", "context", "ho/admission"]);
});

test("PAP-1017 proposed ingress allows only exact Centers and existing session methods", () => {
  for (const [path, method] of [
    ["/", "GET"], ["/ho", "GET"], ["/ho/centers", "HEAD"],
    ["/staff-login", "GET"], ["/staff-password/change", "GET"],
    ["/api/staff-auth/status", "GET"], ["/api/bo/context", "GET"], ["/api/bo/centers", "GET"],
    ["/api/staff-auth/login", "POST"], ["/api/staff-auth/logout", "POST"],
    ["/api/staff-auth/change-password", "POST"],
  ]) assert.equal(hoProductionRouteAllowed(path, method), true, method + " " + path);

  for (const [path, method] of [
    ["/ho/staff", "GET"], ["/ho/system/roles", "GET"], ["/bo", "GET"], ["/tos-v4", "GET"],
    ["/ho/centers/extra", "GET"], ["/HO/centers", "GET"], ["/ho%2fcenters", "GET"],
    ["/api/bo/centers", "POST"], ["/api/bo/centers", "DELETE"], ["/api/staff-auth/login", "GET"],
    ["/api/staff-auth/reset-password", "POST"], ["/api/staff-auth/forgot-password", "POST"],
    ["/api/ho/staff-center-links/test/status", "POST"],
  ]) assert.equal(hoProductionRouteAllowed(path, method), false, method + " " + path);
});

function apiRequest(pathname: string, host = HO_PRODUCTION_HOSTNAME, urlHost = HO_PRODUCTION_HOSTNAME, method = "GET") {
  return new Request("https://" + urlHost + pathname, { headers: request(host), method });
}

test("PAP-1017 existing Context and Centers BFF require Founder proof before data access", async () => {
  const context = fixture();
  const contextResponse = await handleBoContextRequest(apiRequest("/api/bo/context"), context.env);
  assert.equal(contextResponse.status, 200);
  assert.equal((await contextResponse.json()).data.userId, founderId);
  assert.deepEqual(context.calls, ["context", "ho/admission"]);

  const centers = fixture();
  const centersResponse = await handleBoOperationalReadRequest(apiRequest("/api/bo/centers"), centers.env, "centers");
  assert.equal(centersResponse.status, 200);
  assert.deepEqual((await centersResponse.json()).data, [{ id: "synthetic-center" }]);
  assert.deepEqual(centers.calls, ["context", "ho/admission", "centers"]);
});

test("PAP-1017 guarded BFF rejects Manager and unavailable Founder proof without a Centers read", async () => {
  const manager = fixture(managerId);
  assert.equal((await handleBoContextRequest(apiRequest("/api/bo/context"), manager.env)).status, 403);
  assert.equal((await handleBoOperationalReadRequest(apiRequest("/api/bo/centers"), manager.env, "centers")).status, 403);
  assert.deepEqual(manager.calls, ["context", "context"]);

  const revoked = fixture(founderId, false);
  assert.equal((await handleBoOperationalReadRequest(apiRequest("/api/bo/centers"), revoked.env, "centers")).status, 403);
  assert.deepEqual(revoked.calls, ["context", "ho/admission"]);
});

test("PAP-1017 disabled, wrong-host and out-of-scope BFF calls cannot fall back to ordinary BO", async () => {
  const { calls, env } = fixture();
  for (const req of [
    apiRequest("/api/bo/context?centerId=synthetic"),
    apiRequest("/api/bo/centers"),
    apiRequest("/api/bo/context", "ho.staging.pinohouse.art"),
    apiRequest("/api/bo/context", HO_PRODUCTION_HOSTNAME, "bo.pinohouse.art"),
    apiRequest("/api/bo/context", "ho.pinohouse.art.", "ho.pinohouse.art."),
  ]) assert.equal((await handleBoContextRequest(req, env)).status, 404);
  assert.equal((await handleBoOperationalReadRequest(apiRequest("/api/bo/centers?limit=10"), env, "centers")).status, 404);
  assert.equal((await handleBoOperationalReadRequest(apiRequest("/api/bo/access/users"), env, "access/users")).status, 404);
  assert.equal((await handleBoOperationalReadRequest(apiRequest("/api/bo/centers"), { ...env, HO_PRODUCTION_ADMISSION: undefined }, "centers")).status, 404);
  assert.equal((await handleBoOperationalReadRequest(apiRequest("/api/bo/centers", HO_PRODUCTION_HOSTNAME, HO_PRODUCTION_HOSTNAME, "POST"), env, "centers")).status, 405);
  assert.deepEqual(calls, []);
});

test("PAP-1017 unmounted Production HO host and aliases cannot fall through to BO or static ingress", () => {
  const hosts = [HO_PRODUCTION_HOSTNAME, "HO.PINOHOUSE.ART", "ho.pinohouse.art:443", "ho.pinohouse.art.", " ho.pinohouse.art "];
  const paths = ["/", "/ho", "/ho/centers", "/staff-login", "/api/staff-auth/login", "/api/bo/context", "/api/bo/centers", "/api/bo/workforce/staff-records", "/api/bo/access/users", "/_next/static/chunks/chunk.js", "/bo-skeleton/ho-scoped.css", "/staff/register"];
  for (const host of hosts) {
    assert.equal(targetsHoProductionHost(host), true, host);
    for (const path of paths) for (const method of ["GET", "HEAD", "POST", "PATCH", "DELETE", "OPTIONS"]) {
      assert.deepEqual(decideHostBoundary(host, path, method), { action: "not_found" }, host+" "+method+" "+path);
    }
  }
  for (const host of ["ho.staging.pinohouse.art", "bo.pinohouse.art", "tos.pinohouse.art", "join.pinohouse.art"]) assert.equal(targetsHoProductionHost(host), false, host);
  assert.equal(decideHostBoundary("ho.staging.pinohouse.art", "/ho/centers", "GET").action, "next");
});

test("PAP-1017 exact production ingress is disabled by default and cannot be inferred from caller headers", () => {
  const req = (path: string, host = HO_PRODUCTION_HOSTNAME, urlOrigin = HO_PRODUCTION_ORIGIN) => new Request(urlOrigin + path, { headers: { host, "x-forwarded-host": HO_PRODUCTION_HOSTNAME, "x-pino-ho-admitted": "1" } });
  for (const disabled of [{}, { APP_ENV: "staging", HO_PRODUCTION_ADMISSION: "enabled", HO_PRODUCTION_FOUNDER_USER_IDS: "synthetic-founder" }, { ...production, HO_PRODUCTION_ADMISSION: "disabled" }, { ...production, HO_PRODUCTION_FOUNDER_USER_IDS: "" }]) {
    for (const path of ["/", "/ho/centers", "/staff-login", "/api/bo/centers", "/_next/static/chunks/chunk.js"]) assert.equal(decideHoProductionIngress(req(path), disabled), "deny", path);
  }
  for (const host of ["bo.pinohouse.art", "ho.pinohouse.art:443", "ho.pinohouse.art."]) assert.equal(decideHoProductionIngress(req("/ho/centers", host), production), "deny");
  for (const origin of ["http://ho.pinohouse.art", "https://ho.pinohouse.art:444", "https://bo.pinohouse.art"]) assert.equal(decideHoProductionIngress(req("/ho/centers", HO_PRODUCTION_HOSTNAME, origin), production), "deny");
  assert.equal(decideHoProductionIngress(req("/bo", "bo.pinohouse.art", "https://bo.pinohouse.art"), production), "not_targeted");
});

test("PAP-1017 configured ingress admits only exact Centers, guarded CSS, framework assets and same-origin session commands", () => {
  const req = (path: string, method = "GET", origin?: string, rsc?: string) => new Request(HO_PRODUCTION_ORIGIN + path, { method, headers: { host: HO_PRODUCTION_HOSTNAME, ...(origin ? { origin } : {}), ...(rsc ? { rsc } : {}) } });
  for (const method of ["GET", "HEAD"]) {
    assert.equal(decideHoProductionIngress(req("/", method), production), "redirect_centers");
    for (const path of ["/ho", "/ho/centers", "/ho/centers?record=SYNTHETIC_1", "/staff-login", "/staff-password/change?returnTo=%2Fho%2Fcenters", "/bo-skeleton/ho-scoped.css"]) assert.equal(decideHoProductionIngress(req(path, method), production), "application", path);
    assert.equal(decideHoProductionIngress(req("/_next/static/chunks/chunk-1.js", method), production), "framework_static");
  }
  for (const path of ["/api/staff-auth/status", "/api/bo/context", "/api/bo/centers"]) {
    assert.equal(decideHoProductionIngress(req(path), production), "application");
    assert.equal(decideHoProductionIngress(req(path, "HEAD"), production), "deny");
    assert.equal(decideHoProductionIngress(req(path + "?centerId=synthetic"), production), "deny");
  }
  for (const path of ["/api/staff-auth/login", "/api/staff-auth/logout", "/api/staff-auth/change-password"]) {
    assert.equal(decideHoProductionIngress(req(path, "POST", HO_PRODUCTION_ORIGIN), production), "application");
    for (const origin of [undefined, "null", "https://bo.pinohouse.art", "https://ho.pinohouse.art.evil.example"]) assert.equal(decideHoProductionIngress(req(path, "POST", origin), production), "deny");
    assert.equal(decideHoProductionIngress(req(path + "?x=1", "POST", HO_PRODUCTION_ORIGIN), production), "deny");
  }
  for (const path of ["/ho/staff", "/bo", "/staff/register", "/api/bo/workforce/staff-records", "/api/bo/access/users", "/api/staff-auth/reset-password", "/bo-skeleton/styles.css", "/_next/static/chunks/%2fsource.js", "/_next/static/chunks/chunk.js?x=1", "/ho/centers/extra", "/ho%2fcenters", "/ho/centers?record=a&record=b", "/ho/centers?other=1", "/staff-login?returnTo=%2Fbo", "/staff-login?returnTo=%2F%2Fevil.example"]) assert.equal(decideHoProductionIngress(req(path), production), "deny", path);
  for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) assert.equal(decideHoProductionIngress(req("/api/bo/centers", method, HO_PRODUCTION_ORIGIN), production), "deny");
  assert.equal(decideHoProductionIngress(req("/ho/centers?_rsc=abc", "GET", undefined, "1"), production), "application");
  assert.equal(decideHoProductionIngress(req("/ho/centers?_rsc=abc"), production), "deny");
});

test("PAP-1017 HO Production continuation cannot leave exact Centers routes or accept malformed record state", () => {
  assert.equal(safeHoProductionReturnTo("/ho"), "/ho");
  assert.equal(safeHoProductionReturnTo("/ho/centers?record=SYNTHETIC_1"), "/ho/centers?record=SYNTHETIC_1");
  for (const path of [null, "", "https://ho.pinohouse.art/ho/centers", "//evil.example", "/bo", "/ho/staff", "/ho/centers/", "/ho/../ho/centers", "/ho%2fcenters", "/ho/centers#fragment", "/ho/centers?record=a&record=b", "/ho/centers?record=%2F", "/ho/centers?redirect=/bo", "/ho?record=1"]) assert.equal(safeHoProductionReturnTo(path), null, String(path));
});

test("PAP-1017 existing generic HO authorization stays Staging-only even for enabled Production Founder",async()=>{
  const {env,calls}=fixture();
  await assert.rejects(authorizeHoShell(request(),env),denied(404));
  assert.deepEqual(calls,[]);
  assert.equal((await authorizeHoProductionShell(request(),env)).userId,founderId);
  assert.deepEqual(calls,["context","ho/admission"]);
});
test("PAP-1017 pending password-change session cannot access protected HO data",async()=>{
  const {env,calls}=fixture();
  env.PINO_BO_CORE={async executeWithStaffPassword(r){calls.push(r.path);return {status:403,requestId:"fixture",body:{error:{code:"ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED"}}};}};
  await assert.rejects(authorizeHoProductionShell(request(),env),(error:unknown)=>error instanceof BoShellGateError&&error.status===403&&error.code==="ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED");
  assert.equal((await handleBoOperationalReadRequest(apiRequest("/api/bo/centers"),env,"centers")).status,403);
  assert.deepEqual(calls,["context","context"]);
});
