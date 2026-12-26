import app from "./.open-next/worker.js"
export * from "./.open-next/worker.js"
import {handleHoStagingRequest} from "./lib/ho-worker-routing.ts"
import {handleHoProductionWorkerRequest, preserveProductionAssetFirst} from "./lib/ho-production-worker-routing.ts"

// PAP-3044. Separate candidate only. No live configuration references this module.
const deny = () => new Response("Not Found", {status:404, headers:{"cache-control":"no-store"}})
const hosts = {
  staging: ["bo.staging.pinohouse.art","tos.staging.pinohouse.art","join.staging.pinohouse.art","ho.staging.pinohouse.art","pino-team-os-staging.minhtri-van42.workers.dev"],
  production: ["bo.pinohouse.art","tos.pinohouse.art","join.pinohouse.art"]
}

export default {
  ...app,
  fetch(request, env, ctx) {
    const url = new URL(request.url)
    const stage = env.APP_ENV === "staging"
    if (!stage && env.APP_ENV !== "production") return deny()
    if (env.CORE_PROFILE !== "pino-core-" + env.APP_ENV || env.RELEASE_PROFILE !== "team-" + env.APP_ENV ||
        url.protocol !== "https:" || url.username || url.password || url.hash ||
        !hosts[env.APP_ENV].includes(url.host) ||
        (request.headers.get("host") ?? url.host).toLowerCase() !== url.host ||
        typeof env.ASSETS?.fetch !== "function") return deny()
    const invoke = () => app.fetch(request, env, ctx)
    if (stage) {
      if (url.host === "bo.staging.pinohouse.art" && env.BO_UI_ONLY !== "enabled") return deny()
      if (env.HO_PRODUCTION_ADMISSION === "enabled" || env.HO_PRODUCTION_FOUNDER_USER_IDS) return deny()
      return handleHoStagingRequest(request, env, invoke)
    }
    if (/%(?:2f|5c|25)/i.test(url.pathname) || env.HO_PILOT_FOUNDER_USER_IDS || env.BO_UI_ONLY === "enabled" ||
        env.RELEASE_ADMISSION !== "enabled" || url.pathname.startsWith("/api/qa/")) return deny()
    if (env.HO_PRODUCTION_ADMISSION === "enabled" || env.HO_PRODUCTION_FOUNDER_USER_IDS ||
        /^\/ho(?:\/|$)|^\/api\/ho(?:\/|$)/i.test(url.pathname)) return deny()
    return handleHoProductionWorkerRequest(request, env, invoke,
      () => preserveProductionAssetFirst(request, env, invoke))
  }
}
