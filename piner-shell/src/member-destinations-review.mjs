// PAP-2457: consume the private Identity decision for the synthetic UI only.
import {parseRoute,routeFor} from "./adapter.mjs";

export async function readMemberDestinationsReview(request, env, memberChrome) {
  const denied = {allowed:false};
  try {
    const url = new URL(request.url);
    const route = parseRoute(url.pathname);
    if (env?.APP_ENV !== "staging" || env?.PINER_MEMBER_DESTINATIONS_REVIEW_ENABLED !== "true" ||
        memberChrome?.runtime !== true || route?.kind !== "member" || url.pathname !== routeFor(route.space,route.tab) ||
        url.origin !== "https://app.staging.pinohouse.art" || url.username || url.password ||
        !["GET","HEAD"].includes(request.method) ||
        ["cross-site","same-site"].includes(request.headers.get("sec-fetch-site"))) return denied;
    const binding = env.PINER_SYNTHETIC_REVIEW;
    if (typeof binding?.verifyMemberDestinations !== "function") return denied;
    const result = await binding.verifyMemberDestinations(request);
    if (result?.allowed !== true || result.program !== route.space ||
        Object.keys(result).length !== 2) return denied;
    return {allowed:true,program:route.space};
  } catch {
    return denied;
  }
}
