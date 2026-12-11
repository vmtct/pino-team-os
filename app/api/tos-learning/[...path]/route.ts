import { getCloudflareContext } from "@opennextjs/cloudflare";
import { callTosLearningCoreWithCredential, type TosLearningCoreBinding } from "@/lib/tos-learning-core";
import { teamCredential, TeamAuthError, type TeamAccessEnv } from "@/lib/team-auth";
import { tosQueryParamValue } from "@/lib/tos-query-params";
import {receptionHandoverBoundary} from "@/lib/tos-reception-handover-boundary";
import {handleTosReceptionGuest,isReceptionGuestPath} from "@/lib/tos-reception-guest-handler";
import { tosLearningCoreTarget } from "@/lib/tos-completion-get-bridge";

import {guardM11TosShiftFacade,type M11TosShiftFacadeEnv} from "@/lib/tos-m11-native-shift.server";
import {guardM11ReceptionFacade,type M11ReceptionFacadeEnv} from "@/lib/tos-m11-native-reception.server";
import {M11_TOS_SHIFT_HEADER,parseM11TosShiftScope} from "@/lib/tos-m11-native-shift";
import {parseStaffTvRead} from "@/lib/pnr-tv-station-read";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
type TosLearningEnv = TeamAccessEnv & M11TosShiftFacadeEnv & M11ReceptionFacadeEnv & { PINO_TOS_LEARNING_CORE: TosLearningCoreBinding };

async function handle(request: Request, context: Context) {
  try {
    const { env } = await getCloudflareContext({ async: true }) as unknown as { env: TosLearningEnv };
    const { path } = await context.params;
    const normalizedPath = path.join("/");
    if(isReceptionGuestPath(normalizedPath))return handleTosReceptionGuest(request,env,normalizedPath);
    if (request.method === "POST" && /^tv\/displays\/[0-9a-f-]{36}\/launch$/.test(normalizedPath)) {
      return Response.json({ error: { code: "PLATFORM_NOT_FOUND", message: "TOS learning operation not found" } }, { status: 404, headers: { "cache-control": "no-store" } });
    }
    let body: Record<string, unknown> = {};
    const url = new URL(request.url);
    const handoverError=receptionHandoverBoundary(request.method,normalizedPath,url.searchParams);
    if(handoverError)return Response.json({error:{code:handoverError===405?"PLATFORM_METHOD_NOT_ALLOWED":"PLATFORM_INVALID_INPUT",message:"Invalid Reception handover request"}},{status:handoverError,headers:{"cache-control":"no-store"}});
    for (const [key, value] of url.searchParams) if (key !== "t") body[key] = tosQueryParamValue(key, value, normalizedPath);
    if (request.method !== "GET" && request.method !== "HEAD") {
      const parsed = await request.json().catch(() => ({}));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = { ...body, ...parsed };
    }
    const idempotencyKey = request.headers.get("idempotency-key") ?? undefined;
    const target = tosLearningCoreTarget(request.method, normalizedPath, url, body);
    const coreRequest = { method: request.method, ...target, ...(idempotencyKey ? { idempotencyKey } : {}) };
    const credential=await teamCredential(request, env, "TOS");
    const denied=await guardM11TosShiftFacade(request,env,credential,body,"/api/tos-learning/"+normalizedPath);if(denied)return denied;
    const receptionDenied=await guardM11ReceptionFacade(request,env,credential,body,"/api/tos-learning/"+normalizedPath);if(receptionDenied)return receptionDenied;
    const result = await callTosLearningCoreWithCredential(
      env.PINO_TOS_LEARNING_CORE,
      coreRequest,
      credential,
    );
    if(normalizedPath==="pinoria/tv-policies/visible"&&request.headers.has(M11_TOS_SHIFT_HEADER)&&result.status===200){
      const scope=parseM11TosShiftScope(request.headers.get(M11_TOS_SHIFT_HEADER));
      try{if(!scope)throw Error("INVALID_STATION_SCOPE");parseStaffTvRead(result.body,scope.centerId);}catch{return Response.json({error:{code:"PLATFORM_UNAVAILABLE",message:"TV projection not verified"}},{status:503,headers:{"cache-control":"private, no-store"}});}
    }
    return Response.json(result.body, { status: result.status, headers: { "cache-control": "no-store", "x-request-id": result.requestId } });
  } catch (error) {
    if (error instanceof TeamAuthError) return Response.json({ error: { code: "IDENTITY_AUTHENTICATION_FAILED", message: error.message } }, { status: error.status, headers: { "cache-control": "no-store" } });
    console.error("TOS learning facade failure", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: { code: "PLATFORM_INTERNAL_ERROR", message: "An unexpected error occurred" } }, { status: 500, headers: { "cache-control": "no-store" } });
  }
}
export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;