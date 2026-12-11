import { authorizeBoShell, BoShellGateError, type BoShellGateEnv } from "./bo-shell-gate";
import { callBoAccessCoreWithCredential } from "./bo-core";
import { teamCredentialFromHeaders, TeamAuthError } from "./team-auth";
import { HO_STAGING_HOSTNAME, normalizeHostname } from "./host-boundary";
import { decideHoProductionIngress, hoProductionFounderCohort, targetsHoProductionHost, isHoProductionAccessReadApi, type HoProductionAdmissionEnv } from "./ho-production-admission";

export interface HoEnv extends BoShellGateEnv, HoProductionAdmissionEnv {
  HO_PILOT_FOUNDER_USER_IDS?: string;
}

/** Existing HO module callers remain Staging-only. No generic Production grant. */
export async function authorizeHoShell(headers: Headers, env: HoEnv) {
  if (env.APP_ENV !== "staging" || normalizeHostname(headers.get("host") ?? "") !== HO_STAGING_HOSTNAME) {
    throw new BoShellGateError(404, "Not found");
  }
  const admitted = (env.HO_PILOT_FOUNDER_USER_IDS || "").split(",").map(id => id.trim()).filter(Boolean);
  return authorizeFounder(headers, env, admitted);
}

/** Explicit first-rollout call sites only: guarded Centers render/read, CSS and
 * canonical session facade. Cohort never substitutes for live Core proof. */
export async function authorizeHoProductionShell(headers: Headers, env: HoEnv) {
  const admitted = hoProductionFounderCohort(headers.get("host") ?? "", env);
  if (!admitted) throw new BoShellGateError(404, "Not found");
  return authorizeFounder(headers, env, admitted);
}

async function authorizeFounder(headers: Headers, env: HoEnv, admitted: string[]) {
  const context = await authorizeBoShell(headers, env);
  if (!admitted.includes(context.userId)) throw new BoShellGateError(403, "Head Office access denied");
  let credential;
  try { credential = await teamCredentialFromHeaders(headers, env, "BO"); }
  catch (error) {
    if (error instanceof TeamAuthError) throw new BoShellGateError(error.status, "HO authorization denied");
    throw new BoShellGateError(503, "HO authorization unavailable");
  }
  let proof;
  try { proof = await callBoAccessCoreWithCredential(env.PINO_BO_CORE, {method:"GET",path:"ho/admission"}, credential); }
  catch { throw new BoShellGateError(503, "HO authorization unavailable"); }
  const provenFounder = (proof.body as {data?: {admitted?: unknown}} | null)?.data?.admitted === true;
  if (proof.status !== 200 || !provenFounder) {
    throw new BoShellGateError(proof.status === 401 ? 401 : proof.status === 403 || proof.status === 200 ? 403 : 503, "HO authorization denied");
  }
  // Individual HO data and media actions still require their explicit Core permissions.
  return context;
}

/** Conservatively recognize aliases here so they cannot fall through to BO.
 * Authorization below still requires the exact HTTPS origin and Host header. */
export function targetsHoProduction(request: Request, url: URL): boolean {
  const host = request.headers.get("host") ?? "";
  return targetsHoProductionHost(url.host) || targetsHoProductionHost(host);
}

export async function authorizeHoProductionRead(
  request: Request,
  url: URL,
  env: HoEnv,
  pathname: string,
) {
  if ((pathname !== "/api/bo/context" && pathname !== "/api/bo/centers" && !isHoProductionAccessReadApi(pathname)) ||
      decideHoProductionIngress(request, env) !== "application" || url.pathname !== pathname || request.method !== "GET") {
    throw new BoShellGateError(404, "Not found");
  }
  return authorizeHoProductionShell(request.headers, env);
}
