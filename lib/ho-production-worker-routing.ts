import {
  decideHoProductionIngress,
  HO_PRODUCTION_ORIGIN,
  type HoProductionAdmissionEnv,
} from "./ho-production-admission";

export interface HoProductionWorkerEnv extends HoProductionAdmissionEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/**
 * PAP-1017: first-rollout HO is evaluated before any asset or application dispatch.
 * The non-HO delegate must preserve the existing Production routing behavior.
 * This source contract alone does not attach a domain, change assets routing, or activate HO.
 */
export async function handleHoProductionWorkerRequest(
  request: Request,
  env: HoProductionWorkerEnv,
  application: () => Promise<Response>,
  legacyAssetFirst: () => Promise<Response>,
): Promise<Response> {
  switch (decideHoProductionIngress(request, env)) {
    case "deny":
      return new Response("Not Found", { status: 404, headers: { "cache-control": "no-store" } });
    case "redirect_centers":
      return new Response(null, { status: 307, headers: {
        location: HO_PRODUCTION_ORIGIN + "/ho/centers", "cache-control": "no-store",
      } });
    case "framework_static":
      return env.ASSETS.fetch(request);
    case "application":
      return application();
    case "not_targeted":
      return legacyAssetFirst();
  }
}
