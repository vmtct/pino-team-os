import { teamCredential, TeamAuthError, type TeamAccessEnv, type TeamCredential, type VerifiedTeamIdentity } from "./team-auth";
import {decideM11BoNativeRequest,type BoM11NativeEnv} from "./bo-m11-native-be";
import {validM11WorkforceNoteBody} from "./bo-m11-workforce-contract";
import { workforceTransportContextFromRequest, type WorkforceTransportContext } from "./workforce-core";

export interface WorkforcePlanningRequest {
  method: string;
  path: string;
  body?: unknown;
  idempotencyKey?: string;
}

export interface WorkforcePlanningResponse {
  status: number;
  body: unknown;
  requestId: string;
}

export interface WorkforcePlanningCoreBinding {
  executePlanning?(request: WorkforcePlanningRequest, identity: VerifiedTeamIdentity, transport?: WorkforceTransportContext): Promise<WorkforcePlanningResponse>;
  executePlanningWithStaffPassword(request: WorkforcePlanningRequest, token: string, transport?: WorkforceTransportContext): Promise<WorkforcePlanningResponse>;
}

export interface BoWorkforcePlanningEnv extends TeamAccessEnv,BoM11NativeEnv {
  PINO_WORKFORCE_CORE: WorkforcePlanningCoreBinding;
}

const PREFIX = "workforce/planning/";
const GET_BOOTSTRAP = "workforce/planning/bootstrap";
const GET_GLOBAL_WEEKS = "workforce/planning/global-weeks";
const GET_WEEKLY = "workforce/planning/weekly";
const GET_WEEK_CONTROL = "workforce/planning/week-control";
const WEEK_CONTROL_POST = new Set([
  "workforce/planning/availability/registration",
  "workforce/planning/availability/lock",
  "workforce/planning/availability/reopen",
  "workforce/planning/planning/publish",
  "workforce/planning/planning/reopen",
]);
const SHIFT_TEMPLATES = "workforce/planning/shift-templates";
const SHIFT_TEMPLATE_STATUS = /^workforce\/planning\/shift-templates\/[0-9a-f-]{36}\/status$/;
const AVAILABILITY_VOID = /^workforce\/planning\/availability\/[0-9a-f-]{36}\/void$/;
const POST_SHIFT_PLAN = "workforce/planning/shift-plan";
const POST_OPERATIONAL_ASSIGNMENT = "workforce/planning/operational-assignment";
const POST_ASSIGNMENT = "workforce/planning/assignment";
const POST_CANCEL = "workforce/planning/assignment/cancel";
const POST_UPDATE_NOTE = "workforce/planning/assignment/note";
const GET_EXCEPTIONS = "workforce/planning/check-in-exceptions";
const GET_EXCEPTION_CENTERS = "workforce/planning/check-in-exceptions/centers";
const EXCEPTION_DETAIL = /^workforce\/planning\/check-in-exceptions\/[0-9a-f-]{36}$/;
const EXCEPTION_MUTATION = /^workforce\/planning\/check-in-exceptions\/[0-9a-f-]{36}\/(approve|decline)$/;

export async function handleBoWorkforcePlanningRequest(
  request: Request,
  env: BoWorkforcePlanningEnv,
  path: string,
  _legacyKeyResolver?: unknown,
): Promise<Response> {  try {
    if (!path.startsWith(PREFIX)) return json({ error: { code: "PLATFORM_NOT_FOUND", message: "BO workforce planning operation not found" } }, 404);
    const method = request.method.toUpperCase();
    const nativeNote=path===POST_UPDATE_NOTE&&new URL(request.url).hostname==="bo.pinohouse.art";
    if(nativeNote&&(decideM11BoNativeRequest(request,env)?.kind!=="bo-native-api"||request.headers.get("cookie")?.split(";").some(c=>c.trim().startsWith("pino_support_session="))))return json({error:{code:"PLATFORM_NOT_FOUND"}},404);
    // PAP-1199: BO cannot change ShiftTemplate state, including Founder/legacy clients.
    if (method === "POST" && (path === SHIFT_TEMPLATES || SHIFT_TEMPLATE_STATUS.test(path))) {
      return json({ error: { code: "ACCESS_PERMISSION_DENIED", message: "Shift Templates are managed in HO" } }, 403);
    }
    const allowedGet = path === GET_BOOTSTRAP || path === GET_GLOBAL_WEEKS || path === GET_WEEKLY || path === GET_WEEK_CONTROL || path === SHIFT_TEMPLATES || path === GET_EXCEPTIONS || path === GET_EXCEPTION_CENTERS || EXCEPTION_DETAIL.test(path);
    const allowedPost = AVAILABILITY_VOID.test(path) || WEEK_CONTROL_POST.has(path) || path === POST_SHIFT_PLAN || path === POST_OPERATIONAL_ASSIGNMENT || path === POST_ASSIGNMENT || path === POST_CANCEL || path === POST_UPDATE_NOTE || EXCEPTION_MUTATION.test(path);
    if (!((method === "GET" && allowedGet) || (method === "POST" && allowedPost))) {
      return json({ error: { code: method === "GET" || method === "POST" ? "PLATFORM_NOT_FOUND" : "PLATFORM_METHOD_NOT_ALLOWED", message: method === "GET" || method === "POST" ? "BO workforce planning operation not found" : "Method not allowed" } }, method === "GET" || method === "POST" ? 404 : 405);
    }

    let body: Record<string, unknown>;
    let idempotencyKey: string | undefined;
    if (method === "GET") {
      const url = new URL(request.url);
      if (path === GET_GLOBAL_WEEKS) body = { centerId: url.searchParams.get("centerId") };
      else if (path === GET_WEEKLY || path === GET_WEEK_CONTROL) body = { centerId: url.searchParams.get("centerId"), termWeekId: url.searchParams.get("termWeekId") };
      else if (path === SHIFT_TEMPLATES) body = { centerId: url.searchParams.get("centerId") };
      else if (path === GET_EXCEPTIONS) body = { centerId: url.searchParams.get("centerId"), ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}) };
      else body = {};
    } else {
      idempotencyKey = request.headers.get("idempotency-key")?.trim();
      if (!idempotencyKey) return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Idempotency-Key is required" } }, 400);
      const parsed = await request.json().catch(() => null);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "A JSON request body is required" } }, 400);
      if(nativeNote&&!validM11WorkforceNoteBody(parsed))return json({error:{code:"PLATFORM_INVALID_INPUT",message:"Invalid native assignment note"}},400);
      body = AVAILABILITY_VOID.test(path) ? { reason: (parsed as Record<string, unknown>).reason } : parsed as Record<string, unknown>;
    }

    const coreRequest = { method, path: path.slice(PREFIX.length), body, ...(idempotencyKey ? { idempotencyKey } : {}) };
    const result = await callPlanning(env.PINO_WORKFORCE_CORE, coreRequest, await teamCredential(request, env, "BO"), workforceTransportContextFromRequest(request));
    return json(result.body, result.status, { "x-request-id": result.requestId });
  } catch (error) {
    if (error instanceof TeamAuthError) return json({ error: { code: "IDENTITY_AUTHENTICATION_FAILED", message: error.message } }, error.status);
    console.error("BO workforce planning facade failure", error instanceof Error ? error.message : "unknown");
    return json({ error: { code: "PLATFORM_INTERNAL_ERROR", message: "An unexpected error occurred" } }, 500);
  }
}
export function isBoWorkforcePlanningPath(path: string): boolean {
  return path.startsWith(PREFIX);
}

function callPlanning(binding: WorkforcePlanningCoreBinding, request: WorkforcePlanningRequest, credential: TeamCredential, transport: WorkforceTransportContext = {}): Promise<WorkforcePlanningResponse> {
  if (credential.kind === "support") throw new Error("BO_SUPPORT_SESSION_DENIED");
  if (credential.kind === "password") return binding.executePlanningWithStaffPassword(request, credential.token, transport);
  if (!binding.executePlanning) throw new Error("WORKFORCE_PLANNING_CLOUDFLARE_COMPATIBILITY_UNAVAILABLE");
  return binding.executePlanning(request, credential.identity, transport);
}

function json(body: unknown, status: number, headers: HeadersInit = {}): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}