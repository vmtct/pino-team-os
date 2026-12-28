import { companionPath, companionAllowed } from "./companion-v2-contract";
import type { JWTVerifyGetKey } from "jose";
import { BO_HOSTNAME, normalizeHostname } from "./host-boundary";
import { authorizeHoShell, type HoEnv } from "./ho-auth";
import { BoShellGateError } from "./bo-shell-gate";
import { GLOBAL_TAG_HO_HOST, globalTagDefinitionHostDecision, isGlobalTagManagementNamespace, isGlobalTagAssociationCommand } from "./global-tag-host-contract";
import { callFounderCoreWithStaffPassword, type PinoCoreBinding } from "./founder-core";
import { teamCredential, TeamAuthError, type TeamAccessEnv } from "./team-auth";

export interface FounderFacadeEnv extends TeamAccessEnv {
  PINO_CORE: PinoCoreBinding;
  APP_ENV?: string;
  HO_PILOT_FOUNDER_USER_IDS?: string;
  PINO_BO_CORE?: HoEnv["PINO_BO_CORE"];
}

export async function handleFounderFacadeRequest(
  request: Request,
  env: FounderFacadeEnv,
  path: string[],
  keyResolver?: JWTVerifyGetKey,
): Promise<Response> {
  try {
    const url = new URL(request.url);
    const facadePath = "/api/founder/" + path.join("/");
    const tagDefinitionPath = isGlobalTagManagementNamespace(facadePath) || isGlobalTagManagementNamespace(url.pathname);
    const companion = companionPath(facadePath) || companionPath(url.pathname);
    if (companion || tagDefinitionPath) {
      // Defense in depth: decoded route params must match exact canonical ingress.
      if (env.APP_ENV !== "staging" || url.protocol !== "https:" || url.host !== GLOBAL_TAG_HO_HOST ||
          url.username || url.password || url.hash || request.headers.get("host")?.toLowerCase() !== GLOBAL_TAG_HO_HOST ||
          facadePath !== url.pathname || (companion ? !!url.search || !companionAllowed(url.host,url.pathname,request.method) : globalTagDefinitionHostDecision(url.host, url.pathname, request.method) !== "next")) {
        return json({ error: { code: "PLATFORM_NOT_FOUND" } }, 404);
      }
      if (request.method !== "GET" && (request.headers.get("origin") !== "https://" + GLOBAL_TAG_HO_HOST ||
          !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? ""))) {
        return json({ error: { code: "HO_REQUEST_DENIED" } }, 403);
      }
      if (!env.PINO_BO_CORE) return json({ error: { code: "HO_ACCESS_UNAVAILABLE" } }, 503);
      // Reuse native HO admission (cohort, password session and live Founder proof).
      await authorizeHoShell(request.headers, { ...env, PINO_BO_CORE: env.PINO_BO_CORE });
    }
    const contentType = request.headers.get("content-type") ?? "";
    let body: unknown = undefined;
    if (request.method !== "GET" && request.method !== "HEAD") {
      if (companion || isGlobalTagAssociationCommand(facadePath)) {
        const reader = request.body?.getReader();
        if (!reader) return json({ error: { code: "PLATFORM_INVALID_INPUT" } }, 400);
        const decoder = new TextDecoder();
        let bytes = 0;
        let raw = "";
        try {
          for (;;) {
            const chunk = await reader.read();
            if (chunk.done) break;
            bytes += chunk.value.byteLength;
            if (bytes > (companion ? 512_000 : 18000)) {
              await reader.cancel();
              return json({ error: { code: "PLATFORM_INVALID_INPUT" } }, 413);
            }
            raw += decoder.decode(chunk.value, { stream: true });
          }
          body = JSON.parse(raw + decoder.decode());
        } catch (error) {
          if (error instanceof SyntaxError) return json({ error: { code: "PLATFORM_INVALID_INPUT" } }, 400);
          throw error;
        } finally { reader.releaseLock(); }
      } else if (contentType.startsWith("multipart/form-data")) {
        const form = await request.formData();
        const file = form.get("file");
        if (!(file instanceof File)) return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "An image file is required" } }, 400);
        body = {
          bytes: await file.arrayBuffer(),
          mimeType: file.type,
          syllabusId: form.get("syllabusId"),
          role: form.get("role"),
          altText: form.get("altText"),
        };
      } else body = contentType.includes("application/json") ? await request.json() : undefined;
    }
    const corePath = `/${path.join("/")}`;
    // PAP-2855: preserve query semantics only for the Global Tag definition family.
    // Core remains the sole authority for pagination, invalid queries and authorization.
    const coreRequest = {
      method: request.method,
      path: tagDefinitionPath ? corePath + new URL(request.url).search : corePath,
      body,
      idempotencyKey: request.headers.get("idempotency-key") ?? undefined,
    };
    const credential = await teamCredential(request, env, (companion || tagDefinitionPath) ? "BO" : surface(request), keyResolver);
    if (credential.kind !== "password") throw new TeamAuthError(401, "Staff password session is required");
    const result = await callFounderCoreWithStaffPassword(env.PINO_CORE, coreRequest, credential.token);
    return json(result.body, result.status, { "x-request-id": result.requestId });
  } catch (error) {
    if (error instanceof BoShellGateError) return json({ error: { code: "HO_ACCESS_DENIED" } }, error.status);
    if (error instanceof TeamAuthError) return json({ error: { code: "IDENTITY_UNAUTHORIZED", message: error.message } }, error.status);
    console.error("Founder facade failure", error instanceof Error ? error.message : "unknown");
    return json({ error: { code: "PLATFORM_INTERNAL_ERROR", message: "An unexpected error occurred" } }, 500);
  }
}

function surface(request: Request): "BO" | "TOS" {
  const host = normalizeHostname(request.headers.get("host") ?? new URL(request.url).hostname);
  return host === BO_HOSTNAME ? "BO" : "TOS";
}

function json(body: unknown, status: number, headers: HeadersInit = {}): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}

