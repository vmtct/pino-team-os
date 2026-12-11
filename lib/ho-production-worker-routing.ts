import {
  decideHoProductionIngress,
  HO_PRODUCTION_ORIGIN,
  type HoProductionAdmissionEnv,
} from "./ho-production-admission";

import { isBoM11RetiredUiPath } from "./team-m11-product-scope";
import {decideM11ShellRequest,type M11ShellEnv} from "./team-m11-shell-admission";
import { boProductionNativeReadEntryDenial, type BoProductionNativeReadEnv } from "./bo-production-native-read";

export interface HoProductionWorkerEnv extends HoProductionAdmissionEnv, BoProductionNativeReadEnv, M11ShellEnv {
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
    case "not_targeted": {
      const url = new URL(request.url);
      if (url.hostname === "bo.pinohouse.art" && isBoM11RetiredUiPath(url.pathname))
        return new Response("Not Found", { status: 404, headers: { "cache-control": "no-store" } });
      const shell=decideM11ShellRequest(request,env);
      if(shell.kind==="deny")return new Response(null,{status:404,headers:{"cache-control":"no-store"}});
      if(shell.kind==="redirect")return new Response(null,{status:307,headers:{location:new URL(shell.path,request.url).href,"cache-control":"no-store"}});
      if(shell.kind==="bo"||shell.kind==="tos"||shell.kind==="bo-native"||(shell.kind==="bo-native-api"||shell.kind==="tos-native-api"))return application();
      return boProductionNativeReadEntryDenial(request, env) ?? legacyAssetFirst();
    }
  }
}

/** Restore the existing default asset-first behavior on non-HO hosts.
 * The Production asset configuration must retain not_found_handling=none.
 * Preserve even redirects and non-GET 405 responses. Clone so a miss cannot
 * consume the application's request body. Never turn asset errors into a grant.
 */
export async function preserveProductionAssetFirst(
  request: Request,
  env: HoProductionWorkerEnv,
  application: () => Promise<Response>,
): Promise<Response> {
  const asset = await env.ASSETS.fetch(request.clone());
  if (asset.status !== 404) return asset;
  return application();
}
