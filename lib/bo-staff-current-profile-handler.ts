import { BO_STAGING_HOSTNAME } from "./host-boundary";
import { matchStaffCurrentProfilePath, staffCurrentProfileCenter } from "./staff-current-profile-path";
import { decodeStaffCurrentProfile } from "./staff-current-profile-read";
import { callBoAccessCoreWithCredential, type BoAccessCoreBinding } from "./bo-core";
import { teamCredential, TeamAuthError, type TeamAccessEnv } from "./team-auth";

export interface StaffCurrentProfileEnv extends TeamAccessEnv {
  APP_ENV?: string;
  PINO_BO_CORE: BoAccessCoreBinding;
}
function json(body: unknown, status: number, requestId?: string): Response {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store",
    ...(requestId ? { "x-request-id": requestId } : {}) } });
}
const missing = () => json({ error: { code: "PLATFORM_NOT_FOUND" } }, 404);
/** PAP-2488: separate exact read facade. Core alone authorizes the target and selected Center. */
export async function handleStaffCurrentProfileRead(request: Request, env: StaffCurrentProfileEnv): Promise<Response> {
  try {
    const url = new URL(request.url);
    if (env.APP_ENV !== "staging" || url.origin !== "https://" + BO_STAGING_HOSTNAME || !url.pathname.startsWith("/api/bo/")) return missing();
    const path = url.pathname.slice("/api/bo/".length);
    const staffMemberId = matchStaffCurrentProfilePath(path);
    if (!staffMemberId) return missing();
    if (request.method !== "GET") return json({ error: { code: "PLATFORM_METHOD_NOT_ALLOWED" } }, 405);
    const selectedCenterId = staffCurrentProfileCenter(url.searchParams);
    const credential = await teamCredential(request, env, "BO");
    if (credential.kind !== "password") return json({ error: { code: "IDENTITY_AUTHENTICATION_FAILED" } }, 401);
    const result = await callBoAccessCoreWithCredential(env.PINO_BO_CORE, { method: "GET", path, resource: { centerId: selectedCenterId } }, credential);
    if (result.status !== 200) return json({ error: { code: "STAFF_CURRENT_PROFILE_UNAVAILABLE" } },
      result.status >= 400 && result.status <= 599 ? result.status : 502, result.requestId);
    try {
      const data = decodeStaffCurrentProfile((result.body as { data?: unknown } | null)?.data, { staffMemberId, selectedCenterId });
      return json({ data }, 200, result.requestId);
    } catch {
      return json({ error: { code: "PLATFORM_INTERNAL_ERROR", message: "Unverified current Staff profile response" } }, 502, result.requestId);
    }
  } catch (error) {
    if (error instanceof RangeError) return json({ error: { code: "PLATFORM_INVALID_INPUT" } }, 400);
    if (error instanceof TeamAuthError) return json({ error: { code: "IDENTITY_AUTHENTICATION_FAILED" } }, error.status);
    return json({ error: { code: "PLATFORM_INTERNAL_ERROR" } }, 500);
  }
}
