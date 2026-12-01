import { BO_STAGING_HOSTNAME } from "./host-boundary";
import { isStaffProfileId, staffCurrentProfileCenter } from "./staff-current-profile-path";
import { decodeStaffContactCorrectionReceipt, matchStaffContactCorrectionPath, parseStaffContactCorrection } from "./staff-current-contact-correction";
import { callBoAccessCoreWithCredential, type BoAccessCoreBinding } from "./bo-core";
import { teamCredential, TeamAuthError, type TeamAccessEnv } from "./team-auth";

export interface StaffCurrentContactEnv extends TeamAccessEnv {
  APP_ENV?: string;
  PINO_BO_CORE: BoAccessCoreBinding;
}
function json(body: unknown, status: number, requestId?: string): Response {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store", "x-content-type-options": "nosniff",
    ...(requestId ? { "x-request-id": requestId } : {}) } });
}
const fail = (status: number, code: string, requestId?: string) => json({ error: { code } }, status, requestId);

async function readJson(request: Request): Promise<unknown> {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) throw new RangeError("Invalid content type");
  const reader = request.body?.getReader();
  if (!reader) throw new RangeError("Missing body");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0, raw = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 32768) { await reader.cancel(); throw new RangeError("Body too large"); }
      raw += decoder.decode(chunk.value, { stream: true });
    }
    raw += decoder.decode();
    return JSON.parse(raw) as unknown;
  } catch { throw new RangeError("Invalid body"); }
  finally { reader.releaseLock(); }
}

/** Existing BO password authority, exact record and selected Center; no generic mutation proxy. */
export async function handleStaffCurrentContactCorrection(request: Request, env: StaffCurrentContactEnv): Promise<Response> {
  try {
    const url = new URL(request.url);
    if (env.APP_ENV !== "staging" || url.origin !== "https://" + BO_STAGING_HOSTNAME ||
        !url.pathname.startsWith("/api/bo/") || url.username || url.password || url.hash) return fail(404, "PLATFORM_NOT_FOUND");
    const path = url.pathname.slice("/api/bo/".length), staffMemberId = matchStaffContactCorrectionPath(path);
    if (!staffMemberId) return fail(404, "PLATFORM_NOT_FOUND");
    if (request.method !== "POST") return fail(405, "PLATFORM_METHOD_NOT_ALLOWED");
    if (request.headers.get("origin") !== url.origin ||
        (request.headers.has("sec-fetch-site") && request.headers.get("sec-fetch-site") !== "same-origin") ||
        request.headers.get("cookie")?.split(";").some(v => v.trim().startsWith("pino_support_session="))) return fail(403, "ACCESS_PERMISSION_DENIED");
    if (request.headers.has("idempotency-key")) return fail(400, "PLATFORM_INVALID_INPUT");
    const selectedCenterId = staffCurrentProfileCenter(url.searchParams);
    const expectedActor = request.headers.get("x-pino-expected-actor");
    if (!isStaffProfileId(expectedActor)) return fail(400, "PLATFORM_INVALID_INPUT");
    const input = parseStaffContactCorrection(await readJson(request));
    const credential = await teamCredential(request, env, "BO");
    if (credential.kind !== "password") return fail(403, "ACCESS_PERMISSION_DENIED");
    const context = await callBoAccessCoreWithCredential(env.PINO_BO_CORE, { method: "GET", path: "context" }, credential);
    if (context.status === 401 || context.status === 403) return fail(context.status, "ACCESS_PERMISSION_DENIED", context.requestId);
    if (context.status !== 200) return fail(503, "PLATFORM_UNAVAILABLE", context.requestId);
    const actor = (context.body as { data?: { userId?: unknown; surface?: unknown; entitled?: unknown } } | null)?.data;
    if (!actor || actor.userId !== expectedActor || actor.surface !== "BO" || actor.entitled !== true) return fail(403, "ACCESS_PERMISSION_DENIED", context.requestId);
    const result = await callBoAccessCoreWithCredential(env.PINO_BO_CORE, { method: "POST", path, resource: { centerId: selectedCenterId }, body: input }, credential);
    if (result.status !== 200) return fail(result.status >= 400 && result.status <= 599 ? result.status : 502, "STAFF_CONTACT_CORRECTION_FAILED", result.requestId);
    try {
      return json({ data: decodeStaffContactCorrectionReceipt((result.body as { data?: unknown } | null)?.data, staffMemberId, selectedCenterId, input) }, 200, result.requestId);
    } catch { return fail(502, "STAFF_CONTACT_CORRECTION_UNVERIFIED", result.requestId); }
  } catch (error) {
    if (error instanceof RangeError) return fail(400, "PLATFORM_INVALID_INPUT");
    if (error instanceof TeamAuthError) return fail(error.status, "ACCESS_PERMISSION_DENIED");
    return fail(503, "PLATFORM_UNAVAILABLE");
  }
}
