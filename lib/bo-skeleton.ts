import { authorizeHoShell, authorizeHoProductionShell, type HoEnv } from "./ho-auth";
import { HO_STAGING_HOSTNAME } from "./host-boundary";
import { decideHoProductionIngress, type HoProductionAdmissionEnv } from "./ho-production-admission";
import { authorizeBoShell, BoShellGateError, type BoShellGateEnv } from "./bo-shell-gate";
import { BO_SKELETON_HOST, isBoStagingHost } from "./bo-skeleton-routing";
export { BO_SKELETON_HOST } from "./bo-skeleton-routing";
export interface BoSkeletonEnv extends BoShellGateEnv, HoProductionAdmissionEnv {
  HO_PILOT_FOUNDER_USER_IDS?: string;
  APP_ENV?: string;
  BO_UI_ONLY?: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
}
export const BO_AUTHORITY_PREFIX = "/bo-authority-source/";
export const HO_AUTHORITY_STYLES = ["ho-scoped.css"] as const;
export const BO_AUTHORITY_STYLES = ["styles.css"] as const;
export const HO_AUTHORITY_ASSETS = new Set<string>(HO_AUTHORITY_STYLES);
export const BO_AUTHORITY_ASSETS = new Set<string>(BO_AUTHORITY_STYLES);
export function boSkeletonEnabled(env: Pick<BoSkeletonEnv, "APP_ENV" | "BO_UI_ONLY">, host: string) {
  return env.APP_ENV === "staging" && env.BO_UI_ONLY === "enabled" && isBoStagingHost(host);
}
/** PAP-1598: Production opts into presentation only. The staging data switch
 * remains staging-only; matching environment and exact host are both required. */
export function boAuthorityStylesEnabled(env: Pick<BoSkeletonEnv, "APP_ENV" | "BO_UI_ONLY">, host: string) {
  return boSkeletonEnabled(env, host) || ((env.APP_ENV === undefined || env.APP_ENV === "production") && host === "bo.pinohouse.art");
}
/** Historical controller path now serves only authenticated surface-specific stylesheets.
 * /bo is rendered by React; prototype HTML/JS and the monkey-patch bridge never execute. */
export async function serveBoSkeleton(request: Request, env: BoSkeletonEnv, asset: string): Promise<Response> {
  const url = new URL(request.url), headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };
  const productionDecision = decideHoProductionIngress(request, env);
  const productionHo = productionDecision === "application" && url.pathname === "/bo-skeleton/ho-scoped.css" && asset === "ho-scoped.css";
  if (productionDecision !== "not_targeted" && !productionHo) return new Response("Not Found", { status: 404, headers });
  const ho = productionHo || (url.hostname === HO_STAGING_HOSTNAME && env.APP_ENV === "staging");
  if ((!ho && !boAuthorityStylesEnabled(env, url.hostname)) || !(ho ? HO_AUTHORITY_ASSETS : BO_AUTHORITY_ASSETS).has(asset)) return new Response("Not Found", { status: 404, headers });
  try {
    if (productionHo) await authorizeHoProductionShell(request.headers, env);
    else if (ho) await authorizeHoShell(request.headers, env as HoEnv);
    else await authorizeBoShell(request.headers, env);
  }
  catch (error) {
    return new Response(error instanceof BoShellGateError ? "BO access denied" : "BO authorization unavailable", { status: error instanceof BoShellGateError ? error.status : 503, headers });
  }
  const response = await env.ASSETS.fetch(new Request(new URL((ho ? "/ho-authority-source/ho-scoped.css" : BO_AUTHORITY_PREFIX + "bo-scoped.css"), url.origin)));
  if (!response.ok) return new Response("Authority asset unavailable", { status: 503, headers });
  return new Response(response.body, { headers: { ...headers, "content-type": "text/css; charset=utf-8" } });
}
