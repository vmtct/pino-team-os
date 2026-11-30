// PAP-2459: House-only read proxy. Identity and Core retain member authorization.
import {portfolioId} from "./private-portfolio-gateway.mjs";

const ORIGIN = "https://app.staging.pinohouse.art";
const PREFIX = "/api/piner/house/pinoria";
const headers = { "Cache-Control": "no-store, no-transform", Vary: "Cookie",
  "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow, noarchive" };
const empty = (status, extra = {}) => new Response(null, { status, headers: { ...headers, ...extra } });

export function isHousePinoriaPrefix(path) {
  if (path.toLowerCase().startsWith(PREFIX)) return true;
  try { return decodeURIComponent(path).toLowerCase().startsWith(PREFIX); } catch { return false; }
}

function unavailable(stage, upstreamStatus) {
  console.warn("house-pinoria-shell-unavailable", stage, upstreamStatus ?? null);
  return empty(503);
}

export async function handleHousePinoria(request, env) {
  const url = new URL(request.url);
  const match = /^\/api\/piner\/house\/pinoria\/([^/]+)(?:\/(scene|item)\/([^/]+))?$/.exec(url.pathname);
  if (env?.APP_ENV !== "staging" || env?.PINER_HOUSE_PINORIA_READ_ENABLED !== "true"
    || url.origin !== ORIGIN || url.username || url.password
    || (request.headers.has("host") && request.headers.get("host") !== url.host)
    || !match || !portfolioId(match[1]) || (match[3] !== undefined && !portfolioId(match[3]))
    || url.search || url.hash || url.href.endsWith("?")) return empty(404);
  if (request.method !== "GET") return empty(405, { Allow: "GET" });
  if (request.headers.get("sec-fetch-site") !== "same-origin") return empty(403);
  const service = env.PINER_HOUSE_PINORIA_IDENTITY;
  if (typeof service?.fetch !== "function") return unavailable("binding");
  let stage = "request-construction";
  try {
    const inputHeaders = new Headers();
    for (const key of ["cookie", "sec-fetch-site", "cf-connecting-ip"]) {
      const value = request.headers.get(key);
      if (value !== null) inputHeaders.set(key, value);
    }
    const input = new Request(url.href, { method: "GET", headers: inputHeaders, redirect: "manual" });
    stage = "identity-call";
    const result = await service.fetch(input);
    stage = "identity-response";
    if (result.status !== 200) {
      await result.body?.cancel();
      return [401, 403, 404, 409, 429].includes(result.status)
        ? empty(result.status) : unavailable("upstream-status", result.status);
    }
    const mime = result.headers.get("content-type");
    const accepted = match[2] === "scene" ? mime === "image/png" : match[2] === "item"
      ? ["image/png", "image/webp"].includes(mime) : /^application\/json(?:;\s*charset=utf-8)?$/i.test(mime ?? "");
    if (!accepted || !result.body) {
      await result.body?.cancel();
      return unavailable("response-validation");
    }
    return new Response(result.body, { headers: { ...headers, "Content-Type": mime } });
  } catch (cause) {
    const kind = cause instanceof TypeError ? "type-error" : cause instanceof Error ? "error" : "unknown";
    console.warn("house-pinoria-shell-exception", stage, kind);
    return unavailable(stage);
  }
}
