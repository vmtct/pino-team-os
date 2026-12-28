import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT, type JWTVerifyGetKey } from "jose";
import { handleFounderFacadeRequest, type FounderFacadeEnv } from "./founder-facade-handler";
import type { PinoCoreBinding } from "./founder-core";
import { GLOBAL_TAG_HO_HOST, GLOBAL_TAG_MANAGEMENT_ROOT } from "./global-tag-host-contract";

const domain = "team.pino.invalid";
const boAudience = "bo-aud";
const tosAudience = "tos-aud";

async function jwtFixture(audience: string) {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwt = await new SignJWT({ email: "founder@pino.invalid" })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(`https://${domain}`)
    .setAudience(audience)
    .setSubject("founder-subject")
    .setExpirationTime("2h")
    .sign(privateKey);
  const keyResolver: JWTVerifyGetKey = async () => publicKey;
  return { jwt, keyResolver };
}

function env(binding: PinoCoreBinding): FounderFacadeEnv {
  return {
    PINO_CORE: binding,
    APP_ENV: "staging",
    HO_PILOT_FOUNDER_USER_IDS: "synthetic-founder-user",
    PINO_BO_CORE: {
      async executeWithStaffPassword(request, token) {
        if (token !== "synthetic-founder") return { status: 401, body: {}, requestId: "qa" };
        if (request.path === "context") return { status: 200, body: { data: { userId: "synthetic-founder-user", email: "qa@example.invalid", surface: "BO", entitled: true } }, requestId: "qa" };
        if (request.path === "ho/admission") return { status: 200, body: { data: { admitted: true } }, requestId: "qa" };
        throw new Error("Unexpected HO admission route");
      },
    },
    CF_ACCESS_TEAM_DOMAIN: domain,
    CF_ACCESS_BO_AUD: boAudience,
    CF_ACCESS_TOS_AUD: tosAudience,
  };
}

test("Founder facade rejects Cloudflare-only BO access before Core", async () => {
  const { jwt, keyResolver } = await jwtFixture(boAudience);
  let called = false;
  const binding: PinoCoreBinding = {
    async execute() { called = true; throw new Error("unexpected compatibility call"); },
    async executeWithStaffPassword() { called = true; throw new Error("unexpected password call"); },
  };
  const request = new Request("https://bo.pinohouse.art/api/founder/ai/change-sets", {
    headers: { "cf-access-jwt-assertion": jwt },
  });
  const response = await handleFounderFacadeRequest(request, env(binding), ["ai", "change-sets"], keyResolver);
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test("Founder facade rejects Cloudflare-only TOS access before Core", async () => {
  const { jwt, keyResolver } = await jwtFixture(tosAudience);
  let called = false;
  const binding: PinoCoreBinding = {
    async execute() { called = true; throw new Error("unexpected compatibility call"); },
    async executeWithStaffPassword() { called = true; throw new Error("unexpected password call"); },
  };
  const request = new Request("https://tos.pinohouse.art/api/founder/running-classes", {
    headers: { "cf-access-jwt-assertion": jwt },
  });
  const response = await handleFounderFacadeRequest(request, env(binding), ["running-classes"], keyResolver);
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test("Founder facade keeps local-password compatibility independent of Cloudflare audience", async () => {
  let password = "";
  const binding: PinoCoreBinding = {
    async executeWithStaffPassword(request, token) {
      password = token;
      assert.equal(request.path, "/ai/change-sets");
      return { status: 200, body: { data: [] }, requestId: "password-founder" };
    },
  };
  const request = new Request("https://bo.pinohouse.art/api/founder/ai/change-sets", {
    headers: { cookie: "pino_staff_password_session=local-founder" },
  });
  const response = await handleFounderFacadeRequest(request, env(binding), ["ai", "change-sets"]);
  assert.equal(response.status, 200);
  assert.equal(password, "local-founder");
});

test("PAP-2855 preserves exact tag query semantics and Core response without changing other routes", async () => {
  const cases = [
    { path: ["global-tags", "definitions"], query: "?limit=2&offset=3", method: "GET", status: 200 },
    { path: ["global-tags", "definitions"], query: "?limit=2&limit=3", method: "GET", status: 400 },
    { path: ["global-tags", "definitions"], query: "?unknown=%2B", method: "GET", status: 400 },
    { path: ["global-tags", "definitions", "0198d050-56c1-7ac5-b9ab-b0e45d912345"], query: "?limit=1", method: "GET", status: 400 },
    { path: ["global-tags", "definitions"], query: "?offset=0", method: "POST", status: 400 },
    { path: ["global-tags", "definitions", "0198d050-56c1-7ac5-b9ab-b0e45d912345"], query: "?unknown=1", method: "PATCH", status: 400 },
    { path: ["global-tags", "definitions", "0198d050-56c1-7ac5-b9ab-b0e45d912345", "archive"], query: "?offset=0", method: "POST", status: 400 },
    { path: ["global-tags", "definitions"], query: "", method: "POST", status: 201 },
    { path: ["global-tags", "definitions-extra"], query: "?limit=2", method: "GET", status: 200 },
    { path: ["ai", "change-sets"], query: "?limit=2", method: "GET", status: 200 },
  ];
  for (const item of cases) {
    let calls = 0;
    const rawPath = `/${item.path.join("/")}`;
    const tagRoute = item.path[0] === "global-tags" && item.path[1] === "definitions";
    const binding: PinoCoreBinding = {
      async execute() { throw new Error("compatibility call not allowed"); },
      async executeWithStaffPassword(request, token) {
        calls++;
        assert.equal(token, "synthetic-founder");
        assert.equal(request.method, item.method);
        assert.equal(request.path, rawPath + (tagRoute ? item.query : ""));
        assert.equal(request.idempotencyKey, "synthetic-command");
        assert.deepEqual(request.body, item.method === "GET" ? undefined : { label: "Synthetic" });
        return { status: item.status, body: { synthetic: true }, requestId: "synthetic-receipt" };
      },
    };
    const host = tagRoute ? GLOBAL_TAG_HO_HOST : "bo.pinohouse.art";
    const request = new Request(`https://${host}/api/founder${rawPath}${item.query}`, {
      method: item.method,
      headers: {
        host,
        origin: "https://" + host,
        cookie: "pino_staff_password_session=synthetic-founder",
        "content-type": "application/json",
        "idempotency-key": "synthetic-command",
      },
      ...(item.method === "GET" ? {} : { body: JSON.stringify({ label: "Synthetic" }) }),
    });
    const response = await handleFounderFacadeRequest(request, env(binding), item.path);
    assert.equal(calls, 1);
    assert.equal(response.status, item.status);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("x-request-id"), "synthetic-receipt");
    assert.deepEqual(await response.json(), { synthetic: true });
  }
});

test("PAP-2855 tag pagination does not admit Cloudflare-only identity", async () => {
  const { jwt, keyResolver } = await jwtFixture(boAudience);
  let called = false;
  const binding: PinoCoreBinding = {
    async execute() { called = true; throw new Error("unexpected compatibility call"); },
    async executeWithStaffPassword() { called = true; throw new Error("unexpected password call"); },
  };
  const request = new Request("https://" + GLOBAL_TAG_HO_HOST + GLOBAL_TAG_MANAGEMENT_ROOT + "?limit=2", {
    headers: { host: GLOBAL_TAG_HO_HOST, "cf-access-jwt-assertion": jwt },
  });
  const response = await handleFounderFacadeRequest(request, env(binding), ["global-tags", "definitions"], keyResolver);
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test("PAP-2863 native tag facade fails closed for host, environment, verb, origin and route alias", async () => {
  let calls = 0;
  const binding: PinoCoreBinding = { async executeWithStaffPassword() { calls++; throw new Error("No dispatch"); } };
  const id = "0198d050-56c1-7ac5-b9ab-b0e45d912345";
  const root = GLOBAL_TAG_MANAGEMENT_ROOT;
  for (const c of [
    { host: "bo.staging.pinohouse.art", path: root, method: "GET", status: 404 },
    { host: "tos.staging.pinohouse.art", path: root, method: "GET", status: 404 },
    { host: "ho.pinohouse.art", path: root, method: "GET", status: 404 },
    { host: "pino-team-os-staging.minhtri-van42.workers.dev", path: root, method: "GET", status: 404 },
    { host: GLOBAL_TAG_HO_HOST, path: root, method: "GET", environment: "production", status: 404 },
    { host: GLOBAL_TAG_HO_HOST, path: root, method: "PUT", status: 404 },
    { host: GLOBAL_TAG_HO_HOST, path: root + "/" + id + "/archive", method: "GET", status: 404 },
    { host: GLOBAL_TAG_HO_HOST, path: root + "/bad-id", method: "GET", status: 404 },
    { host: GLOBAL_TAG_HO_HOST, path: root + "/", method: "GET", status: 404 },
    { host: GLOBAL_TAG_HO_HOST, path: root.replace("global-tags", "%67lobal-tags"), method: "GET", status: 404 },
    { host: GLOBAL_TAG_HO_HOST, path: root, method: "POST", origin: "https://bo.staging.pinohouse.art", status: 403 },
    { host: GLOBAL_TAG_HO_HOST, path: root, method: "GET", headerHost: "bo.staging.pinohouse.art", status: 404 },
  ]) {
    const request = new Request("https://" + c.host + c.path, {
      method: c.method, headers: { host: c.headerHost ?? c.host, origin: c.origin ?? "https://" + c.host,
        cookie: "pino_staff_password_session=synthetic-founder", "content-type": "application/json" },
      ...(c.method === "GET" ? {} : { body: "{}" }),
    });
    const parts = decodeURIComponent(c.path).slice("/api/founder/".length).split("/");
    assert.equal((await handleFounderFacadeRequest(request, { ...env(binding), APP_ENV: c.environment ?? "staging" }, parts)).status, c.status, JSON.stringify(c));
  }
  assert.equal(calls, 0);
});

test("PAP-2863 native HO Founder admission must pass before Tag Core command", async () => {
  let writes = 0;
  const binding: PinoCoreBinding = { async executeWithStaffPassword() { writes++; return {status:201,body:{data:{}},requestId:"qa"}; } };
  const make = (cookie = "pino_staff_password_session=synthetic-founder") => new Request("https://" + GLOBAL_TAG_HO_HOST + GLOBAL_TAG_MANAGEMENT_ROOT, {
    method: "POST", headers: { host: GLOBAL_TAG_HO_HOST, origin: "https://" + GLOBAL_TAG_HO_HOST, cookie, "content-type": "application/json", "idempotency-key": "qa-tag-1" }, body: "{}",
  });
  const parts = ["global-tags", "definitions"];
  assert.equal((await handleFounderFacadeRequest(make(""), env(binding), parts)).status,401);
  assert.equal((await handleFounderFacadeRequest(make(), { ...env(binding), HO_PILOT_FOUNDER_USER_IDS: "different-user" }, parts)).status,403);
  const denied = env(binding);
  denied.PINO_BO_CORE = {async executeWithStaffPassword(request, token) {
    if(request.path === "ho/admission")return {status:403,body:{data:{admitted:false}},requestId:"qa"};
    return env(binding).PINO_BO_CORE!.executeWithStaffPassword!(request,token);
  }};
  assert.equal((await handleFounderFacadeRequest(make(),denied,parts)).status,403);
  assert.equal(writes,0);
  assert.equal((await handleFounderFacadeRequest(make(),env(binding),parts)).status,201);
  assert.equal(writes,1);
});

test("PAP-3142 | HO Staging only, exact method, origin, founder and bounded JSON",async()=>{
  const host="ho.staging.pinohouse.art", root="/api/founder/pinoria/companions/v2/";
  const {decideHostBoundary}=await import("./host-boundary");
  const seen:string[]=[];
  const binding:PinoCoreBinding={async executeWithStaffPassword(request,token){
    assert.equal(token,"synthetic-founder");
    seen.push(request.path);
    return {status:200,body:{data:{}},requestId:"qa"};
  }};
  const call=(op:string,method:string,origin="https://"+host,body="{}",e=env(binding))=>{
    const url="https://"+host+root+op;
    return handleFounderFacadeRequest(new Request(url,{method,headers:{host,origin,cookie:"pino_staff_password_session=synthetic-founder","content-type":"application/json"},...(method==="GET"?{}:{body})}),e,["pinoria","companions","v2",op]);
  };
  for(const op of ["catalog","drafts","preview","publish","owned","grants","hatch"]){
    const method=op==="catalog"?"GET":"POST";
    assert.equal(decideHostBoundary(host,root+op,method).action,"next");
    for(const h of ["bo.staging.pinohouse.art","ho.pinohouse.art","tos.staging.pinohouse.art"])assert.equal(decideHostBoundary(h,root+op,method).action,"not_found");
    assert.equal((await call(op,method)).status,200);
    assert.equal(seen.at(-1),"/pinoria/companions/v2/"+op);
  }
  assert.equal((await call("catalog","POST")).status,404);
  assert.equal((await call("drafts","GET")).status,404);
  assert.equal((await call("drafts","POST","https://foreign.invalid")).status,403);
  assert.equal((await call("drafts","POST",undefined,"{")).status,400);
  assert.equal((await call("drafts","POST",undefined," ".repeat(512001))).status,413);
  assert.equal((await call("drafts","POST",undefined,"{}",{...env(binding),HO_PILOT_FOUNDER_USER_IDS:"no-access"})).status,403);
  assert.equal((await call("drafts","POST",undefined,"{}",{...env(binding),APP_ENV:"production"})).status,404);
  assert.equal(seen.length,7);
});
