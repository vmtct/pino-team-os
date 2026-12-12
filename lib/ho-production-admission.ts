import {M11_HO_DIARY_PAGE,m11HoDiaryPage,m11HoDiaryApi,m11HoDiaryRequest,targetsM11HoDiaryApi} from "./ho-m11-diary-contract";
import {M11_HO_TERMS_PAGE,m11HoTermsPage,m11HoTermsApi,m11HoTermsRequest,targetsM11HoTermsApi,M11_HO_TERM_WEEKS_PAGE,M11_HO_TERM_WEEKS_API,m11HoTermWeeksPage,targetsM11HoTermWeeksApi,m11HoTermWeeksRequest} from "./ho-m11-terms-contract";
import {m11HoLearningFeature,m11HoLearningPage,m11HoLearningApi,m11HoLearningRequest,targetsM11HoLearningApi} from "./ho-m11-learning-contract";
import {M11_HO_BILLS_PAGE,m11HoBillsPage,m11HoBillsApi,m11HoBillsRequest,targetsM11HoBillsApi} from "./ho-m11-bills-contract";
import { validateHoAuditQuery } from "./ho-access-guard";
import {planRequest,planActorHeader} from "../app/ho/billing/product-plans/product-plan-http-contract";
import {catalogPath,isPlanId} from "../app/ho/billing/product-plans/product-plan-native-contract";
import {M11_SPACE_PAGE,parseLiveSpaceQuery,targetsM11SpaceApi,m11SpaceRequest} from "./ho-learning-space-contract";
import {M11_HO_STAFF_PAGE,m11HoStaffPage,targetsM11HoStaffApi,m11HoStaffRequest} from "./ho-m11-staff-contract";
import {nativePath as productPlanPage,parseNativePlanQuery,nativePlanUrl} from "../app/ho/billing/product-plans/product-plan-navigation";

export const HO_PRODUCTION_HOSTNAME = "ho.pinohouse.art";

export interface HoProductionAdmissionEnv {
  APP_ENV?: string;
  HO_PRODUCTION_ADMISSION?: string;
  HO_PRODUCTION_FOUNDER_USER_IDS?: string;
  HO_PRODUCTION_ACCESS_READS?: string;
  HO_PRODUCTION_NATIVE_BE?: string;
  PAP2715_HO_PRODUCTION_COMPATIBILITY?: string;
  PAP2715_HO_PRODUCTION_FOUNDER_ID?: string;
  PAP2715_CORE_COMPATIBILITY_TREE?: string;
}

export function isHoProductionHost(host: string): boolean {
  return host.toLowerCase() === HO_PRODUCTION_HOSTNAME;
}

/** Recognize malformed aliases only to deny them; never treat them as admission. */
export function targetsHoProductionHost(host: string): boolean {
  return host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "") === HO_PRODUCTION_HOSTNAME;
}

export function hoProductionFounderCohort(
  host: string,
  env: HoProductionAdmissionEnv,
): string[] | null {
  if (!isHoProductionHost(host) || env.APP_ENV !== "production" || env.HO_PRODUCTION_ADMISSION !== "enabled") {
    return null;
  }

  const ids = (env.HO_PRODUCTION_FOUNDER_USER_IDS ?? "").split(",").map(id => id.trim()).filter(Boolean);
  return ids.length > 0 ? ids : null;
}

// First rollout contract for the separately reviewed ingress. Business-data writes
// stay out of this allowlist. Session endpoints use the existing Staff flow.
const readPages = new Set(["/", "/ho", "/ho/centers", "/staff-login", "/staff-password/change"]);
const readApis = new Set(["/api/staff-auth/status", "/api/bo/context", "/api/bo/centers"]);
const sessionCommands = new Set(["/api/staff-auth/login", "/api/staff-auth/logout", "/api/staff-auth/change-password"]);

const accessReadPages = new Set(["/ho/system/users", "/ho/system/roles", "/ho/system/audit"]);
const accessReadApis = new Set(["/api/bo/access/users", "/api/bo/access/roles", "/api/bo/access/permissions", "/api/bo/access/audit"]);
const roleRecordPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function isHoProductionAccessReadApi(pathname: string): boolean {
  return accessReadApis.has(pathname) ||
    (pathname.startsWith("/api/bo/access/roles/") && roleRecordPattern.test(pathname.slice("/api/bo/access/roles/".length)));
}
/** Optional read wave; never an ACL grant. Default off. */
export function hoProductionAccessReadsEnabled(env: HoProductionAdmissionEnv): boolean {
  return env.APP_ENV === "production" && env.HO_PRODUCTION_ADMISSION === "enabled" &&
    env.HO_PRODUCTION_ACCESS_READS === "users-roles-audit-read-v1";
}
export function hoProductionNativeBeEnabled(env:HoProductionAdmissionEnv):boolean {
  return env.APP_ENV === "production" && env.HO_PRODUCTION_ADMISSION === "enabled" && env.HO_PRODUCTION_NATIVE_BE === "m11-native-be-v1";
}
/** PAP-2715: exact reviewed Core compatibility candidate, default off. Release configuration is not identity proof. */
export function m11HoCoreCompatibilityFounder(env:HoProductionAdmissionEnv):string|null {
  const founder=env.PAP2715_HO_PRODUCTION_FOUNDER_ID;
  return hoProductionNativeBeEnabled(env)&&env.PAP2715_HO_PRODUCTION_COMPATIBILITY==="pap2715-v1"&&env.PAP2715_CORE_COMPATIBILITY_TREE==="861bb50f1b5385da2658549da1801cfb7aecfbd6"&&isPlanId(founder)&&env.HO_PRODUCTION_FOUNDER_USER_IDS===founder?founder:null;
}
export function isHoProductionContentPage(path: string, accessReads = false, nativeBe = false): boolean {
  return path === "/ho" || path === "/ho/centers" || (accessReads && accessReadPages.has(path)) || (nativeBe && (path === productPlanPage||path===M11_SPACE_PAGE||path===M11_HO_STAFF_PAGE||path===M11_HO_BILLS_PAGE||path===M11_HO_TERMS_PAGE||path===M11_HO_TERM_WEEKS_PAGE||path===M11_HO_DIARY_PAGE||m11HoLearningFeature(path)!==null));
}
export function hoProductionRouteAllowed(pathname: string, method: string, accessReads = false, nativeBe = false): boolean {
  if(nativeBe&&(pathname===M11_HO_DIARY_PAGE&&["GET","HEAD"].includes(method)||m11HoDiaryApi(new URL(pathname,HO_PRODUCTION_ORIGIN),method)))return true;
  if(nativeBe&&((pathname===M11_HO_TERM_WEEKS_PAGE&&["GET","HEAD"].includes(method))||(pathname===M11_HO_TERM_WEEKS_API&&method==="GET")))return true;
  if(nativeBe&&((pathname===M11_HO_TERMS_PAGE&&["GET","HEAD"].includes(method))||m11HoTermsApi(pathname,method)))return true;
  if(nativeBe&&(m11HoLearningFeature(pathname)!==null&&["GET","HEAD"].includes(method)||m11HoLearningApi(new URL(pathname,HO_PRODUCTION_ORIGIN),method)))return true;
  if(nativeBe&&((pathname===M11_HO_BILLS_PAGE&&["GET","HEAD"].includes(method))||m11HoBillsApi(pathname,method)))return true;
  if(nativeBe && (pathname===productPlanPage||pathname===M11_SPACE_PAGE||pathname===M11_HO_STAFF_PAGE) && (method==="GET"||method==="HEAD"))return true;
  if (method === "GET") return readPages.has(pathname) || readApis.has(pathname) ||
    (accessReads && (accessReadPages.has(pathname) || isHoProductionAccessReadApi(pathname)));
  if (method === "HEAD") return readPages.has(pathname) || (accessReads && accessReadPages.has(pathname));
  return method === "POST" && sessionCommands.has(pathname);
}

export const HO_PRODUCTION_ORIGIN = "https://" + HO_PRODUCTION_HOSTNAME;
const centerRecordPattern = /^[A-Za-z0-9_-]{1,100}$/;

/** Same-origin, exact Centers continuation. This is navigation, never authorization. */
export function safeHoProductionReturnTo(raw: string | null | undefined, accessReads = false, nativeBe = false): string | null {
  if (!raw || raw.length > 512 || !raw.startsWith("/") || raw.startsWith("//") || /[\\\x00-\x20\x7f#]/.test(raw)) return null;
  const path = raw.split("?")[0];
  if (!isHoProductionContentPage(path, accessReads, nativeBe)) return null;
  try {
    const parsed = new URL(raw, HO_PRODUCTION_ORIGIN);
    if (parsed.origin !== HO_PRODUCTION_ORIGIN || parsed.pathname !== path || parsed.hash) return null;
    if(nativeBe&&path===M11_HO_DIARY_PAGE){const state=m11HoDiaryPage(parsed.searchParams);return state?path+(state.record?"?record="+encodeURIComponent(state.record):""):null;}
    if(nativeBe&&path===M11_HO_TERM_WEEKS_PAGE){const state=m11HoTermWeeksPage(parsed.searchParams);return state?path+(state.record?"?record="+encodeURIComponent(state.record):""):null;}
    if(nativeBe&&path===M11_HO_TERMS_PAGE){const state=m11HoTermsPage(parsed.searchParams);return state?path+(state.record?"?record="+encodeURIComponent(state.record):""):null;}
    if(nativeBe&&m11HoLearningFeature(path)){const state=m11HoLearningPage(path,parsed.searchParams);return state?path+(state.record?"?record="+encodeURIComponent(state.record):""):null;}
    if(nativeBe&&path===M11_HO_BILLS_PAGE){const state=m11HoBillsPage(parsed.searchParams);return state?path+(state.record?"?record="+encodeURIComponent(state.record):""):null;}
    if(nativeBe&&path===M11_HO_STAFF_PAGE){const state=m11HoStaffPage(parsed.searchParams);return state?path+(state.record?"?record="+state.record:""):null;}
    if(nativeBe&&path===M11_SPACE_PAGE){if([...parsed.searchParams.keys()].some(k=>k!=="record"))return null;const q=parseLiveSpaceQuery(parsed.searchParams);return q?path+(q.record?"?record="+q.record:""):null;}
    if(nativeBe && path===productPlanPage){
      const state=parseNativePlanQuery(parsed.searchParams);
      return state?nativePlanUrl(state.record,state.tab):null;
    }
    const entries = [...parsed.searchParams.entries()];
    if (entries.length === 0) return path;
    const roles = accessReads && path === "/ho/system/roles";
    if ((path !== "/ho/centers" && !(accessReads && path === "/ho/system/users") && !roles) ||
        entries.length !== 1 || entries[0]![0] !== "record" ||
        !(roles ? roleRecordPattern : centerRecordPattern).test(entries[0]![1])) return null;
    return path + "?record=" + encodeURIComponent(entries[0]![1]);
  } catch { return null; }
}

export function hoProductionReturnFromSearch(search: string): string | null {
  const values = new URLSearchParams(search).getAll("returnTo");
  // Navigation syntax only. Worker and render gate independently check the enabled wave.
  return values.length === 1 ? safeHoProductionReturnTo(values[0], true, true) : null;
}

export function hoProductionAuthContinuation(path: "/staff-login" | "/staff-password/change", search: string): string {
  const ret = hoProductionReturnFromSearch(search);
  return ret ? path + "?" + new URLSearchParams({returnTo:ret}).toString() : path;
}

export function isHoProductionCentersRead(path: string, method: string): boolean {
  return method === "GET" && (path === "/api/bo/context" || path === "/api/bo/centers");
}

export type HoProductionIngressDecision = "not_targeted" | "deny" | "redirect_centers" | "application" | "framework_static";

/** Pure ingress contract. The trusted Worker/middleware will supply env; the
 * authenticated layout and BFF still independently enforce canonical Founder proof.
 * No activation is performed here. Never send protected HO CSS through ASSETS. */
export function decideHoProductionIngress(request: Request, env: HoProductionAdmissionEnv): HoProductionIngressDecision {
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? "";
  if (!targetsHoProductionHost(host) && !targetsHoProductionHost(url.host)) return "not_targeted";
  if (url.origin !== HO_PRODUCTION_ORIGIN || !isHoProductionHost(host) || url.username || url.password || url.hash || !hoProductionFounderCohort(host, env)) return "deny";
  const { pathname } = url;
  const method = request.method;
  const read = method === "GET" || method === "HEAD";
  if (read && pathname.startsWith("/_next/static/")) {
    const segments = pathname.slice("/_next/static/".length).split("/");
    return !url.search && segments.length >= 2 && segments.every(part => /^[A-Za-z0-9._-]+$/.test(part) && part !== "." && part !== "..") ? "framework_static" : "deny";
  }
  if (read && pathname === "/bo-skeleton/ho-scoped.css") return url.search ? "deny" : "application";
  const accessReads = hoProductionAccessReadsEnabled(env);
  const nativeBe = hoProductionNativeBeEnabled(env);
  if(targetsM11HoDiaryApi(pathname))return nativeBe&&m11HoDiaryRequest(request)?"application":"deny";
  if(targetsM11HoTermWeeksApi(pathname))return nativeBe&&m11HoTermWeeksRequest(request)?"application":"deny";
  if(targetsM11HoTermsApi(pathname))return nativeBe&&m11HoTermsRequest(request)?"application":"deny";
  if(targetsM11HoLearningApi(pathname))return nativeBe&&m11HoLearningRequest(request)?"application":"deny";
  if(targetsM11HoBillsApi(pathname))return nativeBe&&m11HoBillsRequest(request)?"application":"deny";
  if(targetsM11HoStaffApi(pathname)){const founder=m11HoCoreCompatibilityFounder(env);return founder&&m11HoStaffRequest(request,founder)?"application":"deny";}
  if(targetsM11SpaceApi(pathname)){const founder=m11HoCoreCompatibilityFounder(env);return founder&&m11SpaceRequest(request,founder)?"application":"deny";}
  // PAP-2715: no Product Plan aperture until exact compatibility configuration is independently admitted.
  let planPath=pathname;try{planPath=decodeURIComponent(planPath)}catch{}
  planPath=planPath.toLowerCase();
  if(planPath===catalogPath||planPath.startsWith(catalogPath+"/")){
    const founder=m11HoCoreCompatibilityFounder(env),h=request.headers;
    return founder&&h.get(planActorHeader)===founder&&planRequest(pathname+url.search,method)&&!h.has("next-action")&&!h.has("x-pino-staging-core-version")&&(!h.has("sec-fetch-site")||h.get("sec-fetch-site")==="same-origin")&&(!h.has("origin")||h.get("origin")===url.origin)&&(method==="GET"||h.get("origin")===url.origin&&h.get("content-type")?.split(";")[0].trim()==="application/json")?"application":"deny";
  }
  if (!hoProductionRouteAllowed(pathname, method, accessReads, nativeBe)) return "deny";
  if (method === "POST") return !url.search && request.headers.get("origin") === HO_PRODUCTION_ORIGIN ? "application" : "deny";
  if (readApis.has(pathname)) return url.search ? "deny" : "application";
  if (accessReads && isHoProductionAccessReadApi(pathname)) {
    if (pathname !== "/api/bo/access/audit") return url.search ? "deny" : "application";
    try { validateHoAuditQuery(url.searchParams); return "application"; } catch { return "deny"; }
  }
  const params = new URLSearchParams(url.searchParams);
  if (params.has("_rsc")) {
    const keys = params.getAll("_rsc");
    if (request.headers.get("rsc") !== "1" || keys.length !== 1 || !/^[A-Za-z0-9_-]{1,128}$/.test(keys[0]!)) return "deny";
    params.delete("_rsc");
  }
  if (pathname === "/") return params.size === 0 ? "redirect_centers" : "deny";
  if (isHoProductionContentPage(pathname, accessReads, nativeBe)) {
    const continuation = pathname + (params.size ? "?" + params.toString() : "");
    return safeHoProductionReturnTo(continuation, accessReads, nativeBe) ? "application" : "deny";
  }
  if (params.size === 0) return "application";
  return params.size === 1 && params.has("returnTo") && safeHoProductionReturnTo(params.get("returnTo"), accessReads, nativeBe) ? "application" : "deny";
}
