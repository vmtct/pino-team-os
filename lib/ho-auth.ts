import { authorizeBoShell, BoShellGateError, type BoShellGateEnv } from "./bo-shell-gate";
import { callBoAccessCoreWithCredential } from "./bo-core";
import { teamCredentialFromHeaders, TeamAuthError } from "./team-auth";
import { HO_STAGING_HOSTNAME, normalizeHostname } from "./host-boundary";
import { hoProductionFounderCohort, hoProductionRouteAllowed, isHoProductionHost, type HoProductionAdmissionEnv } from "./ho-production-admission";

export interface HoEnv extends BoShellGateEnv, HoProductionAdmissionEnv {
  HO_PILOT_FOUNDER_USER_IDS?: string;
}

/** An environment cohort never replaces the canonical Core Founder proof. */
export async function authorizeHoShell(headers: Headers, env: HoEnv) {
  const host = headers.get("host") ?? "";
  let admitted: string[];

  if (isHoProductionHost(host)) {
    const productionCohort = hoProductionFounderCohort(host, env);
    if (!productionCohort) throw new BoShellGateError(404, "Not found");
    admitted = productionCohort;
  } else {
    if (env.APP_ENV !== "staging" || normalizeHostname(host) !== HO_STAGING_HOSTNAME) {
      throw new BoShellGateError(404, "Not found");
    }
    admitted = (env.HO_PILOT_FOUNDER_USER_IDS || "").split(",").map(id => id.trim()).filter(Boolean);
  }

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
  return isHoProductionHost(normalizeHostname(url.host)) || isHoProductionHost(normalizeHostname(host));
}

export async function authorizeHoProductionRead(
  request: Request,
  url: URL,
  env: HoEnv,
  pathname: "/api/bo/context" | "/api/bo/centers",
) {
  if (url.protocol !== "https:" || !isHoProductionHost(url.host) ||
      !isHoProductionHost(request.headers.get("host") ?? "") ||
      url.pathname !== pathname || url.search || !hoProductionRouteAllowed(pathname, request.method)) {
    throw new BoShellGateError(404, "Not found");
  }
  return authorizeHoShell(request.headers, env);
}
