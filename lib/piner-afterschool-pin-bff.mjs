import { decidePinerSyntheticReviewer } from "./m1-preview/piner-review-proof.server.ts";
import { projectPinerOwnProfile } from "./piner-own-profile-projection.mjs";
// PAP-1887 — Afterschool Secure PIN Session (Epic PAP-1832 PNR-IDENTITY).
// Staging-only adapter. NEVER register this with public routing until all
// Worker secret, service-binding, Durable Object and live Guardian/Center gates.
const COOKIE = "__Host-PINO_AFTERSCHOOL";
const NO_STORE = { "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" };
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
const AUTH_ROUTES = Object.freeze({
  "/api/piner/afterschool/pin/login": ["POST", "/private/afterschool/pin/login", "login"],
  "/api/piner/afterschool/pin/change": ["POST", "/private/afterschool/pin/change", "change"],
  "/api/piner/afterschool/session": ["GET", "/private/afterschool/session", "session"],
  "/api/piner/afterschool/students": ["GET", "/private/afterschool/students", "students"],
  "/api/piner/afterschool/own-profile": ["GET", "/private/afterschool/own-profile", "own-profile"],
  "/api/piner/afterschool/logout": ["POST", "/private/afterschool/session/logout", "logout"],
});
function json(status, data, cookie) {
  const headers = new Headers({ ...NO_STORE, "content-type": "application/json; charset=utf-8" });
  if (cookie) headers.set("set-cookie", cookie);
  return new Response(JSON.stringify(data), { status, headers });
}
function error(status, code) {
  return json(status, { error: { code } });
}
function b64(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
function unb64(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("seal format");
  const padded = value.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}
function keyBytes(env) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(env.PINER_AFTERSCHOOL_SESSION_SEAL_KEY ?? "")) throw new Error("session key");
  const bytes = unb64(env.PINER_AFTERSCHOOL_SESSION_SEAL_KEY);
  if (bytes.length !== 32) throw new Error("session key length");
  return bytes;
}
async function aesKey(env) {
  return crypto.subtle.importKey("raw", keyBytes(env), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
async function seal(env, payload) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt({
    name: "AES-GCM", iv, additionalData: new TextEncoder().encode("PAP-1887:AFTERSCHOOL:v1"),
  }, await aesKey(env), bytes);
  return b64(iv) + "." + b64(new Uint8Array(encrypted));
}
async function unseal(env, value) {
  const parts = value?.split(".");
  if (parts?.length !== 2) throw new Error("cookie shape");
  const iv = unb64(parts[0]), data = unb64(parts[1]);
  if (iv.length !== 12 || data.length > 4096) throw new Error("cookie length");
  const decrypted = await crypto.subtle.decrypt({
    name: "AES-GCM", iv, additionalData: new TextEncoder().encode("PAP-1887:AFTERSCHOOL:v1"),
  }, await aesKey(env), data);
  const result = JSON.parse(new TextDecoder().decode(decrypted));
  if (!result || !/^[A-Za-z0-9_-]{43}$/.test(result.token)
    || !/^[A-Za-z0-9_-]{22}$/.test(result.csrf)
    || !["PIN_CHANGE_REQUIRED", "AUTHENTICATED"].includes(result.authState)
    || !Number.isFinite(Date.parse(result.expiresAt))) throw new Error("cookie payload");
  return result;
}
function sessionCookie(value, seconds) {
  return COOKIE + "=" + value + "; Path=/; Max-Age=" + seconds
    + "; Secure; HttpOnly; SameSite=Strict";
}
function clientCookie(request) {
  const cookies = request.headers.get("cookie") ?? "";
  const match = cookies.split(";").map((v) => v.trim()).find((v) => v.startsWith(COOKIE + "="));
  return match?.slice(COOKIE.length + 1) ?? "";
}
function safeOrigin(request) {
  const expected = new URL(request.url);
  return expected.protocol === "https:"
    && request.headers.get("origin") === expected.origin
    && !["cross-site", "none"].includes(request.headers.get("sec-fetch-site"));
}
function rateNamespace(env) {
  const ns = env.PINER_AFTERSCHOOL_RATE_GUARD;
  return ns && typeof ns.idFromName === "function" && typeof ns.get === "function" ? ns : null;
}
async function rateCheck(env, request, action) {
  // Never implement a local-process-memory rate counter for distributed Workers.
  const namespace = rateNamespace(env);
  if (!namespace) return 503;
  const ip = request.headers.get("cf-connecting-ip") ?? "";
  if (!/^[0-9a-fA-F:.]{3,45}$/.test(ip)) return 503;
  try {
    const stub = namespace.get(namespace.idFromName("pap1887-v1:" + action + ":" + ip));
    const response = await stub.fetch(new Request("https://rate-guard.invalid/check", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    }));
    return response.status === 429 ? 429 : response.status === 200 ? 200 : 503;
  } catch {
    return 503;
  }
}
async function inputJson(request, allowed) {
  const raw = await request.text();
  if (raw.length > 1024) throw new Error("oversize");
  const body = JSON.parse(raw);
  if (!body || typeof body !== "object" || Array.isArray(body)
    || Object.keys(body).some((k) => !allowed.includes(k))) throw new Error("body fields");
  return body;
}
function csrfAllowed(request, session) {
  const supplied = request.headers.get("x-pino-csrf") ?? "";
  return supplied.length === 22 && supplied === session.csrf;
}
async function coreCall(env, request, target, body, bearer) {
  const core = env.PINO_AFTERSCHOOL_CORE;
  const capability = env.AFTERSCHOOL_PIN_BFF_SERVICE_KEY;
  const headers = { ...(body ? { "content-type": "application/json" } : {}),
    ...(bearer ? { authorization: "Bearer " + bearer } : {}) };
  // PAP-2188: Core requires replay evidence for revocation. The key is
  // server-owned, stable for this session, and never the raw bearer.
  if (target === "/private/afterschool/session/logout" && bearer) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("piner-afterschool-logout:v1:" + bearer));
    headers["idempotency-key"] = "piner-logout-v1-" + b64(new Uint8Array(digest));
  }
  return core.executePrivate(new Request(new URL(target, request.url), {
    method: body || target.includes("logout") ? "POST" : "GET",
    headers, ...(body ? { body: JSON.stringify(body) } : {}),
  }), capability);
}
async function extractSessionResult(response, now, restrictedAllowed) {
  if (response.status !== 200) return null;
  const result = (await response.json())?.data;
  if (!result || !/^[A-Za-z0-9_-]{43}$/.test(result.token ?? "")
    || !["PIN_CHANGE_REQUIRED", "AUTHENTICATED"].includes(result.authState)
    || (!restrictedAllowed && result.authState !== "AUTHENTICATED")) return null;
  const expires = Date.parse(result.expiresAt);
  if (!Number.isFinite(expires) || expires <= now
    || expires > now + (result.authState === "PIN_CHANGE_REQUIRED" ? 15 * 60 * 1000 : THIRTY_DAYS)) return null;
  return { authState: result.authState, token: result.token, expiresAt: result.expiresAt };
}
function readDisplayIdentity(value) {
  if (typeof value?.id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value.id)
    || typeof value.displayName !== "string" || !value.displayName.trim()) {
    throw new Error("Invalid member identity");
  }
  return { id: value.id, displayName: value.displayName };
}
function publicResult(session) {
  return { data: { authState: session.authState, expiresAt: session.expiresAt, csrfToken: session.csrf } };
}
/**
 * Server-side BFF boundary only. Caller MUST separately wire named Core
 * service binding, actual rate-guard Durable Object, safe Origin routing, and
 * registered auth/Center consumers before enabling this handler on Staging.
 * Never expose raw Core bearer to browser JavaScript.
 */
export async function handlePinerAfterschoolPinAuth(request, env, { now = () => Date.now() } = {}) {
  const url = new URL(request.url);
  const route = AUTH_ROUTES[url.pathname];
  if (!route || url.search || request.method !== route[0]) return error(404, "NOT_FOUND");
  const ownProfile = route[2] === "own-profile";
  if (ownProfile && (env?.PINER_OWN_PROFILE_READ_ENABLED !== "true" || url.href.endsWith("?"))) return error(404, "NOT_FOUND");
  if (ownProfile && (url.protocol !== "https:" || ["cross-site", "same-site"].includes(request.headers.get("sec-fetch-site"))
    || (request.headers.has("origin") && request.headers.get("origin") !== url.origin))) return error(403, "ORIGIN_DENIED");
  const core = env?.PINO_AFTERSCHOOL_CORE;
  if (env?.APP_ENV !== "staging" || env?.PINER_AFTERSCHOOL_PIN_BFF_ENABLED !== "true"
    || !core || typeof core.executePrivate !== "function"
    || typeof env.AFTERSCHOOL_PIN_BFF_SERVICE_KEY !== "string"
    || env.AFTERSCHOOL_PIN_BFF_SERVICE_KEY.length < 32 || !rateNamespace(env)) {
    return error(503, "AUTH_UNAVAILABLE");
  }
  try {
    keyBytes(env);
    if (request.method === "POST" && !safeOrigin(request)) return error(403, "ORIGIN_DENIED");
    const action = route[2];
    const rateStatus = await rateCheck(env, request, action === "students" || ownProfile ? "session" : action);
    if (rateStatus !== 200) return error(rateStatus, rateStatus === 429 ? "RATE_LIMITED" : "AUTH_UNAVAILABLE");
    if (action === "login") {
      let input;
      try { input = await inputJson(request, ["phone", "pin"]); } catch { return error(400, "INVALID_CREDENTIALS"); }
      if (!/^0[35789]\d{8}$/.test(input.phone ?? "") || !/^\d{6}$/.test(input.pin ?? "")) {
        return error(400, "INVALID_CREDENTIALS");
      }
      const reply = await coreCall(env, request, route[1], {
        identifierType: "PHONE", identifierValue: input.phone, pin: input.pin,
      });
      if (reply.status !== 200) return error([401, 403, 404, 423, 429].includes(reply.status) ? reply.status : 503, "LOGIN_DENIED");
      const result = await extractSessionResult(reply, now(), true);
      if (!result) return error(503, "AUTH_UNAVAILABLE");
      const csrf = b64(crypto.getRandomValues(new Uint8Array(16)));
      const value = await seal(env, { ...result, csrf });
      const seconds = Math.min(Math.floor((Date.parse(result.expiresAt) - now()) / 1000), 30 * 86400);
      return json(200, publicResult({ ...result, csrf }), sessionCookie(value, Math.max(1, seconds)));
    }
    let session;
    try { session = await unseal(env, clientCookie(request)); } catch { return error(401, "SESSION_REQUIRED"); }
    if (Date.parse(session.expiresAt) <= now()) return error(401, "SESSION_EXPIRED");
    if (action === "change" || action === "logout") {
      if (!csrfAllowed(request, session)) return error(403, "CSRF_DENIED");
    }
    if (action === "change") {
      if (session.authState !== "PIN_CHANGE_REQUIRED") return error(403, "CHANGE_NOT_REQUIRED");
      let input;
      try { input = await inputJson(request, ["newPin"]); } catch { return error(400, "INVALID_PIN"); }
      if (!/^\d{6}$/.test(input.newPin ?? "")) return error(400, "INVALID_PIN");
      const reply = await coreCall(env, request, route[1], { newPin: input.newPin }, session.token);
      if (reply.status !== 200) return error([401, 403, 404, 409, 423, 429].includes(reply.status) ? reply.status : 503, "CHANGE_DENIED");
      const result = await extractSessionResult(reply, now(), false);
      if (!result) return error(503, "AUTH_UNAVAILABLE");
      const csrf = b64(crypto.getRandomValues(new Uint8Array(16)));
      const value = await seal(env, { ...result, csrf });
      const seconds = Math.min(Math.floor((Date.parse(result.expiresAt) - now()) / 1000), 30 * 86400);
      return json(200, publicResult({ ...result, csrf }), sessionCookie(value, Math.max(1, seconds)));
    }
    if (ownProfile) {
      if (session.authState !== "AUTHENTICATED") return error(409, "PIN_CHANGE_REQUIRED");
      const reply = await coreCall(env, request, route[1], null, session.token);
      if (reply.status !== 200) return error([401, 403, 404, 429].includes(reply.status) ? reply.status : 503, "PROFILE_READ_DENIED");
      const profile = projectPinerOwnProfile(await reply.json());
      if (profile === null || Date.parse(session.expiresAt) <= now()) return error(503, "AUTH_UNAVAILABLE");
      return json(200, { data: profile });
    }
    if (action === "students") {
      if (["cross-site", "same-site"].includes(request.headers.get("sec-fetch-site"))) {
        return error(403, "ORIGIN_DENIED");
      }
      if (session.authState !== "AUTHENTICATED") return error(409, "PIN_CHANGE_REQUIRED");
      const reply = await coreCall(env, request, route[1], null, session.token);
      if (reply.status !== 200) {
        return error([401, 403].includes(reply.status) ? reply.status : 503, "MEMBER_READ_DENIED");
      }
      const { data } = await reply.json();
      if (!Array.isArray(data)) return error(503, "AUTH_UNAVAILABLE");
      return json(200, { data: data.map((student) => ({
        ...readDisplayIdentity(student),
        centers: student.centers.map(readDisplayIdentity),
      })) });
    }
    if (action === "session") {
      if (session.authState !== "AUTHENTICATED") return error(409, "PIN_CHANGE_REQUIRED");
      const reply = await coreCall(env, request, route[1], null, session.token);
      if (reply.status !== 200) return error(reply.status === 401 ? 401 : 503, "SESSION_DENIED");
      // Deliberately NEVER forward parent, student, authorization token or PII.
      return json(200, { data: { authenticated: true, expiresAt: session.expiresAt, csrfToken: session.csrf } });
    }
    const reply = await coreCall(env, request, route[1], null, session.token);
    if (![200, 204].includes(reply.status)) return error(reply.status === 401 ? 401 : 503, "LOGOUT_DENIED");
    const headers = new Headers(NO_STORE);
    headers.set("set-cookie", sessionCookie("", 0));
    return new Response(null, { status: 204, headers });
  } catch {
    // Never echo Worker/Core errors, rate details, bearer or PIN.
    return error(503, "AUTH_UNAVAILABLE");
  }
}
/** PAP-2342 — called solely through the named private staging service entrypoint.
 * Returns a synthetic review decision, never principal/session data.
 * Reuse the existing sealed-session and Core validation boundary; no HTTP route.
 */
const feedReviewPrograms = new Map([
  ["/piner/house", "house"], ["/piner/house/grid", "house"],
  ["/piner/mytime", "mytime"], ["/piner/mytime/grid", "mytime"],
]);
const memberDestinationsReviewPrograms = new Map([...feedReviewPrograms,
  ["/piner/house/reels", "house"], ["/piner/house/community", "house"],
  ["/piner/mytime/reels", "mytime"], ["/piner/mytime/community", "mytime"],
]);

export function verifyPinerSyntheticReview(request, env, options) {
  return verifySyntheticReviewer(request, env, feedReviewPrograms,
    env?.PINER_SYNTHETIC_REVIEW_ENABLED, env?.PINER_SYNTHETIC_REVIEW_ALLOWLIST, options);
}

// PAP-2457: isolated scope and opt-in for synthetic member destinations review.
export function verifyPinerMemberDestinationsReview(request, env, options) {
  return verifySyntheticReviewer(request, env, memberDestinationsReviewPrograms,
    env?.PINER_MEMBER_DESTINATIONS_REVIEW_ENABLED, env?.PINER_MEMBER_DESTINATIONS_REVIEW_ALLOWLIST, options);
}

async function verifySyntheticReviewer(request, env, programs, enabled, reviewerAllowlist, { now = () => Date.now() } = {}) {
  const deny = { allowed: false };
  try {
    const url = new URL(request.url);
    const program = programs.get(url.pathname);
    if (env?.APP_ENV !== "staging" || enabled !== "true"
      || env?.PINER_AFTERSCHOOL_PIN_BFF_ENABLED !== "true"
      || typeof env?.PINO_AFTERSCHOOL_CORE?.executePrivate !== "function"
      || typeof env?.AFTERSCHOOL_PIN_BFF_SERVICE_KEY !== "string"
      || env.AFTERSCHOOL_PIN_BFF_SERVICE_KEY.length < 32 || !rateNamespace(env)
      || url.origin !== "https://app.staging.pinohouse.art" || url.username || url.password
      || !program || !["GET", "HEAD"].includes(request.method)
      || ["cross-site", "same-site"].includes(request.headers.get("sec-fetch-site"))) return deny;
    const at = now();
    const session = await unseal(env, clientCookie(request));
    if (session.authState !== "AUTHENTICATED" || Date.parse(session.expiresAt) <= at) return deny;
    if (await rateCheck(env, request, "session") !== 200) return deny;
    const reply = await coreCall(env, request, "/private/afterschool/session", null, session.token);
    if (reply.status !== 200) return deny;
    const privateSessionReply = await reply.json();
    if (Date.parse(privateSessionReply?.data?.session?.expiresAt ?? "") !== Date.parse(session.expiresAt)) return deny;
    return decidePinerSyntheticReviewer({ environment: env.APP_ENV, enabled, reviewerAllowlist, program, privateSessionReply, now: at });
  } catch {
    return deny;
  }
}

// PAP-2432 / Epic PAP-1746 PNR-APP-HUB. Server-only reader boundary.
const PORTFOLIO_ORIGIN = "https://app.staging.pinohouse.art";
// Match Core platform/ids/canonical-id.ts, including v7 and RFC variant.
const portfolioId = (v) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const portfolioVersion = (v) => Number.isSafeInteger(v) && v >= 2;
const portfolioInstant = (v) => typeof v === "string" && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const portfolioInteger = (v) => typeof v === "string" && /^[1-9][0-9]*$/.test(v) && Number.isSafeInteger(Number(v)) ? Number(v) : NaN;

function portfolioRoute(url) {
  const prefix = "/api/piner/portfolio/";
  if (!url.pathname.startsWith(prefix) || url.hash || url.pathname.includes("%")) return null;
  let kind = url.pathname.slice(prefix.length), q = url.searchParams;
  if (kind === "subjects") return url.search || url.href.endsWith("?") ? null : { kind, query: "" };
  if (kind.startsWith("media/")) {
    if (url.search || url.href.endsWith("?")) return null;
    const parts = kind.split("/");
    const program = parts[1];
    if (!(program === "AFTERSCHOOL" && parts.length === 6) && !(program === "MYTIME" && parts.length === 5)) return null;
    const [postId, editorialVersion, attachmentId] = parts.slice(-3);
    if (!portfolioId(postId) || !portfolioId(attachmentId) || !portfolioVersion(portfolioInteger(editorialVersion))) return null;
    q = new URLSearchParams({ program });
    if (program === "AFTERSCHOOL") {
      if (!portfolioId(parts[2])) return null;
      q.set("studentId", parts[2]);
    }
    q.set("postId", postId); q.set("attachmentId", attachmentId); q.set("editorialVersion", editorialVersion);
    return { kind: "media", query: "?" + q };
  }
  if (!["list", "detail"].includes(kind)) return null;
  const program = q.get("program");
  if (!["AFTERSCHOOL", "MYTIME"].includes(program)) return null;
  const expected = ["program", ...(program === "AFTERSCHOOL" ? ["studentId"] : [])];
  if (program === "AFTERSCHOOL" && !portfolioId(q.get("studentId"))) return null;
  if (kind === "detail") {
    expected.push("postId");
    if (!portfolioId(q.get("postId"))) return null;
  } else {
    expected.push("limit");
    const limit = portfolioInteger(q.get("limit"));
    if (!(limit >= 1 && limit <= 10)) return null;
    const cursor = ["cursorPostId", "cursorOccurredAt", "cursorEditorialVersion"];
    if (cursor.some((k) => q.has(k))) {
      expected.push(...cursor);
      if (!portfolioId(q.get("cursorPostId")) || !portfolioInstant(q.get("cursorOccurredAt"))
        || !portfolioVersion(portfolioInteger(q.get("cursorEditorialVersion")))) return null;
    }
  }
  if ([...q.keys()].length !== expected.length || expected.some((k) => q.getAll(k).length !== 1)) return null;
  return { kind, query: "?" + q };
}
function portfolioPost(value) {
  if (!value || !portfolioId(value.postId) || !portfolioVersion(value.editorialVersion)
    || typeof value.caption !== "string" || !value.caption.trim() || value.caption.length > 2000
    || !portfolioInstant(value.occurredAt) || !Array.isArray(value.media) || value.media.length < 1 || value.media.length > 5) throw new Error("post DTO");
  const seen = new Set();
  const media = value.media.map((m, i) => {
    if (!portfolioId(m?.attachmentId) || m.position !== i + 1 || seen.has(m.attachmentId)) throw new Error("media DTO");
    seen.add(m.attachmentId);
    return { attachmentId: m.attachmentId, position: m.position };
  });
  return { postId: value.postId, editorialVersion: value.editorialVersion, caption: value.caption, occurredAt: value.occurredAt, media };
}
function portfolioData(kind, data) {
  if (kind === "subjects") {
    if (!Array.isArray(data) || data.some((s) => !portfolioId(s?.id))) throw new Error("subjects DTO");
    return data.map(readDisplayIdentity);
  }
  if (kind === "detail") return portfolioPost(data);
  if (!Array.isArray(data?.items) || data.items.length > 10) throw new Error("list DTO");
  let nextCursor = null;
  if (data.nextCursor !== null) {
    const c = data.nextCursor;
    if (!portfolioId(c?.postId) || !portfolioInstant(c.occurredAt) || !portfolioVersion(c.editorialVersion)) throw new Error("cursor DTO");
    nextCursor = { postId: c.postId, occurredAt: c.occurredAt, editorialVersion: c.editorialVersion };
  }
  return { items: data.items.map(portfolioPost), nextCursor };
}
export async function handlePinerPrivatePortfolio(request, env, { now = () => Date.now() } = {}) {
  try {
    const url = new URL(request.url);
    if (request.method !== "GET") return error(405, "METHOD_NOT_ALLOWED");
    // Check literal authority as well as parsed origin: no userinfo/port aliases.
    if (!request.url.startsWith(PORTFOLIO_ORIGIN + "/") || url.origin !== PORTFOLIO_ORIGIN
      || url.username || url.password || url.port
      || (request.headers.has("host") && request.headers.get("host") !== "app.staging.pinohouse.art")
      || (request.headers.has("origin") && request.headers.get("origin") !== PORTFOLIO_ORIGIN)) return error(403, "ORIGIN_DENIED");
    // Reject normalization aliases still visible at the service boundary.
    if (request.url !== url.href) return error(400, "INVALID_PORTFOLIO_REQUEST");
    const route = portfolioRoute(url);
    if (!route) return error(400, "INVALID_PORTFOLIO_REQUEST");
    // Preserve original browser metadata; GETs need not carry Origin.
    // Only subjects supports SSR discovery from a direct/bookmark navigation.
    const directSubjects = route.kind === "subjects"
      && request.headers.get("sec-fetch-site") === "none"
      && request.headers.get("sec-fetch-mode") === "navigate"
      && request.headers.get("sec-fetch-dest") === "document";
    if (request.headers.get("sec-fetch-site") !== "same-origin" && !directSubjects) return error(403, "ORIGIN_DENIED");
    const core = env?.PINO_PRIVATE_PORTFOLIO_CORE;
    const capability = env?.PRIVATE_PORTFOLIO_READER_SERVICE_KEY;
    if (env?.APP_ENV !== "staging" || env?.PRIVATE_PORTFOLIO_READER_ENABLED !== "true"
      || typeof core?.execute !== "function" || typeof capability !== "string"
      || capability.length < 32 || capability.length > 256 || !/^[\x21-\x7e]+$/.test(capability)
      || capability === env.AFTERSCHOOL_PIN_BFF_SERVICE_KEY
      || !rateNamespace(env)) return error(503, "PORTFOLIO_UNAVAILABLE");
    keyBytes(env);
    const at = now();
    if (!Number.isFinite(at)) return error(503, "PORTFOLIO_UNAVAILABLE");
    let session;
    try { session = await unseal(env, clientCookie(request)); } catch { return error(401, "SESSION_REQUIRED"); }
    const expires = Date.parse(session.expiresAt);
    if (expires <= at) return error(401, "SESSION_EXPIRED");
    if (session.authState !== "AUTHENTICATED") return error(409, "PIN_CHANGE_REQUIRED");
    if (expires > at + THIRTY_DAYS) return error(401, "SESSION_REQUIRED");
    // Trusted shell must preserve platform cf-connecting-ip, never accept a browser override.
    // Reuse the real distributed 180/15m session action, not a new limiter action.
    const rateStatus = await rateCheck(env, request, "session");
    if (rateStatus !== 200) return error(rateStatus, rateStatus === 429 ? "RATE_LIMITED" : "PORTFOLIO_UNAVAILABLE");
    const reply = await core.execute(new Request(PORTFOLIO_ORIGIN + "/private/afterschool/portfolio/" + route.kind + route.query, {
      method: "GET", headers: { authorization: "Bearer " + session.token },
    }), capability);
    if (reply.status !== 200) return error([400, 401, 403, 404, 409, 429].includes(reply.status) ? reply.status : 503, "PORTFOLIO_READ_DENIED");
    if (route.kind === "media") {
      const mime = reply.headers.get("content-type");
      // Match Core's verified image MIME policy; SVG and arbitrary upstream headers are forbidden.
      if (!["image/png", "image/jpeg", "image/webp"].includes(mime)) return error(503, "PORTFOLIO_UNAVAILABLE");
      return new Response(reply.body, { headers: { ...NO_STORE, "content-type": mime } });
    }
    if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(reply.headers.get("content-type") ?? "")) return error(503, "PORTFOLIO_UNAVAILABLE");
    const data = portfolioData(route.kind, (await reply.json())?.data);
    const serialized = JSON.stringify(data);
    if ([session.token, capability, clientCookie(request)].some((secret) => serialized.includes(secret))) return error(503, "PORTFOLIO_UNAVAILABLE");
    return json(200, { data });
  } catch {
    return error(503, "PORTFOLIO_UNAVAILABLE");
  }
}

// PAP-2459: named Shell-to-Identity binding for House metadata and images.
export async function handlePinerHousePinoria(request, env, { now = () => Date.now() } = {}) {
  let stage = "request";
  const unavailable = (code = "PINORIA_UNAVAILABLE") => {
    console.warn("house-pinoria-unavailable", stage);
    return error(503, code);
  };
  try {
    const url = new URL(request.url);
    const match = /^\/api\/piner\/house\/pinoria\/([^/]+)(?:\/(scene|item)\/([^/]+))?$/.exec(url.pathname);
    if (url.origin !== PORTFOLIO_ORIGIN || url.username || url.password || !match || !portfolioId(match[1])
      || (match[3] !== undefined && !portfolioId(match[3])) || url.search || url.hash || url.href.endsWith("?"))
      return error(404, "NOT_FOUND");
    if (request.method !== "GET") return error(405, "METHOD_NOT_ALLOWED");
    if (request.headers.get("sec-fetch-site") !== "same-origin") return error(403, "ORIGIN_DENIED");
    stage = "configuration";
    if (env?.APP_ENV !== "staging" || env?.PINER_HOUSE_PINORIA_READ_ENABLED !== "true"
      || env?.PINER_AFTERSCHOOL_PIN_BFF_ENABLED !== "true"
      || typeof env?.PINO_AFTERSCHOOL_CORE?.executePrivate !== "function"
      || typeof env?.AFTERSCHOOL_PIN_BFF_SERVICE_KEY !== "string"
      || env.AFTERSCHOOL_PIN_BFF_SERVICE_KEY.length < 32 || !rateNamespace(env)) return unavailable();
    keyBytes(env);
    const at = now();
    if (!Number.isFinite(at)) return unavailable();
    const sealed = clientCookie(request);
    let session;
    try { session = await unseal(env, sealed); } catch { return error(401, "SESSION_REQUIRED"); }
    const expiry = Date.parse(session.expiresAt);
    if (expiry <= at || expiry > at + THIRTY_DAYS) return error(401, "SESSION_REQUIRED");
    if (session.authState !== "AUTHENTICATED") return error(409, "PIN_CHANGE_REQUIRED");
    stage = "rate-guard";
    const rate = await rateCheck(env, request, "session");
    if (rate !== 200) return rate === 429 ? error(429, "RATE_LIMITED") : unavailable();
    // The QA rollout must fence the data RPC as well as the review page.
    stage = "core-session";
    const proof = await coreCall(env, request, "/private/afterschool/session", null, session.token);
    if (proof.status !== 200) return proof.status === 401 ? error(401, "PINORIA_READ_DENIED") : unavailable("PINORIA_READ_DENIED");
    const privateSessionReply = await proof.json();
    const reviewer = decidePinerSyntheticReviewer({ environment: env.APP_ENV,
      enabled: env.PINER_MEMBER_DESTINATIONS_REVIEW_ENABLED,
      reviewerAllowlist: env.PINER_MEMBER_DESTINATIONS_REVIEW_ALLOWLIST,
      program: "house", privateSessionReply, now: at });
    if (!reviewer.allowed || Date.parse(privateSessionReply?.data?.session?.expiresAt ?? "") !== expiry)
      return error(403, "PINORIA_READ_DENIED");
    const tail = match[2] ? match[1] + "/" + match[2] + "/" + match[3] : match[1];
    stage = "core-pinoria";
    const reply = await coreCall(env, request, "/private/afterschool/pinoria/" + tail, null, session.token);
    if (reply.status !== 200) return [401, 403, 404, 409, 429].includes(reply.status)
      ? error(reply.status, "PINORIA_READ_DENIED") : unavailable("PINORIA_READ_DENIED");
    stage = "response-validation";
    const mime = reply.headers.get("content-type");
    if (match[2]) {
      if (!(match[2] === "scene" ? ["image/png"] : ["image/png", "image/webp"]).includes(mime) || !reply.body) {
        await reply.body?.cancel();
        return unavailable();
      }
      return new Response(reply.body, { headers: { ...NO_STORE, "content-type": mime } });
    }
    if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(mime ?? "")) return unavailable();
    const data = (await reply.json())?.data;
    const name = value => typeof value === "string" && value.length <= 256;
    const display = value => portfolioId(value?.id) && name(value.displayName);
    if (!data || !Array.isArray(data.wardrobe) || !data.wardrobe.every(item => display(item)
      && (item.slot === null || name(item.slot))) || (data.avatar !== null && (!name(data.avatar?.displayName)
      || !Array.isArray(data.avatar.scenes) || !data.avatar.scenes.every(display)))) return unavailable();
    const layers = data.avatar?.characterLayers;
    const mode = data.avatar?.characterMode;
    if (layers !== undefined || mode !== undefined) {
      const items = new Map(data.wardrobe.map(item => [item.id, item.slot]));
      const slots = new Set(["HAIR", "FACE", "HEADWEAR", "OUTFIT", "BACK", "AURA_BACK", "AURA_GROUND", "PATH_MARK"]);
      if ((mode !== "SET" && mode !== "LOADOUT") || !Array.isArray(layers) ||
        !layers.length || layers.length > 8 || !layers.every(layer =>
        portfolioId(layer?.itemId) && slots.has(layer.slot) && items.get(layer.itemId) === layer.slot &&
        Number.isFinite(layer.positionX) && layer.positionX >= -1 && layer.positionX <= 1 && Number.isFinite(layer.positionY) && layer.positionY >= -1 && layer.positionY <= 1 &&
        Number.isFinite(layer.scale) && layer.scale > 0 && layer.scale <= 10 &&
        (layer.rotationDegrees === null || (Number.isFinite(layer.rotationDegrees) && layer.rotationDegrees >= -360 && layer.rotationDegrees <= 360))) ||
        new Set(layers.map(layer => layer.itemId)).size !== layers.length ||
        new Set(layers.map(layer => layer.slot)).size !== layers.length) return unavailable();
      if (mode === "SET" && !["HAIR", "FACE", "OUTFIT"].every(slot => layers.some(layer => layer.slot === slot))) {
        return unavailable();
      }
    }
    const projected = {
      avatar: data.avatar && { displayName: data.avatar.displayName,
        scenes: data.avatar.scenes.map(({ id, displayName }) => ({ id, displayName })),
        ...(layers?.length ? { characterMode: mode, characterLayers: layers.map(({ itemId, slot, positionX, positionY, scale, rotationDegrees }) =>
          ({ itemId, slot, positionX, positionY, scale, rotationDegrees })) } : {}) },
      wardrobe: data.wardrobe.map(({ id, displayName, slot }) => ({ id, displayName, slot })),
    };
    const serialized = JSON.stringify(projected);
    if ([sealed, session.token, env.AFTERSCHOOL_PIN_BFF_SERVICE_KEY].some(secret => serialized.includes(secret))) return unavailable();
    return json(200, { data: projected });
  } catch {
    return unavailable();
  }
}
