// PAP-2432 / PAP-1746 PNR-APP-HUB. Offline synthetic boundary tests only.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { handlePinerAfterschoolPinAuth, handlePinerPrivatePortfolio, handlePinerHousePinoria } from "./piner-afterschool-pin-bff.mjs";

const ORIGIN = "https://app.staging.pinohouse.art";
const BASE = "/api/piner/portfolio/";
const NOW = Date.parse("2026-11-29T00:00:00.000Z");
const INSTANT = "2026-11-28T00:00:00.000Z";
const ID = "0193f065-f946-71e0-b7e9-677a4a34956f";
const POST = "0193f065-f946-71e0-b7e9-677a4a349570";
const ATT = "0193f065-f946-71e0-b7e9-677a4a349571";
const TOKEN = "B".repeat(43);
const CAP = "reader-test-capability-never-provisioned-live";
const PIN_CAP = "pin-test-capability-never-provisioned-live";
const MEDIA = `media/AFTERSCHOOL/${ID}/${POST}/2/${ATT}`;
const MYMEDIA = `media/MYTIME/${POST}/2/${ATT}`;
const LIST = `list?program=AFTERSCHOOL&studentId=${ID}&limit=10`;
const DETAIL = `detail?program=MYTIME&postId=${POST}`;
const CURSOR = { postId: POST, occurredAt: INSTANT, editorialVersion: 2 };
const POST_DTO = { postId: POST, editorialVersion: 2, caption: "Authorized photo", occurredAt: INSTANT,
  media: [{ attachmentId: ATT, position: 1 }] };

function fixture() {
  const calls = [], rates = [], names = [];
  let reply;
  const env = { APP_ENV: "staging", PRIVATE_PORTFOLIO_READER_ENABLED: "true",
    PRIVATE_PORTFOLIO_READER_SERVICE_KEY: CAP,
    PINER_AFTERSCHOOL_SESSION_SEAL_KEY: Buffer.alloc(32, 0x47).toString("base64url"),
    PINER_AFTERSCHOOL_PIN_BFF_ENABLED: "true", PINER_SYNTHETIC_REVIEW_ENABLED: "true",
    AFTERSCHOOL_PIN_BFF_SERVICE_KEY: PIN_CAP,
    PINER_AFTERSCHOOL_RATE_GUARD: { idFromName(name) { names.push(name); return name; }, get() {
      return { async fetch(r) { rates.push(await r.json()); return new Response(null, { status: 200 }); } };
    } },
    PINO_PRIVATE_PORTFOLIO_CORE: { async execute(r, cap) {
      calls.push({ r, cap });
      if (cap !== CAP) return new Response("private diagnostic", { status: 403 });
      if (reply) return reply();
      const kind = new URL(r.url).pathname.split("/").at(-1);
      const headers = { "set-cookie": "FORBIDDEN", "x-internal": "FORBIDDEN", location: "https://private.invalid/object" };
      if (kind === "media") return new Response(new Uint8Array([137, 80, 78, 71]), { headers: { ...headers, "content-type": "image/png" } });
      const data = kind === "subjects" ? [{ id: ID, displayName: "Member", center: "FORBIDDEN" }]
        : kind === "detail" ? { ...POST_DTO, objectKey: "FORBIDDEN" }
        : { items: [{ ...POST_DTO, bearer: "FORBIDDEN" }], nextCursor: CURSOR, objectKey: "FORBIDDEN" };
      return Response.json({ data, token: "FORBIDDEN" }, { headers });
    } },
  };
  return { env, calls, rates, names, setReply(fn) { reply = fn; } };
}
function req(path = "subjects", cookie = "", options = {}) {
  return new Request((options.originUrl ?? ORIGIN) + BASE + path, {
    method: options.method ?? "GET", headers: {
      origin: ORIGIN, "sec-fetch-site": "same-origin", "cf-connecting-ip": "203.0.113.9", cookie,
      authorization: "Bearer browser-forgery", "x-internal": "browser-forgery", ...options.headers,
    },
  });
}
const handle = (r, env, at = NOW) => handlePinerPrivatePortfolio(r, env, { now: () => at });
async function cookieFor(x, authState = "AUTHENTICATED", expiresAt = new Date(NOW + 86400000).toISOString()) {
  // Obtain a real production-format seal via the existing PIN handler; no duplicate crypto.
  x.env.PINO_AFTERSCHOOL_CORE = { executePrivate: async () => Response.json({ data: { token: TOKEN, authState, expiresAt } }) };
  const response = await handlePinerAfterschoolPinAuth(new Request(ORIGIN + "/api/piner/afterschool/pin/login", {
    method: "POST", headers: { origin: ORIGIN, "cf-connecting-ip": "203.0.113.9" },
    body: JSON.stringify({ phone: "0912345678", pin: "123456" }),
  }), x.env, { now: () => NOW });
  assert.equal(response.status, 200);
  x.calls.length = x.rates.length = x.names.length = 0;
  return response.headers.get("set-cookie").split(";")[0];
}
async function denied(x, r, status, at = NOW) {
  const before = x.calls.length;
  const response = await handle(r, x.env, at);
  assert.equal(response.status, status, r.url);
  assert.equal(x.calls.length, before, "rejected request reached Core");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("set-cookie"), null);
}

test("reader gate and configuration are independent of valid PIN/synthetic enablement", async () => {
  for (const override of [
    { PRIVATE_PORTFOLIO_READER_ENABLED: undefined }, { PRIVATE_PORTFOLIO_READER_ENABLED: "false" },
    { PRIVATE_PORTFOLIO_READER_ENABLED: true }, { APP_ENV: "production" },
    { PRIVATE_PORTFOLIO_READER_SERVICE_KEY: undefined }, { PRIVATE_PORTFOLIO_READER_SERVICE_KEY: "short" },
    { PRIVATE_PORTFOLIO_READER_SERVICE_KEY: " ".repeat(40) }, { PRIVATE_PORTFOLIO_READER_SERVICE_KEY: "x".repeat(257) },
    { PRIVATE_PORTFOLIO_READER_SERVICE_KEY: PIN_CAP },
    { PINO_PRIVATE_PORTFOLIO_CORE: undefined }, { PINO_PRIVATE_PORTFOLIO_CORE: { executePrivate() { throw Error("old PIN transport"); } } },
    { PINER_AFTERSCHOOL_SESSION_SEAL_KEY: "bad" },
  ]) {
    const x = fixture(), cookie = await cookieFor(x);
    Object.assign(x.env, override);
    await denied(x, req("subjects", cookie), 503);
  }
  const x = fixture(), cookie = await cookieFor(x);
  x.env.PRIVATE_PORTFOLIO_READER_SERVICE_KEY = "wrong-reader-capability-never-provisioned-live";
  const response = await handle(req("subjects", cookie), x.env);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: { code: "PORTFOLIO_READ_DENIED" } });
});

test("sealed session missing/tamper/expiry/restricted and invalid clock fail closed", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  for (const value of ["", "__Host-PINO_AFTERSCHOOL=forged", cookie.slice(0, -4) + "AAAA"]) await denied(x, req("subjects", value), 401);
  await denied(x, req("subjects", cookie), 401, NOW + 86400000);
  await denied(x, req("subjects", cookie), 401, NOW - 31 * 86400000);
  await denied(x, req("subjects", cookie), 503, NaN);
  const restricted = await cookieFor(x, "PIN_CHANGE_REQUIRED", new Date(NOW + 600000).toISOString());
  await denied(x, req("subjects", restricted), 409);
});

test("canonical origin and host are mandatory; generic non-same-origin metadata is denied", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  for (const headers of [
    { origin: "https://foreign.invalid" }, { origin: ORIGIN + ":443" }, { origin: "https://user@app.staging.pinohouse.art" },
    { origin: "null" }, { host: "foreign.invalid" }, { host: "app.staging.pinohouse.art:443" },
    ...["same-site", "cross-site", "none", ""].map((v) => ({ "sec-fetch-site": v })),
  ]) await denied(x, req(MEDIA, cookie, { headers }), 403);
  for (const originUrl of ["http://app.staging.pinohouse.art", "https://foreign.invalid", ORIGIN + ":8443"]) {
    await denied(x, req(MEDIA, cookie, { originUrl }), 403);
  }
  const r = req(MEDIA, cookie); r.headers.delete("sec-fetch-site");
  await denied(x, r, 403);
  // Service Requests may preserve a literal authority that URL parsing normalizes.
  for (const url of [ORIGIN + ":443/" + BASE.slice(1) + MEDIA, "https://user@app.staging.pinohouse.art" + BASE + MEDIA]) {
    await denied(x, { url, method: "GET", headers: req(MEDIA, cookie).headers }, 403);
  }
});

test("every exact same-origin GET operation permits absent Origin", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  for (const path of ["subjects", LIST, DETAIL, MEDIA, MYMEDIA]) {
    const r = req(path, cookie); r.headers.delete("origin");
    assert.equal((await handle(r, x.env)).status, 200, path);
    assert.equal(r.headers.has("origin"), false, "must not fabricate Origin");
  }
  assert.equal(x.calls.length, 5);
  assert.deepEqual(x.rates, Array.from({ length: 5 }, () => ({ action: "session" })));
});

function directRequest(path, cookie, origin = undefined) {
  const r = req(path, cookie, { headers: {
    "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document",
  } });
  if (origin === undefined) r.headers.delete("origin");
  else r.headers.set("origin", origin);
  return r;
}

test("direct-navigation subjects permits missing or matching Origin with original metadata", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  for (const origin of [undefined, ORIGIN]) {
    const r = directRequest("subjects", cookie, origin);
    const response = await handle(r, x.env);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { data: [{ id: ID, displayName: "Member" }] });
    assert.equal(r.headers.get("sec-fetch-site"), "none");
    assert.equal(r.headers.get("sec-fetch-mode"), "navigate");
    assert.equal(r.headers.get("sec-fetch-dest"), "document");
    assert.equal(r.headers.get("origin"), origin ?? null);
  }
  assert.deepEqual(x.rates, [{ action: "session" }, { action: "session" }]);
  assert.deepEqual(x.names, Array(2).fill("pap1887-v1:session:203.0.113.9"));
  await denied(x, directRequest("subjects", cookie, "https://foreign.invalid"), 403);
  await denied(x, directRequest("subjects", cookie, ORIGIN + ":443"), 403);
  await denied(x, directRequest("subjects", cookie, ""), 403);
});

test("direct-navigation subjects denies wrong or missing mode/dest and generic missing metadata", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  for (const origin of [undefined, ORIGIN]) {
    for (const [key, value] of [
      ["sec-fetch-mode", null], ["sec-fetch-mode", ""], ["sec-fetch-mode", "cors"], ["sec-fetch-mode", "Navigate"],
      ["sec-fetch-dest", null], ["sec-fetch-dest", ""], ["sec-fetch-dest", "empty"], ["sec-fetch-dest", "Document"],
      ["sec-fetch-site", null],
    ]) {
      const r = directRequest("subjects", cookie, origin);
      if (value === null) r.headers.delete(key); else r.headers.set(key, value);
      await denied(x, r, 403);
    }
    const r = directRequest("subjects", cookie, origin);
    for (const key of ["sec-fetch-site", "sec-fetch-mode", "sec-fetch-dest"]) r.headers.delete(key);
    await denied(x, r, 403);
  }
});

test("navigation exception never admits list/detail/media", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  for (const path of [LIST, DETAIL, MEDIA, MYMEDIA]) {
    for (const origin of [undefined, ORIGIN]) await denied(x, directRequest(path, cookie, origin), 403);
  }
});

test("same-site and cross-site always deny every operation including navigation-shaped subjects", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  for (const path of ["subjects", LIST, DETAIL, MEDIA, MYMEDIA]) {
    for (const site of ["same-site", "cross-site"]) {
      for (const origin of [undefined, ORIGIN]) {
        const r = directRequest(path, cookie, origin); r.headers.set("sec-fetch-site", site);
        await denied(x, r, 403);
      }
    }
  }
});

test("direct-navigation subjects still requires full sealed session, independent gate/capability and distributed rate guard", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  await denied(x, directRequest("subjects", ""), 401);
  await denied(x, directRequest("subjects", cookie.slice(0, -4) + "AAAA"), 401);
  await denied(x, directRequest("subjects", cookie), 401, NOW + 86400000);
  const restricted = await cookieFor(x, "PIN_CHANGE_REQUIRED", new Date(NOW + 600000).toISOString());
  await denied(x, directRequest("subjects", restricted), 409);
  for (const [key, value, status] of [
    ["PRIVATE_PORTFOLIO_READER_ENABLED", "false", 503],
    ["PRIVATE_PORTFOLIO_READER_SERVICE_KEY", undefined, 503],
    ["PINER_AFTERSCHOOL_RATE_GUARD", undefined, 503],
    ["PINER_AFTERSCHOOL_RATE_GUARD", { idFromName: (n) => n, get: () => ({ fetch: async () => new Response(null, { status: 429 }) }) }, 429],
    ["PINER_AFTERSCHOOL_RATE_GUARD", { idFromName: (n) => n, get: () => ({ fetch: async () => { throw Error("unavailable"); } }) }, 503],
  ]) {
    const previous = x.env[key]; x.env[key] = value;
    await denied(x, directRequest("subjects", cookie), status);
    x.env[key] = previous;
  }
  const missingIp = directRequest("subjects", cookie); missingIp.headers.delete("cf-connecting-ip");
  await denied(x, missingIp, 503);
  await denied(x, req("subjects", cookie, { originUrl: "https://foreign.invalid", headers: {
    "sec-fetch-site": "none", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document",
  } }), 403);
});

test("GET only and exact query/cursor grammar reject before Core", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  for (const method of ["POST", "PUT", "DELETE", "HEAD", "OPTIONS"]) await denied(x, req("subjects", cookie, { method }), 405);
  const cursor = `&cursorPostId=${POST}&cursorOccurredAt=${encodeURIComponent(INSTANT)}&cursorEditorialVersion=2`;
  for (const path of [
    "subjects?x=1", "subjects?", "subjects/", "unknown", LIST + "&program=AFTERSCHOOL", LIST + "&other=x",
    "list?program=MYTIME&limit=1&studentId=" + ID, "list?program=AFTERSCHOOL&limit=1",
    "list?program=OTHER&limit=1", "list?program=MYTIME", "list?program=MYTIME&limit=01",
    "list?program=MYTIME&limit=0", "list?program=MYTIME&limit=11", "list?program=MYTIME&limit=1.0",
    LIST.replace(ID, ID.toUpperCase()), LIST.replace("71e0", "41e0"),
    LIST + `&cursorPostId=${POST}`, LIST + cursor.replace("cursorEditorialVersion=2", "cursorEditorialVersion=02"),
    LIST + cursor.replace("cursorEditorialVersion=2", "cursorEditorialVersion=1"),
    LIST + cursor.replace(encodeURIComponent(INSTANT), "2026-11-28T00:00:00Z"),
    LIST + cursor + "&cursorPostId=" + POST, DETAIL + "&studentId=" + ID, DETAIL + "&postId=" + POST,
    DETAIL.replace(POST, "alias"), DETAIL + "&editorialVersion=2",
  ]) await denied(x, req(path, cookie), 400);
  // Retain raw strings here: WHATWG Request construction otherwise erases dot segments.
  for (const path of [`media/MYTIME/extra/../${POST}/2/${ATT}`, MYMEDIA.replace(POST, "%2e%2e/" + POST),
    MYMEDIA.replace("MYTIME/", "MYTIME\\")]) {
    await denied(x, { url: ORIGIN + BASE + path, method: "GET", headers: req(MYMEDIA, cookie).headers }, 400);
  }
});

test("path-only media grammar denies queries, aliases, extra/encoded/traversal components", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  for (const path of [MEDIA + "?x=1", MEDIA + "?", MEDIA + "/", MEDIA + "/extra", "media?program=MYTIME",
    MEDIA.replace("AFTERSCHOOL", "afterschool"), MEDIA.replace(ID, "alias"), MEDIA.replace(POST, POST.toUpperCase()),
    MEDIA.replace("/2/", "/02/"), MEDIA.replace("/2/", "/1/"), MEDIA.replace("/2/", "/2.0/"),
    MEDIA.replace("/2/", "/9007199254740992/"), MYMEDIA.replace("MYTIME/", `MYTIME/${ID}/`),
    MEDIA.replace(ID, "%2f"), MEDIA.replace(ID, "%252f"), MEDIA.replace(ID, "%5c"), MEDIA.replace(ID, "%252e%252e"),
    `media/AFTERSCHOOL/${ID}/extra/../alias/2/${ATT}`,
  ]) await denied(x, req(path, cookie), 400);
});

test("real distributed session action uses trusted platform IP and fails closed", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  for (const [namespace, expected] of [[undefined, 503], [{}, 503], [{ idFromName() { throw Error("private diagnostic"); }, get() {} }, 503],
    ...[429, 500, 204].map((status) => [{ idFromName: (n) => n, get: () => ({ fetch: async () => new Response(null, { status }) }) }, status === 429 ? 429 : 503]),
    [{ idFromName: (n) => n, get: () => ({ fetch: async () => { throw Error("private diagnostic"); } }) }, 503],
  ]) {
    x.env.PINER_AFTERSCHOOL_RATE_GUARD = namespace;
    await denied(x, req("subjects", cookie), expected);
  }
  const y = fixture(), goodCookie = await cookieFor(y);
  for (const ip of ["", "browser", "1.2.3.4,5.6.7.8"]) await denied(y, req("subjects", goodCookie, { headers: { "cf-connecting-ip": ip, "x-forwarded-for": "203.0.113.9" } }), 503);
  assert.equal((await handle(req("subjects", goodCookie), y.env)).status, 200);
  assert.deepEqual(y.rates, [{ action: "session" }]);
  assert.deepEqual(y.names, ["pap1887-v1:session:203.0.113.9"]);
});

test("subjects/list/detail/media forward only sealed bearer and dedicated capability, sanitize DTO and headers", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  // Reader does not require PIN/synthetic gates or old PIN capability/transport.
  x.env.PINER_AFTERSCHOOL_PIN_BFF_ENABLED = "false"; x.env.PINER_SYNTHETIC_REVIEW_ENABLED = "false";
  delete x.env.PINO_AFTERSCHOOL_CORE; delete x.env.AFTERSCHOOL_PIN_BFF_SERVICE_KEY;
  const paths = ["subjects", LIST, DETAIL, MEDIA, MYMEDIA,
    `list?program=MYTIME&limit=1&cursorPostId=${POST}&cursorOccurredAt=${encodeURIComponent(INSTANT)}&cursorEditorialVersion=2`,
    `detail?program=AFTERSCHOOL&studentId=${ID}&postId=${POST}`];
  for (const path of paths) {
    const response = await handle(req(path, cookie), x.env);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    for (const header of ["set-cookie", "x-internal", "location"]) assert.equal(response.headers.get(header), null);
    const { r, cap } = x.calls.at(-1), url = new URL(r.url);
    assert.equal(cap, CAP); assert.equal(r.method, "GET"); assert.equal(r.body, null);
    assert.deepEqual([...r.headers], [["authorization", "Bearer " + TOKEN]]);
    assert.equal(url.pathname, "/private/afterschool/portfolio/" + path.split(/[/?]/)[0]);
    if (path.startsWith("media/")) {
      assert.equal(response.headers.get("content-type"), "image/png");
      assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [137, 80, 78, 71]);
      assert.equal(url.searchParams.get("program"), path.includes("AFTERSCHOOL") ? "AFTERSCHOOL" : "MYTIME");
      assert.equal(url.searchParams.get("studentId"), path.includes("AFTERSCHOOL") ? ID : null);
      assert.equal(url.searchParams.get("postId"), POST); assert.equal(url.searchParams.get("attachmentId"), ATT);
      assert.equal(url.searchParams.get("editorialVersion"), "2");
    } else {
      const body = await response.json();
      if (path === "subjects") assert.deepEqual(body, { data: [{ id: ID, displayName: "Member" }] });
      else if (path.startsWith("list")) assert.deepEqual(body, { data: { items: [POST_DTO], nextCursor: CURSOR } });
      else assert.deepEqual(body, { data: POST_DTO });
      for (const secret of [TOKEN, CAP, cookie, "FORBIDDEN"]) assert.ok(!JSON.stringify(body).includes(secret));
      assert.equal(url.search, new URL(req(path).url).search);
    }
  }
});

test("Core error statuses, thrown diagnostics, invalid content types and DTOs are bounded", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  for (const status of [400, 401, 403, 404, 409, 429, 302, 418, 500]) {
    x.setReply(() => new Response(TOKEN + CAP + "internal error", { status, headers: { "set-cookie": cookie } }));
    const response = await handle(req("subjects", cookie), x.env);
    assert.equal(response.status, [400, 401, 403, 404, 409, 429].includes(status) ? status : 503);
    assert.deepEqual(await response.json(), { error: { code: "PORTFOLIO_READ_DENIED" } });
    assert.equal(response.headers.get("set-cookie"), null);
  }
  for (const reply of [() => { throw Error(TOKEN + CAP); }, () => new Response("not json", { headers: { "content-type": "application/json" } }),
    () => new Response("<html>private</html>"), () => Response.json({ data: [{ id: "alias", displayName: "Member" }] }),
    () => Response.json({ data: [{ id: ID, displayName: TOKEN }] }),
  ]) {
    x.setReply(reply);
    const response = await handle(req("subjects", cookie), x.env);
    assert.equal(response.status, 503); assert.deepEqual(await response.json(), { error: { code: "PORTFOLIO_UNAVAILABLE" } });
  }
  for (const data of [{ items: [POST_DTO] }, { items: [{ ...POST_DTO, media: [{ attachmentId: ATT, position: 2 }] }], nextCursor: null },
    { items: [POST_DTO], nextCursor: { ...CURSOR, editorialVersion: 1 } }]) {
    x.setReply(() => Response.json({ data }));
    assert.equal((await handle(req(LIST, cookie), x.env)).status, 503);
  }
  for (const mime of ["text/html", "image/svg+xml", "application/octet-stream", "image/png; charset=utf-8", "image/gif"]) {
    x.setReply(() => new Response("unsafe", { headers: { "content-type": mime } }));
    assert.equal((await handle(req(MEDIA, cookie), x.env)).status, 503);
  }
  for (const mime of ["image/png", "image/jpeg", "image/webp"]) {
    x.setReply(() => new Response(new Uint8Array([1, 2]), { headers: { "content-type": mime } }));
    assert.equal((await handle(req(MEDIA, cookie), x.env)).headers.get("content-type"), mime);
  }
});

test("actual Worker export wiring and default fetch deny all portfolio paths without fallback", async () => {
  // Load the actual source with only platform/build imports replaced for offline Node.
  let source = readFileSync(new URL("../piner-staging-worker.mjs", import.meta.url), "utf8");
  source = source.replace('import { WorkerEntrypoint } from "cloudflare:workers";', "class WorkerEntrypoint {}")
    .replace('import openNextWorker from "./.open-next/worker.js";', 'export const fallbackCalls = []; const openNextWorker = { fetch() { fallbackCalls.push("OpenNext"); throw Error("fallthrough"); } };');
  for (const path of ["./lib/piner-afterschool-pin-bff.mjs", "./lib/piner-auth-bff.mjs", "./lib/piner-afterschool-pin-dispatch.mjs"]) {
    source = source.replaceAll('"' + path + '"', JSON.stringify(new URL("../" + path.slice(2), import.meta.url).href));
  }
  const worker = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
  const x = fixture(), cookie = await cookieFor(x, "AUTHENTICATED", new Date(Date.now() + 3600000).toISOString());
  x.env.ASSETS = { fetch() { worker.fallbackCalls.push("ASSETS"); throw Error("fallthrough"); } };
  for (const path of ["", "/subjects", "/list", "/detail", "/media/MYTIME/alias", "/unknown"]) {
    const r = new Request(ORIGIN + "/api/piner/portfolio" + path, { headers: req("subjects", cookie).headers });
    assert.equal((await worker.default.fetch(r, x.env, {})).status, 404);
  }
  // The private SSR exception never opens the public Identity fetch surface.
  for (const path of ["subjects", LIST, DETAIL, MEDIA]) {
    for (const r of [directRequest(path, cookie), req(path, cookie)]) {
      r.headers.delete("origin");
      assert.equal((await worker.default.fetch(r, x.env, {})).status, 404);
    }
  }
  assert.equal(x.calls.length, 0); assert.deepEqual(worker.fallbackCalls, []);
  const named = new worker.PinerPrivatePortfolioControlPlane(); named.env = x.env;
  assert.equal((await named.fetch(req("subjects", cookie))).status, 200);
  assert.equal(typeof worker.PinerSyntheticReviewControlPlane.prototype.verify, "function");
  assert.equal(typeof worker.PinerHousePinoriaControlPlane.prototype.fetch, "function");
  const internal = new Request(ORIGIN + "/api/piner/house/pinoria/" + ID, { headers: req("subjects", cookie).headers });
  assert.equal((await worker.default.fetch(internal, x.env, {})).status, 404);
  const config = JSON.parse(readFileSync(new URL("../wrangler.piner-staging.jsonc", import.meta.url), "utf8"));
  assert.equal(config.vars.PRIVATE_PORTFOLIO_READER_ENABLED, "false");
  assert.equal(config.vars.PRIVATE_PORTFOLIO_READER_SERVICE_KEY, undefined);
  assert.deepEqual(config.services.find((s) => s.binding === "PINO_PRIVATE_PORTFOLIO_CORE"), {
    binding: "PINO_PRIVATE_PORTFOLIO_CORE", service: "pino-core-staging", entrypoint: "PrivatePortfolioReaderControlPlane",
  });
});

test("House Pinoria staging RPC validates session, route and projection before exposing media", async () => {
  const x = fixture(), cookie = await cookieFor(x);
  const base = "/api/piner/house/pinoria/" + ID;
  const request = (tail = "", headers = {}) => new Request(ORIGIN + base + tail, {
    headers: { cookie, "sec-fetch-site": "same-origin", "cf-connecting-ip": "203.0.113.9",
      authorization: "Bearer browser-override", ...headers },
  });
  const call = r => handlePinerHousePinoria(r, x.env, { now: () => NOW });
  assert.equal((await call(request())).status, 503);
  x.env.PINER_HOUSE_PINORIA_READ_ENABLED = "true";
  x.env.PINER_MEMBER_DESTINATIONS_REVIEW_ENABLED = "true";
  let avatar = null;
  const houseReviewer = JSON.stringify([{ parentUserId: ID, programs: ["house"] }]);
  x.env.PINER_MEMBER_DESTINATIONS_REVIEW_ALLOWLIST = JSON.stringify([{ parentUserId: ID, programs: ["mytime"] }]);
  x.env.PINO_AFTERSCHOOL_CORE = { async executePrivate(r, cap) {
    x.calls.push({ r, cap });
    const path = new URL(r.url).pathname;
    if (path === "/private/afterschool/session") return Response.json({ data: {
      principalType: "PARENT_USER", parent: { id: ID },
      session: { id: ATT, issuedAt: INSTANT, expiresAt: new Date(NOW + 86400000).toISOString() },
    } });
    if (path.includes("/item/")) return new Response("png", { headers: { "content-type": "image/png", "set-cookie": "private" } });
    if (path.includes("/scene/")) return new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } });
    return Response.json({ data: { avatar, wardrobe: [{ id: POST, displayName: "Hat", slot: "HEADWEAR", objectKey: "private" }] } });
  } };
  assert.equal((await call(request("", { cookie: "" }))).status, 401);
  assert.equal((await call(request("", { "sec-fetch-site": "cross-site" }))).status, 403);
  assert.equal((await call(request("?program=MYTIME"))).status, 404);
  assert.equal((await call(request("/item/not-an-id"))).status, 404);
  assert.equal(x.calls.length, 0);
  assert.equal((await call(request())).status, 403);
  assert.equal((await call(request("/item/" + POST))).status, 403);
  assert.deepEqual(x.calls.map(({ r }) => new URL(r.url).pathname), ["/private/afterschool/session", "/private/afterschool/session"]);
  x.calls.length = 0;
  x.env.PINER_MEMBER_DESTINATIONS_REVIEW_ALLOWLIST = houseReviewer;
  const result = await call(request());
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { data: { avatar: null, wardrobe: [{ id: POST, displayName: "Hat", slot: "HEADWEAR" }] } });
  assert.equal(x.calls[0].r.headers.get("authorization"), "Bearer " + TOKEN);
  assert.equal(x.calls[0].r.headers.get("cookie"), null);
  assert.equal(x.calls[0].cap, PIN_CAP);
  assert.equal(new URL(x.calls[1].r.url).pathname, "/private/afterschool/pinoria/" + ID);
  const layer = { itemId: POST, slot: "HEADWEAR", positionX: 0.12, positionY: 0.24, scale: 1.25, rotationDegrees: null };
  avatar = { displayName: "House", scenes: [], characterMode: "LOADOUT", characterLayers: [{ ...layer, assetKey: "private" }] };
  const withAvatar = await call(request());
  assert.equal(withAvatar.status, 200);
  assert.deepEqual((await withAvatar.json()).data.avatar.characterLayers, [layer]);
  avatar.characterLayers = [{ ...layer, itemId: ATT }];
  assert.equal((await call(request())).status, 503);
  avatar.characterLayers = [layer, layer];
  assert.equal((await call(request())).status, 503);
  const png = await call(request("/item/" + POST));
  assert.equal(png.status, 200);
  assert.equal(png.headers.get("cache-control"), "no-store");
  assert.equal(png.headers.get("set-cookie"), null);
  assert.equal(await png.text(), "png");
  assert.equal((await call(request("/scene/" + ATT))).status, 503);
});
