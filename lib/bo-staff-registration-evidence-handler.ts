import { BO_STAGING_HOSTNAME } from "./host-boundary";
import { matchStaffRegistrationEvidencePath, staffRegistrationEvidenceCenter } from "./staff-registration-evidence-path";
import { decodeApprovedRegistrationEvidence, decodeRegistrationEvidenceLink } from "./staff-registration-evidence-read";
import { callBoAccessCoreWithCredential, type BoAccessCoreBinding } from "./bo-core";
import { teamCredential, TeamAuthError, type TeamAccessEnv } from "./team-auth";

export interface StaffRegistrationEvidenceEnv extends TeamAccessEnv {
  APP_ENV?: string;
  PINO_BO_CORE: BoAccessCoreBinding;
}
function json(body: unknown, status: number, requestId?: string): Response {
  return Response.json(body, { status, headers: { "cache-control": "private, no-store",
    ...(requestId ? { "x-request-id": requestId } : {}) } });
}
const missing = () => json({ error: { code: "PLATFORM_NOT_FOUND" } }, 404);
/** PAP-2488: isolated Staff-only facade; no shared operational handler or export path. */
export async function handleStaffRegistrationEvidenceRead(request: Request, env: StaffRegistrationEvidenceEnv): Promise<Response> {
  try {
    const url = new URL(request.url);
    if (env.APP_ENV !== "staging" || url.origin !== "https://" + BO_STAGING_HOSTNAME || !url.pathname.startsWith("/api/bo/"))
      return missing();
    const path = url.pathname.slice("/api/bo/".length);
    const original = matchStaffRegistrationEvidencePath(path);
    if (!original) return missing();
    if (request.method !== "GET") return json({ error: { code: "PLATFORM_METHOD_NOT_ALLOWED" } }, 405);
    const centerId = staffRegistrationEvidenceCenter(url.searchParams);
    const credential = await teamCredential(request, env, "BO");
    if (credential.kind !== "password") return json({ error: { code: "IDENTITY_AUTHENTICATION_FAILED" } }, 401);
    const result = await callBoAccessCoreWithCredential(env.PINO_BO_CORE, { method: "GET", path, resource: { centerId } }, credential);
    if (result.status !== 200) {
      const status = result.status >= 400 && result.status <= 599 ? result.status : 502;
      return json({ error: { code: "STAFF_REGISTRATION_EVIDENCE_UNAVAILABLE" } }, status, result.requestId);
    }
    try {
      const raw = (result.body as { data?: unknown } | null)?.data;
      const selection = { staffMemberId: original.staffMemberId, selectedCenterId: centerId };
      const data = original.registrationId === null
        ? decodeRegistrationEvidenceLink(raw, selection)
        : decodeApprovedRegistrationEvidence(raw, { ...selection, registrationId: original.registrationId });
      return json({ data }, 200, result.requestId);
    } catch {
      return json({ error: { code: "PLATFORM_INTERNAL_ERROR", message: "Unverified registration evidence response" } }, 502, result.requestId);
    }
  } catch (error) {
    if (error instanceof RangeError) return json({ error: { code: "PLATFORM_INVALID_INPUT" } }, 400);
    if (error instanceof TeamAuthError) return json({ error: { code: "IDENTITY_AUTHENTICATION_FAILED" } }, error.status);
    return json({ error: { code: "PLATFORM_INTERNAL_ERROR" } }, 500);
  }
}
