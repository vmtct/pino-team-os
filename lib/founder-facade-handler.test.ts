import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT, type JWTVerifyGetKey } from "jose";
import { handleFounderFacadeRequest, type FounderFacadeEnv } from "./founder-facade-handler";
import type { PinoCoreBinding } from "./founder-core";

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
    { path: ["global-tags", "definitions", "tag-id"], query: "?limit=1", method: "GET", status: 400 },
    { path: ["global-tags", "definitions"], query: "?offset=0", method: "POST", status: 400 },
    { path: ["global-tags", "definitions", "tag-id"], query: "?unknown=1", method: "PATCH", status: 400 },
    { path: ["global-tags", "definitions", "tag-id", "archive"], query: "?offset=0", method: "POST", status: 400 },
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
    const request = new Request(`https://bo.pinohouse.art/api/founder${rawPath}${item.query}`, {
      method: item.method,
      headers: {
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
  const request = new Request("https://bo.pinohouse.art/api/founder/global-tags/definitions?limit=2", {
    headers: { "cf-access-jwt-assertion": jwt },
  });
  const response = await handleFounderFacadeRequest(request, env(binding), ["global-tags", "definitions"], keyResolver);
  assert.equal(response.status, 401);
  assert.equal(called, false);
});
