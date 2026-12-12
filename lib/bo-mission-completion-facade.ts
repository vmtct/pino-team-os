import { callBoAccessCoreWithCredential, type BoAccessCoreBinding, type BoAccessRequest } from "./bo-core";
import { teamCredential, TeamAuthError, type TeamAccessEnv } from "./team-auth";
import { BO_STAGING_HOSTNAME, normalizeHostname } from "./host-boundary";
import {decideM11BoNativeRequest,type BoM11NativeEnv} from "./bo-m11-native-be";
import {authorizeM11MissionRequest} from "./bo-m11-workforce-auth";
import {BoShellGateError} from "./bo-shell-gate";
import {validM11MissionReopenBody} from "./bo-m11-mission-contract";
import {parseBoMissionExecution,parseBoMissionCompletionEvent} from "./bo-mission-completion-client";

/**
 * PAP-1210 / Epic PAP-1676 MISSION-ASSIGNMENT.
 * BO BFF facade for the independent Completion projection and narrow Manager Reopen.
 * Server-side Core validates actor, role, Center, Assignment, CAS and replay.
 * Existing BO general Assignment Create/Edit/Cancel remains owned by PAP-1678 cutover.
 */
export interface BoMissionCompletionEnv extends TeamAccessEnv,BoM11NativeEnv {
  APP_ENV?: string;
  PINO_BO_CORE: BoAccessCoreBinding;
}
const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const centerPattern = new RegExp("^" + uuid + "$", "i");
const completion = new RegExp("^learning/mission-assignments/(" + uuid + ")/(execution|completion-history|reopen)$", "i");
const keyPattern = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{7,159}$/;
const fail = (status: number, code: string) => Response.json({ error: { code } }, {
  status, headers: { "cache-control": "no-store" },
});
const json = (body: unknown, status: number, requestId: string) => Response.json(body, {
  status, headers: { "cache-control": "no-store", "x-request-id": requestId },
});
export const isBoMissionCompletionPath = (path: string): boolean => completion.test(path);

function validReadScope(url: URL, kind: string): { centerId: string; query: string } | null {
  const params = url.searchParams;
  if (!centerPattern.test(params.get("centerId") ?? "") || params.getAll("centerId").length !== 1) return null;
  const allowed = kind === "execution" ? ["centerId"] : ["centerId", "limit", "offset"];
  for (const name of params.keys()) {
    if (!allowed.includes(name) || params.getAll(name).length !== 1) return null;
  }
  if (kind === "completion-history") {
    if (params.has("limit")) {
      const limit = params.get("limit")!;
      if (!/^[1-9]\d*$/.test(limit) || Number(limit) > 100) return null;
    }
    if (params.has("offset")) {
      const offset = params.get("offset")!;
      if (!/^(0|[1-9]\d*)$/.test(offset) || Number(offset) > 10000) return null;
    }
  }
  return { centerId: params.get("centerId")!, query: params.toString() };
}
function validReopenBody(value: unknown): value is { centerId: string; expectedVersion: number; reason: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const b = value as Record<string, unknown>;
  return Object.keys(b).every(k => ["centerId", "expectedVersion", "reason"].includes(k))
    && typeof b.centerId === "string" && centerPattern.test(b.centerId)
    && Number.isSafeInteger(b.expectedVersion) && Number(b.expectedVersion) >= 1
    && typeof b.reason === "string" && b.reason.trim().length >= 10
    && b.reason.trim().length <= 500 && b.reason.trim() === b.reason;
}
export async function handleBoMissionCompletionRequest(
  request: Request, env: BoMissionCompletionEnv, path: string,
  credentialReader: typeof teamCredential = teamCredential,
): Promise<Response> {
  const matched = completion.exec(path);
  if (!matched) return fail(404, "PLATFORM_NOT_FOUND");
  const url = new URL(request.url);
  const native=url.hostname==="bo.pinohouse.art";
  if (url.pathname !== "/api/bo/" + path || (native?decideM11BoNativeRequest(request,env)?.kind!=="bo-native-api":env.APP_ENV !== "staging" || normalizeHostname(request.headers.get("host") || url.hostname) !== BO_STAGING_HOSTNAME || url.hostname !== BO_STAGING_HOSTNAME))return fail(404,"PLATFORM_NOT_FOUND");
  const kind = matched[2]!.toLowerCase();
  const method = request.method.toUpperCase();
  if ((kind === "reopen" && method !== "POST") || (kind !== "reopen" && method !== "GET"))
    return fail(405, "PLATFORM_METHOD_NOT_ALLOWED");

  let coreRequest: BoAccessRequest;
  if (method === "GET") {
    const scope = validReadScope(url, kind);
    if (!scope) return fail(400, "PLATFORM_INVALID_INPUT");
    coreRequest = { method, path: path + "?" + scope.query, resource: { centerId: scope.centerId } };
  } else {
    if (url.search || request.headers.get("origin") !== "https://" + (native?"bo.pinohouse.art":BO_STAGING_HOSTNAME))
      return fail(403, "BO_MISSION_ORIGIN_DENIED");
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
      return fail(400, "PLATFORM_INVALID_INPUT");
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
    if (!keyPattern.test(idempotencyKey)) return fail(400, "PLATFORM_INVALID_INPUT");
    let body: unknown;
    try {
      const raw = await request.text();
      if (raw.length > 4096) return fail(413, "PLATFORM_INVALID_INPUT");
      body = JSON.parse(raw);
    } catch { return fail(400, "PLATFORM_INVALID_INPUT"); }
    if (!validReopenBody(body)||native&&!validM11MissionReopenBody(body)) return fail(400, "PLATFORM_INVALID_INPUT");
    coreRequest = { method, path, resource: { centerId: body.centerId }, body, idempotencyKey };
  }
  let nativeWriteDispatched=false;
  try {
    const centerId=coreRequest.resource!.centerId!;
    const before=native?await authorizeM11MissionRequest(request,env,centerId,method==="POST"):null;
    const credential = await credentialReader(request, env, "BO");
    if(before&&credential.kind!=="password")return fail(403,"ACCESS_PERMISSION_DENIED");
    nativeWriteDispatched=native&&method==="POST";
    const result = await callBoAccessCoreWithCredential(env.PINO_BO_CORE, coreRequest, credential);
    if(before&&result.status===200){
      const after=await authorizeM11MissionRequest(request,env,centerId,method==="POST");
      if(after.userId!==before.userId||after.staffMemberId!==before.staffMemberId)return fail(method==="POST"?503:403,"MISSION_AUTHORITY_CHANGED");
      try{
        const data=(result.body as {data?:unknown}|null)?.data,id=matched[1]!;
        if(kind==="completion-history"){if(!Array.isArray(data)||data.length>Number(url.searchParams.get("limit")??"50"))throw Error("Invalid history");const rows=data.map(r=>parseBoMissionCompletionEvent(r,centerId,id));if(new Set(rows.map(r=>r.id)).size!==rows.length||rows.some((r,i)=>i>0&&r.version>=rows[i-1]!.version))throw Error("Invalid history order");return json({data:rows},200,result.requestId);}
        const value=parseBoMissionExecution(data,centerId,id);
        if(kind==="reopen"&&(value.executionStatus!=="IN_PROGRESS"||value.assignmentStatus!=="ASSIGNED"||value.executionVersion!==Number((coreRequest.body as {expectedVersion:number}).expectedVersion)+1||value.updatedByUserId!==before.userId))throw Error("Unverified Reopen");
        return json({data:value},200,result.requestId);
      }catch{return fail(502,"UNVERIFIED_MISSION_COMPLETION");}
    }
    return json(result.body, result.status, result.requestId);
  } catch (error) {
    if(nativeWriteDispatched)return fail(503,"MISSION_WRITE_OUTCOME_UNVERIFIED");
    if (error instanceof BoShellGateError)return fail(error.status,"MISSION_AUTHORITY_DENIED");
    if (error instanceof TeamAuthError) return fail(error.status, "IDENTITY_AUTHENTICATION_FAILED");
    return fail(503, "BO_MISSION_COMPLETION_UNAVAILABLE");
  }
}
