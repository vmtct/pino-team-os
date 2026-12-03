import { BO_STAGING_HOSTNAME, HO_STAGING_HOSTNAME, decideHostBoundary, normalizeHostname } from "./host-boundary";
import {authorizeStaffRegistrationStage,staffRegistrationStageEnabled,STAFF_REGISTRATION_STAGE_PATH,type StaffRegistrationStageEnv} from "./staff-registration-stage-admission.server";
export interface HoStagingAssetsEnv extends StaffRegistrationStageEnv { ASSETS: { fetch(request: Request): Promise<Response> } }
/** OpenNext needs an explicit static handoff when every request runs Worker-first.
 * Apply the exact host/method policy BEFORE ASSETS; never expose source artifacts.
 */
export async function handleHoStagingRequest(request: Request, env: HoStagingAssetsEnv, application: () => Promise<Response>): Promise<Response> {
  const url = new URL(request.url);
  const hostname = normalizeHostname(request.headers.get("host") || url.hostname);
  // PAP-1050: The Worker host policy runs BEFORE Next middleware. Normalize this
  // legacy deep link here, without admitting any standalone Subscription UI.
  // The canonical /bo page still applies the ordinary staff login and Core ACL.
  if (hostname === BO_STAGING_HOSTNAME && (request.method === "GET" || request.method === "HEAD") &&
      (url.pathname === "/bo/subscriptions" || url.pathname === "/bo/subscriptions/")) {
    const canonical = new URL(url);
    canonical.pathname = "/bo";
    canonical.searchParams.set("module", "subscriptions");
    return new Response(null, { status: 307, headers: { location: canonical.href, "cache-control": "no-store" } });
  }
  const decision = decideHostBoundary(request.headers.get("host") || url.hostname, url.pathname, request.method);
  const denied = () => new Response("Not Found", { status: 404, headers: { "cache-control": "no-store" } });
  if (decision.action === "not_found") return denied();
  if (decision.action === "redirect") return new Response(null, { status: 307, headers: { location: new URL(decision.pathname, url.origin).href, "cache-control": "no-store" } });
  // PAP-2490: no user-selected fixture flag, no public intake API, no pre-auth render.
  if(hostname===HO_STAGING_HOSTNAME&&url.pathname===STAFF_REGISTRATION_STAGE_PATH){
    if(url.origin!=="https://"+HO_STAGING_HOSTNAME||url.search||!staffRegistrationStageEnabled(env,hostname))return denied();
    const incoming=new Headers(request.headers);
    if(!incoming.has("host"))incoming.set("host",url.hostname);
    try{await authorizeStaffRegistrationStage(incoming,env);}catch{return new Response("Forbidden",{status:403,headers:{"cache-control":"no-store"}});}
    const response=await application(),headers=new Headers(response.headers);
    // PAP-2550: prevent edge analytics HTML injection on the authenticated synthetic review only.
    headers.set("cache-control","no-store, no-transform");headers.set("x-robots-tag","noindex, nofollow");
    headers.append("content-security-policy","form-action 'none'; frame-ancestors 'none'; base-uri 'self'; script-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'");
    return new Response(request.method==="HEAD"?null:response.body,{status:response.status,statusText:response.statusText,headers});
  }
  const frameworkStatic = url.pathname.startsWith("/_next/static/");
  if (frameworkStatic && /[%\\]/.test(url.pathname)) return denied();
  const publicAsset = ["/team-legacy-global.css", "/bo-legacy-foundation.css", "/pap659-build-provenance.json", "/BUILD_ID", "/favicon.ico"].includes(url.pathname);
  if ((request.method === "GET" || request.method === "HEAD") && (frameworkStatic || publicAsset)) return env.ASSETS.fetch(request);
  return application();
}
