import {houseStream} from "@/lib/house-event-stream";
import {nativeLessonTarget} from "@/lib/pap2999-native-lesson";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { callTosLearningCoreWithCredential, type TosLearningCoreBinding } from "@/lib/tos-learning-core";
import { teamCredential, TeamAuthError, type TeamAccessEnv } from "@/lib/team-auth";
import { tosQueryParamValue } from "@/lib/tos-query-params";
import {receptionHandoverBoundary} from "@/lib/tos-reception-handover-boundary";
import {handleTosReceptionGuest,isReceptionGuestPath} from "@/lib/tos-reception-guest-handler";
import { tosLearningCoreTarget } from "@/lib/tos-completion-get-bridge";

import {handleTosLessonCandidate,isTosLessonCandidatePath} from "@/lib/tos-mission-lesson-bridge-candidate";
import {privateLessonRequestAllowed,privateLessonRuntimeMode} from "@/lib/pap2524-lesson-runtime-guard";
import {selectLessonReviewProof,type LessonReviewEnv} from "@/lib/pap2524-lesson-review-adapter";
import {authorizeTosV4Staging,type TosV4GateEnv} from "@/lib/tos-v4-staging-gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
type TosLearningEnv = TeamAccessEnv & TosV4GateEnv & LessonReviewEnv & { PINO_TOS_LEARNING_CORE: TosLearningCoreBinding };

async function handle(request: Request, context: Context) {
  try {
    const { env } = await getCloudflareContext({ async: true }) as unknown as { env: TosLearningEnv };
    const { path } = await context.params;
    const normalizedPath = path.join("/");
    if(/^learning\/mission-assignments\/[^/]+\/lesson-plan(?:\/.*)?$/.test(normalizedPath)){
      const denied=(status:number)=>Response.json({error:{code:"LESSON_UNAVAILABLE"}},{status,headers:{"cache-control":"private, no-store"}});
      const query=new URL(request.url).searchParams;
      const review=privateLessonRuntimeMode(env)==="qa-private"&&env.LESSON_M1_REVIEW_MISSION_ID===query.get("missionId");
      const native=!review&&env.APP_ENV==="staging"&&nativeLessonTarget(request.headers.get("host")??"",query.get("missionId")??"")&&query.getAll("missionId").length===1&&normalizedPath.endsWith("/lesson-plan");
      if(!isTosLessonCandidatePath(normalizedPath)||(!native&&privateLessonRuntimeMode(env)!=="qa-private"))return denied(404);
      if(request.method!=="GET")return denied(405);
      try{
        const credential=await teamCredential(request,env,"TOS");
        if(credential.kind!=="password")return denied(403);
        const actor=await authorizeTosV4Staging(request.headers,env);
        if(native&&!actor.staffMemberId)return denied(403);
        if(native)return await handleTosLessonCandidate(request,normalizedPath,env.PINO_TOS_LEARNING_CORE,credential)??denied(404);
        const proof=selectLessonReviewProof(env,actor,request.headers.get("host")??"",new URL(request.url).searchParams.get("centerId"));
        if(!privateLessonRequestAllowed(request,env,proof))return denied(403);
        return await handleTosLessonCandidate(request,normalizedPath,env.PINO_TOS_LEARNING_CORE,credential)??denied(404);
      }catch{return denied(403)}
    }
    if (request.method === "GET" && normalizedPath === "pinoria/tv-ads/house/media") {
      const denied = (status: number) => Response.json({ error: { code: "TV_AD_MEDIA_UNAVAILABLE" } }, { status, headers: { "cache-control": "private, no-store" } });
      const url = new URL(request.url);
      const centerId = url.searchParams.get("centerId") ?? "";
      const policyRef = url.searchParams.get("policyRef") ?? "";
      const creativeId = url.searchParams.get("creativeId") ?? "";
      if (!/^[a-z0-9-]{36}$/.test(centerId) || policyRef !== "tvp2-house-ambient-" + centerId || !/^[a-f0-9]{64}$/.test(creativeId)) return denied(400);
      const credential = await teamCredential(request, env, "TOS");
      const rangeHeader = request.headers.get("range");
      let start = 0;
      let requestedEnd: number | null = null;
      if (rangeHeader) {
        const m = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
        if (!m) return denied(416);
        start = Number(m[1]);
        requestedEnd = m[2] ? Number(m[2]) : null;
        if (!Number.isSafeInteger(start) || (requestedEnd !== null && (!Number.isSafeInteger(requestedEnd) || requestedEnd < start))) return denied(416);
      }
      const chunkSize = 1048576;
      const firstLength = requestedEnd !== null ? Math.min(chunkSize, requestedEnd - start + 1) : chunkSize;
      const first = await callTosLearningCoreWithCredential(env.PINO_TOS_LEARNING_CORE, {
        method: "GET",
        path: "/pinoria/tv-ads/house/media",
        body: { centerId, policyRef, creativeId, offset: start, length: firstLength },
      }, credential);
      if (first.status !== 200) return denied(first.status);
      const data = (first.body as { data?: { totalBytes?: number; offset?: number; length?: number; chunkBase64?: string } })?.data;
      if (!data || typeof data.totalBytes !== "number" || typeof data.chunkBase64 !== "string") return denied(502);
      const total = data.totalBytes;
      const end = requestedEnd !== null ? Math.min(requestedEnd, total - 1) : total - 1;
      if (start >= total || end < start) return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}`, "cache-control": "private, no-store" } });
      const decode = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          try {
            const firstBytes = decode(data.chunkBase64!);
            controller.enqueue(firstBytes);
            let cursor = start + firstBytes.byteLength;
            while (cursor <= end) {
              const len = Math.min(chunkSize, end - cursor + 1);
              const next = await callTosLearningCoreWithCredential(env.PINO_TOS_LEARNING_CORE, {
                method: "GET",
                path: "/pinoria/tv-ads/house/media",
                body: { centerId, policyRef, creativeId, offset: cursor, length: len },
              }, credential);
              if (next.status !== 200) { controller.error(new Error("TV_AD_STREAM_FAILED")); return; }
              const nextData = (next.body as { data?: { chunkBase64?: string } })?.data;
              if (!nextData?.chunkBase64) { controller.error(new Error("TV_AD_STREAM_INVALID")); return; }
              const bytes = decode(nextData.chunkBase64);
              if (!bytes.byteLength) break;
              controller.enqueue(bytes);
              cursor += bytes.byteLength;
            }
            controller.close();
          } catch (err) { controller.error(err); }
        },
      });
      const contentLength = end - start + 1;
      const isPartial = Boolean(rangeHeader);
      return new Response(stream, {
        status: isPartial ? 206 : 200,
        headers: {
          "content-type": "video/mp4",
          "accept-ranges": "bytes",
          "content-length": String(contentLength),
          ...(isPartial ? { "content-range": `bytes ${start}-${end}/${total}` } : {}),
          "cache-control": "private, no-store",
        },
      });
    }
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
    const result = await callTosLearningCoreWithCredential(
      env.PINO_TOS_LEARNING_CORE,
      coreRequest,
      await teamCredential(request, env, "TOS"),
    );
    return Response.json(result.body, { status: result.status, headers: { "cache-control": "no-store", "x-request-id": result.requestId } });
  } catch (error) {
    if (error instanceof TeamAuthError) return Response.json({ error: { code: "IDENTITY_AUTHENTICATION_FAILED", message: error.message } }, { status: error.status, headers: { "cache-control": "no-store" } });
    console.error("TOS learning facade failure", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: { code: "PLATFORM_INTERNAL_ERROR", message: "An unexpected error occurred" } }, { status: 500, headers: { "cache-control": "no-store" } });
  }
}
export async function GET(request: Request, context: Context) {
  const {path}=await context.params;
  return path.join("/")==="pinoria/tv-policies/house-ambient/events"
    ? houseStream(request, r=>handle(r,context))
    : handle(request,context);
}
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;