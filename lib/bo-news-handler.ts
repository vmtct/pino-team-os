import {
  callBoAccessCoreWithCredential,
  type BoAccessCoreBinding,
  type BoAccessRequest,
} from "./bo-core";
import { teamCredential, TeamAuthError, type TeamAccessEnv } from "./team-auth";

export interface BoNewsEnv extends TeamAccessEnv {
  PINO_BO_CORE: BoAccessCoreBinding;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
};
const invalid = (status = 400, code = "INVALID_BO_NEWS_REQUEST") =>
  Response.json({ error: { code } }, { status, headers });

/**
 * PAP-3165: Thin authenticated proxy for BO 'Bản tin' (News) <-> Pi3 POM.
 * Forwards to pino-core dispatchBoNews:
 *   GET  /api/bo/news
 *   PUT  /api/bo/news
 *   GET  /api/bo/news/:id
 *   POST /api/bo/news/:id/blocks/:blockId/responses
 */
export async function handleBoNews(
  request: Request,
  env: BoNewsEnv,
  parts: string[],
  keyResolver?: Parameters<typeof teamCredential>[3]
): Promise<Response> {
  const method = request.method.toUpperCase();
  const isList = parts.length === 0 && method === "GET";
  const isUpsert = parts.length === 0 && method === "PUT";
  const isDetail = parts.length === 1 && uuid.test(parts[0] ?? "") && method === "GET";
  const isRespond =
    parts.length === 4 &&
    uuid.test(parts[0] ?? "") &&
    parts[1] === "blocks" &&
    Boolean(parts[2]) &&
    parts[3] === "responses" &&
    method === "POST";

  if (!isList && !isUpsert && !isDetail && !isRespond) {
    return invalid(404, "BO_NEWS_ROUTE_NOT_FOUND");
  }

  const query = new URL(request.url).searchParams;
  let resourceCenterId: string | undefined;
  let body: Record<string, unknown> | undefined;

  if (isList) {
    const allowed = ["centerId", "from", "to", "priority", "limit"];
    for (const k of query.keys()) {
      if (!allowed.includes(k) || query.getAll(k).length !== 1) return invalid();
    }
    const c = query.get("centerId");
    if (c) {
      if (!uuid.test(c)) return invalid();
      resourceCenterId = c;
    }
  } else if (isUpsert || isRespond) {
    const raw = await request.text();
    if (raw.length > 131072) return invalid(413, "BO_NEWS_PAYLOAD_TOO_LARGE");
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return invalid();
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return invalid();
    body = parsed as Record<string, unknown>;
    if (isUpsert && typeof body.centerId === "string" && uuid.test(body.centerId)) {
      resourceCenterId = body.centerId;
    }
  }

  const suffix = isList && query.size ? `?${query.toString()}` : "";
  const outbound: BoAccessRequest = {
    method,
    path: ["news", ...parts].join("/") + suffix,
    ...(resourceCenterId ? { resource: { centerId: resourceCenterId } } : {}),
    ...(body ? { body } : {}),
  };

  try {
    const credential = await teamCredential(request, env, "BO", keyResolver);
    const result = await callBoAccessCoreWithCredential(env.PINO_BO_CORE, outbound, credential);
    return Response.json(result.body, {
      status: result.status,
      headers: { ...headers, "x-request-id": result.requestId },
    });
  } catch (error) {
    if (error instanceof TeamAuthError) return invalid(error.status, "BO_NEWS_AUTH_REQUIRED");
    return Response.json({ error: { code: "BO_NEWS_UNAVAILABLE" } }, { status: 503, headers });
  }
}
