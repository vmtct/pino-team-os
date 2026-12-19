import {authorizeHoShell} from "./ho-auth";
import {BoShellGateError} from "./bo-shell-gate";
import {callFounderCoreWithStaffPassword} from "./founder-core";
import {HO_STAGING_HOSTNAME, normalizeHostname} from "./host-boundary";
import type {HoMissionWriteEnv} from "./ho-mission-write-facade";
import {teamCredential, TeamAuthError} from "./team-auth";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const keyPattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]{7,119}$/;
const reply = (status: number, body: unknown) => Response.json(body, {
  status, headers: {"cache-control": "no-store", "x-content-type-options": "nosniff"},
});
const fail = (status: number, code: string) => reply(status, {error: {code}});

export async function handleHoMissionTags(request: Request, env: HoMissionWriteEnv, id: string) {
  const url = new URL(request.url);
  const path = "/api/ho/learning/missions/" + id + "/tags";
  if (env.APP_ENV !== "staging" || url.origin !== "https://" + HO_STAGING_HOSTNAME ||
      normalizeHostname(request.headers.get("host") ?? "") !== HO_STAGING_HOSTNAME ||
      url.username || url.password || url.pathname !== path || url.search || url.hash || !uuid.test(id))
    return fail(404, "PLATFORM_NOT_FOUND");
  const method = request.method;
  if (method !== "GET" && method !== "PUT") return fail(405, "PLATFORM_METHOD_NOT_ALLOWED");
  try {
    const actor = await authorizeHoShell(request.headers, env);
    const permission = method === "PUT" ? "learning.mission.manage" : "catalog.learning.view";
    if (!actor.userId || !actor.permissionKeys.includes(permission))
      return fail(403, "HO_MISSION_PERMISSION_DENIED");
    const credential = await teamCredential(request, env, "BO");
    if (credential.kind !== "password") return fail(401, "IDENTITY_UNAUTHORIZED");
    if (!env.PINO_CORE || typeof env.PINO_CORE.executeWithStaffPassword !== "function")
      return fail(503, "HO_MISSION_CORE_UNAVAILABLE");
    const requestPath = "learning/missions/" + id + "/tags";
    if (method === "GET") {
      const result = await callFounderCoreWithStaffPassword(env.PINO_CORE, {method, path: requestPath}, credential.token);
      return reply(result.status, result.body);
    }
    if (request.headers.get("origin") !== url.origin ||
        !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? ""))
      return fail(403, "HO_REQUEST_DENIED");
    const key = request.headers.get("idempotency-key") ?? "";
    if (!keyPattern.test(key)) return fail(400, "HO_MISSION_IDEMPOTENCY_REQUIRED");
    const text = await request.text();
    if (text.length > 4096) return fail(413, "HO_MISSION_BODY_TOO_LARGE");
    const body: unknown = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "HO_MISSION_TAG_INVALID_INPUT");
    const value = body as Record<string, unknown>;
    if (Object.keys(value).length !== 2 || !Number.isSafeInteger(value.expectedVersion) ||
        Number(value.expectedVersion) < 1 || !Array.isArray(value.tagIds) || value.tagIds.length > 50 ||
        value.tagIds.some(id => typeof id !== "string" || !uuid.test(id)) ||
        new Set(value.tagIds).size !== value.tagIds.length) return fail(400, "HO_MISSION_TAG_INVALID_INPUT");
    const result = await callFounderCoreWithStaffPassword(env.PINO_CORE, {
      method, path: requestPath, idempotencyKey: key,
      body: {operation: "replace", expectedVersion: value.expectedVersion, tagIds: [...value.tagIds].sort()},
    }, credential.token);
    return reply(result.status, result.body);
  } catch (error) {
    if (error instanceof BoShellGateError) return fail(error.status, "HO_ACCESS_DENIED");
    if (error instanceof TeamAuthError) return fail(error.status, "IDENTITY_UNAUTHORIZED");
    if (error instanceof SyntaxError) return fail(400, "HO_MISSION_INVALID_JSON");
    return fail(503, "HO_MISSION_CORE_UNAVAILABLE");
  }
}
