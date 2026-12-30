import { companionPath, companionAllowed } from "./companion-v2-contract";
import {gardenPath,gardenRoute} from "./ho-garden-contract";
import {globalTagDefinitionHostDecision} from "./global-tag-host-contract";
import {matchStaffRegistrationEvidencePath} from "./staff-registration-evidence-path";
import {matchStaffCurrentProfilePath} from "./staff-current-profile-path";
import {matchStaffContactCorrectionPath} from "./staff-current-contact-correction";
import {matchStaffPersonCorrectionPath} from "./staff-current-person-correction";
import {matchStaffBankPath} from "./staff-current-bank-contract";
import {HO_LEARNING_SPACE_API,learningSpaceRoute} from "./ho-learning-space-contract";
import {planRequest} from "../app/shared/billing/product-plans/product-plan-http-contract";
import {catalogPath} from "../app/shared/billing/product-plans/product-plan-native-contract";
import {guestHostDecision} from "./bo-mytime-guest-host-contract";
import {leadHouseholdHostDecision} from "./bo-lead-household-route";
import {workshopHostDecision} from "./mytime-workshop-host-contract";
import {postDraftHostDecision} from "./bo-post-draft-host-contract";
import {editorialHostDecision} from "./ho-editorial-route-contract";
import {boPlsWishHostDecision} from "./bo-pls-wish-host-contract";
import {openingEvidenceHostDecision} from "./opening-evidence-host-contract";
import {checklistRuntimeHostDecision} from "./checklist-runtime-ingress";
import {isNativePayrollNamespace,nativePayrollModule,isNativePayrollApi} from "./bo-native-payroll-route";
import {matchesProductPayrollAdjustmentPath} from "./bo-payroll-adjustment-host-contract";
import {isHoTvReadRequest} from "./ho-tv-read-contract";
import {isHoTvAdsRequest} from "./ho-tv-ads-contract";
import {isHoTvVisibilityRequest} from "./ho-tv-visibility-contract";
import {billMethodAllowed} from "./bo-bills-paths";
import {billTableCenter,billTableRoot} from "./bo-bill-table-contract";
import {issuedBillRoot,subscriptionBillsRoot,issuedBillTarget} from "./bo-issued-bill-contract";
import {tosV4StagingHost} from "./tos-v4-staging-host";
import {studentHouseIngress,isStudentHouseStagePage} from "./pap2768-student-house-stage-ingress";
import {resolveTosVNextStaticPath,resolveTosClassroomOpeningPath} from "./tos-vnext-pathnames";
function isScopedTosCanonicalPath(pathname:string):boolean{
 const route=resolveTosVNextStaticPath(pathname);
 return route?.app==="home"||route?.app==="shift"||route?.app==="classroom"||route?.app==="shift-lead"||resolveTosClassroomOpeningPath(pathname)!==null;
}
import {HO_BILLS_API,isHoBillsRequest} from "./ho-bills-contract";
import { HO_PAGE_PATHS, HO_HOME_PATH } from "./ho-routes";
import { targetsHoProductionHost } from "./ho-production-admission";
import { GLOBAL_TERMS_API, isGlobalTermsRequest } from "./ho-global-terms-contract";
export const HO_STAGING_HOSTNAME = "ho.staging.pinohouse.art";
export const TOS_HOSTNAME = "tos.pinohouse.art";
export const BO_HOSTNAME = "bo.pinohouse.art";
export const TOS_STAGING_HOSTNAME = "tos.staging.pinohouse.art";
export const BO_STAGING_HOSTNAME = "bo.staging.pinohouse.art";
export function isBoHostname(host: string): boolean {
  const normalized = normalizeHostname(host);
  return normalized === BO_HOSTNAME || normalized === BO_STAGING_HOSTNAME;
}
export const STAFF_REGISTRATION_HOSTNAME = "join.pinohouse.art";
export const RETIRED_TEAM_HOSTNAME = "team.pinohouse.art";

export type HostBoundaryDecision =
  | { action: "next" }
  | { action: "redirect"; pathname: "/bo" | "/ho" | "/tos-v4" | typeof HO_HOME_PATH }
  | { action: "not_found" };

export function decideHostBoundary(host: string, pathname: string, method = "GET", billingRead = false): HostBoundaryDecision {
  const hostname = normalizeHostname(host);
  if (companionPath(pathname)) return {action:companionAllowed(host,pathname,method)?"next":"not_found"};
  const globalTag = globalTagDefinitionHostDecision(host, pathname, method);
  if (globalTag) return { action: globalTag };
  const studentHouse=studentHouseIngress(hostname,pathname,method);
  if(studentHouse)return {action:studentHouse};
  // PAP-1017: an unmounted HO Production host must never use the generic BO fallback.
  // Keep this deny until the independently reviewed exact request gate is wired.
  if (targetsHoProductionHost(host)) return { action: "not_found" };
  if (/^\/api\/bo\/workforce\/staff-records\/[^/]*\/current-bank-(?:profile|correction)(?:\/|$)/i.test(pathname)) {
    const bank=matchStaffBankPath(pathname.slice("/api/bo/".length));
    return {action: hostname===BO_STAGING_HOSTNAME && bank && method===(bank.operation==="read"?"GET":"POST")?"next":"not_found"};
  }
  if (/^\/api\/bo\/workforce\/staff-records\/[^/]*\/current-contact-correction(?:\/|$)/i.test(pathname)) {
    return { action: hostname === BO_STAGING_HOSTNAME && method === "POST" && matchStaffContactCorrectionPath(pathname.slice("/api/bo/".length)) ? "next" : "not_found" };
  }
  if (/^\/api\/bo\/workforce\/staff-records\/[^/]*\/current-person-correction(?:\/|$)/i.test(pathname)) {
    return { action: hostname === BO_STAGING_HOSTNAME && method === "POST" && matchStaffPersonCorrectionPath(pathname.slice("/api/bo/".length)) ? "next" : "not_found" };
  }
  if (pathname.startsWith("/api/bo/") && (matchStaffRegistrationEvidencePath(pathname.slice("/api/bo/".length)) || matchStaffCurrentProfilePath(pathname.slice("/api/bo/".length)))) {
    return { action: hostname === BO_STAGING_HOSTNAME && method === "GET" ? "next" : "not_found" };
  }
  // PAP-2524: only the dedicated, authenticated lesson-mapping field on BO Staging.
  // The route and Core retain exact QA fixture, actor, Center, root, CAS and audit checks.
  if (/^\/api\/bo\/learning\/missions\/[^/]*\/lesson-source(?:\/|$)/i.test(pathname)) {
    const exact = /^\/api\/bo\/learning\/missions\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/lesson-source$/.test(pathname);
    return { action: hostname === BO_STAGING_HOSTNAME && exact && (method === "GET" || method === "PATCH") ? "next" : "not_found" };
  }
  // PAP-2489 exact Checklist ingress; facade independently checks runtime, actor and scope.
  const checklist = checklistRuntimeHostDecision(hostname, pathname, method);
  if(checklist)return {action:checklist};
  // PAP-2450: exact static TOS navigation only, before Worker/Next routing.
  // The existing session gate and server/Core authorization still apply.
  if (isPathWithin(pathname, "/tos")) {
    return tosV4StagingHost(hostname) && (method === "GET" || method === "HEAD") &&
      isScopedTosCanonicalPath(pathname) ? { action: "next" } : { action: "not_found" };
  }
  // PAP-2404: exact private Editorial namespace, HO Staging only.
  const editorial = editorialHostDecision(hostname,HO_STAGING_HOSTNAME,pathname,method);
  if(editorial)return {action:editorial};
  // PAP-2365: exact HO Product Plan API, no other host or verb.
  if(pathname.toLowerCase()===catalogPath||pathname.toLowerCase().startsWith(catalogPath+"/"))return {action:hostname===HO_STAGING_HOSTNAME&&planRequest(pathname,method)?"next":"not_found"};
  // PAP-2358: exact native Staff directory ingress, HO Staging read only.
  const staffDirectoryBase="/api/ho/staff/directory";
  const staffDirectoryPath=pathname.toLowerCase();
  if(staffDirectoryPath===staffDirectoryBase||staffDirectoryPath.startsWith(staffDirectoryBase+"/")){
    const id=pathname.slice(staffDirectoryBase.length+1);
    const exact=pathname===staffDirectoryBase||(pathname.startsWith(staffDirectoryBase+"/")&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id));
    return {action:hostname===HO_STAGING_HOSTNAME&&method==="GET"&&exact?"next":"not_found"};
  }
  // PAP-2358: exact Staff creation and historical receipt namespace, HO Staging POST only.
  const staffCreateBase="/api/ho/staff/create";
  if(pathname.toLowerCase()===staffCreateBase||pathname.toLowerCase().startsWith(staffCreateBase+"/")){
    return {action:hostname===HO_STAGING_HOSTNAME&&method==="POST"&&
      (pathname===staffCreateBase||pathname===staffCreateBase+"/receipt")?"next":"not_found"};
  }
  // PAP-2180: exact Person namespace, staging HO read only.
  const personPage="/ho/system/people",personApi="/api/ho/identity/persons",personPath=pathname.toLowerCase();
  if([personPage,personApi,"/api/bo/identity/persons","/api/tos/identity/persons","/bo/system/people","/tos/system/people"].some(p=>personPath===p||personPath.startsWith(p+"/"))){
    const read=pathname===personApi||pathname===personApi+"/unlinked-counts"||/^\/api\/ho\/identity\/persons\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(pathname);
    return {action:hostname===HO_STAGING_HOSTNAME&&(pathname===personPage&&(method==="GET"||method==="HEAD")||read&&method==="GET")?"next":"not_found"};
  }
  // PAP-2371: exact private HO Learning Space methods only.
  if(pathname.toLowerCase()===HO_LEARNING_SPACE_API||pathname.toLowerCase().startsWith(HO_LEARNING_SPACE_API+"/"))return {action:hostname===HO_STAGING_HOSTNAME&&learningSpaceRoute(pathname,method)?"next":"not_found"};
  const leadHousehold = leadHouseholdHostDecision(hostname, pathname, method);
  if (leadHousehold) return {action:leadHousehold};
  const workshop = workshopHostDecision(hostname, pathname, method);
  if (workshop) return {action:workshop};
  // PAP-2389: exact native Parent page; existing BO Staging shell authorizes each request.
  if (/^\/bo\/parents(?:\/|$)/i.test(pathname)) return { action: hostname === BO_STAGING_HOSTNAME && (pathname === "/bo/parents" || pathname === "/bo/parents/") && (method === "GET" || method === "HEAD") ? "next" : "not_found" };
  // PAP-2411: exact Staff Directory page, existing BO Staging auth, no wildcard or extra methods.
  if (/^\/bo\/workforce\/staffs(?:\/|$)/i.test(pathname)) return {action:hostname===BO_STAGING_HOSTNAME && (pathname==="/bo/workforce/staffs" || pathname==="/bo/workforce/staffs/") && (method==="GET"||method==="HEAD")?"next":"not_found"};
  // PAP-2181: exact private native Enrollment page; no Production or cross-surface admission.
  if (pathname.toLowerCase().startsWith("/bo/enrollments")) return { action: hostname === BO_STAGING_HOSTNAME && (pathname === "/bo/enrollments" || pathname === "/bo/enrollments/") && (method === "GET" || method === "HEAD") ? "next" : "not_found" };
  const guest = guestHostDecision(hostname, pathname, method);
  if (guest) return {action:guest};
  const postDraft = postDraftHostDecision(hostname, pathname, method);
  if (postDraft) return {action:postDraft};
  // PAP-1671 / PLT-ATTR: exact native value operations, BO Staging only.
  // An entity or selected Center in the path/query is not an authorization grant.
  if (/^\/api\/bo\/(?:students|identity\/parents)\/[^/]*\/custom-attributes(?:\/|$)/i.test(pathname)) {
    const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
    const route = new RegExp("^/api/bo/(?:students|identity/parents)/"+uuid+"/custom-attributes(?:/("+uuid+"))?$").exec(pathname);
    return {action:hostname===BO_STAGING_HOSTNAME && route && (route[1]===undefined ? method==="GET" : method==="PATCH") ? "next" : "not_found"};
  }
  // PAP-2098 / PLT-ATTR: exact authenticated cutover routes, never other hosts.
  if (/^\/api\/bo\/access\/custom-attribute-cutover(?:\/|$)/i.test(pathname)) {
    return {action:hostname===BO_STAGING_HOSTNAME &&
      ((pathname==="/api/bo/access/custom-attribute-cutover/preview"&&method==="GET")||
       (pathname==="/api/bo/access/custom-attribute-cutover/execute"&&method==="POST")) ? "next" : "not_found"};
  }
  // PAP-2050 / PLT-ACCESS: exact authenticated BO Staging operations only.
  // Never admit generic policy administration or this namespace on other hosts.
  if (/^\/api\/bo\/access\/founder-manager-policy(?:\/|$)/i.test(pathname)) {
    return {action:hostname===BO_STAGING_HOSTNAME && method==="POST" &&
      (pathname==="/api/bo/access/founder-manager-policy/admit" ||
       pathname==="/api/bo/access/founder-manager-policy/revoke" ||
       pathname==="/api/bo/access/founder-manager-policy/expand") ? "next" : "not_found"};
  }
  // PAP-1956: separate product adjustment ingress; never broaden PAP-1211.
  // BFF and Core independently recheck auth, Center, Founder, CAS and audit.
  if (/^\/api\/bo\/workforce\/payroll\/periods\/.*\/financial-adjustments(?:\/|$)/i.test(pathname)) {
    return {action:hostname===BO_STAGING_HOSTNAME&&method==="POST"&&matchesProductPayrollAdjustmentPath(pathname)?"next":"not_found"};
  }
  // PAP-2012: exact single-PTE income history read, BO Staging only.
  if (/^\/api\/bo\/workforce\/payroll\/periods\/.*\/income-history(?:\/|$)/i.test(pathname)) {
    const exact = /^\/api\/bo\/workforce\/payroll\/periods\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/staff\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/income-history$/.test(pathname);
    return {action:hostname===BO_STAGING_HOSTNAME&&method==="GET"&&exact?"next":"not_found"};
  }
  // PAP-1970 / PAP-1990: new period history/cancel ingress, BO Staging only.
  // Fence malformed descendants before legacy host fallthrough. Keep existing
  // period, settlement and adjustment routes unchanged; BFF/Core own ACL/CAS.
  if (/^\/api\/bo\/workforce\/payroll\/periods\/(?:.*\/)?(?:history|cancel)(?:\/|$)/i.test(pathname)) {
    const exact = /^\/api\/bo\/workforce\/payroll\/periods\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/(history|cancel)$/.exec(pathname);
    return {action:hostname===BO_STAGING_HOSTNAME && exact &&
      (exact[1]==="history" ? method==="GET" : method==="POST") ? "next" : "not_found"};
  }
  // PAP-1970: exact native BO Payroll read-only admission; Core reauthorizes every read.
  // PAP-1886 · BO Users TDD: keep the Afterschool account directory in BO Staging.
  if (pathname === "/bo/afterschool-accounts") {
    return { action: hostname === BO_STAGING_HOSTNAME && (method === "GET" || method === "HEAD") ? "next" : "not_found" };
  }
  if (pathname.startsWith("/api/bo/identity/afterschool-users/")) {
    const command = /^\/api\/bo\/identity\/afterschool-users\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/pin\/(issue-initial|reset)$/.test(pathname);
    const personActivation = /^\/api\/bo\/identity\/afterschool-users\/person\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/pin\/issue-initial$/.test(pathname);
    const history = /^\/api\/bo\/identity\/afterschool-users\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/history$/.test(pathname);
    return { action: hostname === BO_STAGING_HOSTNAME && ((method === "POST" && (command || personActivation)) || (method === "GET" && (history || pathname === "/api/bo/identity/afterschool-users/person-options"))) ? "next" : "not_found" };
  }
  if (pathname === "/api/bo/identity/afterschool-users") {
    return { action: hostname === BO_STAGING_HOSTNAME && method === "GET" ? "next" : "not_found" };
  }
  if (isNativePayrollNamespace(pathname)) return {action:hostname===BO_STAGING_HOSTNAME &&
    ((Boolean(nativePayrollModule(pathname))&&(method==="GET"||method==="HEAD")) || (isNativePayrollApi(pathname)&&method==="GET"))?"next":"not_found"};
  // PAP-767: exact Opening Evidence admission before generic TOS/BO host fallthrough.
  const plsWishBo=boPlsWishHostDecision(hostname,pathname,method);
  if(plsWishBo)return {action:plsWishBo};
  const openingEvidence = openingEvidenceHostDecision(hostname, pathname, method);
  if (openingEvidence) return { action: openingEvidence };
  // PAP-1939 / PAP-1934: exact BO Staging read admission only. No HO/TOS/Production.
  if (pathname === "/api/bo/classroom/day-headcounts" || pathname.startsWith("/api/bo/classroom/day-headcounts/"))
    return { action: hostname === BO_STAGING_HOSTNAME && method === "GET" &&
      pathname === "/api/bo/classroom/day-headcounts" ? "next" : "not_found" };
  // PAP-1918 / PAP-1365 Student Management: exact BO Staging intake ingress.
  // The authenticated BFF and Core still enforce selected-Center access.
  const parentSearch = "/api/bo/identity/parents/center-search";
  const centerIntake = "/api/bo/student-intakes/center";
  if (isPathWithin(pathname, parentSearch) || isPathWithin(pathname, centerIntake)) {
    const allowed = hostname === BO_STAGING_HOSTNAME &&
      ((pathname === parentSearch && method === "GET") ||
       (pathname === centerIntake && method === "POST"));
    return { action: allowed ? "next" : "not_found" };
  }

  // PAP-2838: retired GLOBAL BO WorldInstance paths must never reach a generic host fallback.
  if (/^\/api\/bo\/pinoria\/worlds\/(?:instances|learners|students)(?:\/|$)/i.test(pathname))
    return {action:"not_found"};

  // PAP-1914 / PAP-1705 PNR-AVATAR-CRUD: exact Nickname PATCH ingress on BO Staging.
  // Fence all other hosts, verbs and malformed child IDs before generic host fallthrough.
  // BFF and Core independently enforce selected-Center ACL, CAS and actor audit.
  if (pathname === "/api/bo/pinoria/avatars/starter-sets")
    return {action:hostname===BO_STAGING_HOSTNAME&&method==="GET"?"next":"not_found"};
  if (pathname.startsWith("/api/bo/pinoria/avatars/")) {
    const exactAvatar = /^\/api\/bo\/pinoria\/avatars\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(pathname);
    // PAP-2153 / PAP-2186 / PNR-WORLD: selected-Center management and exact revision-bound preview GETs.
    const exactWorld = /^\/api\/bo\/pinoria\/avatars\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/world(\/commands|\/preview(?:\/media)?)?$/.exec(pathname);
    const worldMethod = exactWorld && method === (exactWorld[1] === "/commands" ? "POST" : "GET");
    return hostname === BO_STAGING_HOSTNAME && ((method === "PATCH" && exactAvatar) || worldMethod)
      ? { action: "next" } : { action: "not_found" };
  }
  // PAP-1871 / PAP-1491: exact BO Staging GET only. Core still rechecks Center and payer ACL.
  if(pathname.startsWith("/api/bo/billing/sales/eligible-payers"))
    return {action:hostname===BO_STAGING_HOSTNAME&&method==="GET"&&
      pathname==="/api/bo/billing/sales/eligible-payers"?"next":"not_found"};
  // PAP-1334 / PAP-1491 SPEC-UNLOCK: immutable owner-directory read only.
  // No generic Subscription writer or non-Staging admission; Core owns ACL.
  if (pathname.startsWith("/api/bo/subscriptions/center-directory")) {
    const exact=pathname==="/api/bo/subscriptions/center-directory";
    return {action:exact&&hostname===BO_STAGING_HOSTNAME&&method==="GET"?"next":"not_found"};
  }
  // PAP-1334 / PAP-1491: one read-only BO Staging Subscription Center Detail.
  // BFF requires one selected Center; Core rechecks immutable owner/ACL.
  // Never open the legacy by-ID reader/writer or other hosts.
  if (pathname.startsWith("/api/bo/subscriptions/") && pathname.includes("/center-detail")) {
    const exact = /^\/api\/bo\/subscriptions\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/center-detail$/i.test(pathname);
    return {action:hostname===BO_STAGING_HOSTNAME&&method==="GET"&&exact?"next":"not_found"};
  }
  // PAP-1351/PAP-1352: exact native contractual routes, BO Staging only.
  if (/^\/api\/bo\/subscriptions\/[^/]+\/(?:diary-consumption|contractual-end)(?:\/|$)/i.test(pathname)) {
    const exact=/^\/api\/bo\/subscriptions\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/(diary-consumption|contractual-end)$/.exec(pathname);
    return {action:hostname===BO_STAGING_HOSTNAME&&exact&&(method==="GET"||(exact[1]==="contractual-end"&&method==="PATCH"))?"next":"not_found"};
  }
  // PAP-1035: exact native Enrollment aperture, staging-only; no legacy writer expansion.
  if (/^\/api\/bo\/subscriptions\/[^/]+\/enrollment(?:\/|$)/i.test(pathname)) {
    const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
    const exact = new RegExp("^/api/bo/subscriptions/" + uuid + "/enrollment/(list|placement|capacity|attach|transfer/" + uuid + ")$").exec(pathname);
    return {action:hostname===BO_STAGING_HOSTNAME && exact && (["list","placement","capacity"].includes(exact[1]!) ? method==="GET" : method==="POST") ? "next":"not_found"};
  }
  // PAP-1496 / PAP-1491 SPEC-UNLOCK: admit only Subscription-owned
  // Specialty requests at BO Staging. The BFF and Core retain actor/Center
  // ACL, Subscription status, CAS, idempotency and prerequisite enforcement.
  // Deny writers, malformed descendants, wrong hosts and Production.
  if (pathname.startsWith("/api/bo/subscriptions/") &&
      /\/(?:specialties|specialty-grants)(?:\/|$)/i.test(pathname)) {
    const id = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
    const base = "^/api/bo/subscriptions/" + id;
    const list = new RegExp(base + "/specialties$", "i").test(pathname);
    const detail = new RegExp(base + "/specialties/" + id + "$", "i").test(pathname);
    const grant = new RegExp(base + "/specialty-grants$", "i").test(pathname);
    const completion = new RegExp(base + "/specialty-grants/" + id + "/completion$", "i").test(pathname);
    const allowed = hostname === BO_STAGING_HOSTNAME &&
      ((method === "GET" && (list || detail)) || (method === "POST" && grant) ||
       (method === "PATCH" && completion));
    return { action: allowed ? "next" : "not_found" };
  }
  // PAP-2942: exact issued-only and reverse relation GET; deny all other host/verb paths.
  if(pathname==="/api/bo/billing/historical-bills")return {action:hostname===BO_STAGING_HOSTNAME&&method==="POST"?"next":"not_found"};
  if([issuedBillRoot,subscriptionBillsRoot].some(root=>pathname===root||pathname.startsWith(root+"/")))
    return {action:(hostname===BO_STAGING_HOSTNAME||(hostname===BO_HOSTNAME&&billingRead))&&method==="GET"&&issuedBillTarget(pathname)!==null?"next":"not_found"};
  // PAP-1526: fence the entire namespace; admit only this exact Center GET.
  if(pathname===billTableRoot||pathname.startsWith(billTableRoot+"/"))
    return {action:(hostname===BO_STAGING_HOSTNAME||(hostname===BO_HOSTNAME&&billingRead))&&method==="GET"&&billTableCenter(pathname)!==null?"next":"not_found"};
  // PAP-1460 / Epic PAP-1316: Founder removed BO TV management from every
  // BO host, role, query and deep link. Deny before generic BO/preview fallthrough.
  if (/^\/bo\/tvs(?:\/|$)/i.test(pathname)) return { action: "not_found" };
  // PAP-1385 / PNR-TV: only logical visibility GET/PATCH, Founder HO Staging.
  // The private BFF and Core still enforce Founder, selected-Center, CAS and audit.
  if(pathname==="/api/ho/pinoria/pls-wish"||pathname.startsWith("/api/ho/pinoria/pls-wish/")){
    const read=/^\/api\/ho\/pinoria\/pls-wish\/config\/(?:policies|banners|items|item-(?:preview|record)\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[1-9][0-9]*)$/.test(pathname);
    const write=/^\/api\/ho\/pinoria\/pls-wish\/config\/(?:savePolicy|publishPolicy|retirePolicy|saveBanner|publishBanner|retireBanner)$/.test(pathname);
    return {action:hostname===HO_STAGING_HOSTNAME&&((method==="GET"&&read)||(method==="POST"&&write))?"next":"not_found"};
  }
  if(pathname.toLowerCase().startsWith(gardenPath))
    return {action:hostname===HO_STAGING_HOSTNAME && gardenRoute(pathname,method) ? "next" : "not_found"};
  if(pathname==="/api/ho/pinoria/worlds"||pathname.startsWith("/api/ho/pinoria/worlds/"))
    return {action:hostname===HO_STAGING_HOSTNAME&&(
      pathname==="/api/ho/pinoria/worlds"&&(method==="GET"||method==="POST")||
      method==="GET"&&/^\/api\/ho\/pinoria\/worlds\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/history$/.test(pathname)||
      method==="POST"&&pathname==="/api/ho/pinoria/worlds/media"||
      method==="PATCH"&&/^\/api\/ho\/pinoria\/worlds\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(pathname)||
      method==="POST"&&/^\/api\/ho\/pinoria\/worlds\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/scenes$/.test(pathname)||
      method==="PUT"&&/^\/api\/ho\/pinoria\/worlds\/scenes\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/save$/.test(pathname)
    )?"next":"not_found"};
  if(pathname.startsWith("/api/ho/pinoria/tv-policies/visibility"))
    return {action:hostname===HO_STAGING_HOSTNAME&&isHoTvVisibilityRequest(pathname,method)?"next":"not_found"};
  // PAP-1418 / PNR-TV: all other TV paths remain exact read-only.
  if(pathname.startsWith("/api/ho/pinoria/tv-ads"))
    return {action:hostname===HO_STAGING_HOSTNAME&&isHoTvAdsRequest(pathname,method)?"next":"not_found"};
  if(pathname.startsWith("/api/ho/pinoria/tv-health") || pathname.startsWith("/api/ho/pinoria/tv-config") || pathname.startsWith("/api/ho/pinoria/tv-policies"))
    return {action:hostname===HO_STAGING_HOSTNAME&&isHoTvReadRequest(pathname,method)?"next":"not_found"};
  if (pathname === HO_BILLS_API || pathname.startsWith(HO_BILLS_API + "/"))
    return {action:hostname === HO_STAGING_HOSTNAME && isHoBillsRequest(pathname,method) ? "next" : "not_found"};
  // PAP-1495 / Epic PAP-1491 SPEC-UNLOCK: exact HO V2 Specialty GET BFF ingress.
  // Fail closed for BO/TOS/production hosts, writers and unsupported descendants.
  const specialtyBase="/api/ho/learning/specialties";
  if(pathname===specialtyBase||pathname.startsWith(specialtyBase+"/")){
    const detail=/^\/api\/ho\/learning\/specialties\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(pathname);
    const options=pathname===specialtyBase+'/path-options';
    const create=pathname===specialtyBase&&method==='POST';
    // PAP-1495 S5: exact Founder DRAFT command endpoint, never other writers/descendants.
    const graph=/^\/api\/ho\/learning\/specialties\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/commands$/i.test(pathname);
    // PAP-1732 / SPEC-UNLOCK: redacted Founder History is read-only; exact v7 ID + /history only.
    const history=/^\/api\/ho\/learning\/specialties\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/history$/i.test(pathname);
    return {action:hostname===HO_STAGING_HOSTNAME&&
      ((method==="GET"&&(pathname===specialtyBase||detail||options||history))||create||
       (method==="POST"&&graph)||(method==="PUT"&&detail))?"next":"not_found"};
  }
  // PAP-1407 / PAP-220 — exact Center-only Staff Registration ingress.
  // E2E found middleware 404 before the BFF/Core; never widen the generic BO/HO host fence.
  const staffQueueBase = "/api/bo/workforce/staff-center-registration-requests";
  if (pathname === staffQueueBase || pathname.startsWith(staffQueueBase + "/")) {
    const record = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const suffix = pathname.slice(staffQueueBase.length);
    return { action: hostname === BO_STAGING_HOSTNAME && method === "GET"
      && (suffix === "" || suffix.startsWith("/") && record.test(suffix.slice(1))) ? "next" : "not_found" };
  }
  const staffLinksBase = "/api/ho/staff-center-links";
  if (pathname === staffLinksBase || pathname.startsWith(staffLinksBase + "/")) {
    const match = /^\/api\/ho\/staff-center-links\/([0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(\/status)?$/i.exec(pathname);
    return { action: hostname === HO_STAGING_HOSTNAME && Boolean(match)
      && (match?.[2] ? method === "POST" : method === "GET") ? "next" : "not_found" };
  }
  // PAP-1181 / PAP-435: Staging-only synthetic Center affiliation ingress.
  // Team BO BFF checks password + idempotency; canonical Core enforces actor,
  // Center scope, QA Intake predicates, CAS and atomic audit. Never a wildcard.
  const stagingAffiliationFixture = "/api/bo/staging-fixtures/center-affiliations";
  if (pathname === stagingAffiliationFixture || pathname.startsWith(stagingAffiliationFixture + "/")) {
    return pathname === stagingAffiliationFixture && hostname === BO_STAGING_HOSTNAME && method === "POST"
      ? { action: "next" } : { action: "not_found" };
  }
  // PAP-1814 / Epic PAP-1384 SCH-PARENTS-GUARDIANS:
  // Exact native Parent name-only PATCH ingress, BO Staging only.
  // Team BFF + Core still require current Center, identity.parent.edit, CAS/audit.
  // Do not grant writes to descendants, malformed IDs, HO/TOS or Production.
  const parentNameEdit = /^\/api\/bo\/identity\/parents\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pathname);
  if (parentNameEdit)
    return hostname === BO_STAGING_HOSTNAME && method === "PATCH" ? { action: "next" } : { action: "not_found" };
  // PAP-1479 / SCH-STUDENT-MGMT: exact BO Staging-only Student name edit ingress.
  // Team BO facade enforces one Center query and two-field name/CAS body;
  // Core independently rechecks Manager CENTER grant, current affiliation and audit.
  const studentNameEdit = /^\/api\/bo\/students\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(pathname);
  if (studentNameEdit) {
    return hostname === BO_STAGING_HOSTNAME && method === "PATCH" ? { action: "next" } : { action: "not_found" };
  }
  // PAP-1932 / SCH-STUDENT-MGMT: narrow gender PATCH ingress. BO BFF and Core
  // independently enforce selected-Center authorization, CAS, and audit.
  // No other Student descendants or host/verb combinations are admitted.
  const studentGenderEdit = /^\/api\/bo\/students\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/(?:gender|birth-profile)$/.test(pathname);
  if (studentGenderEdit) {
    return hostname === BO_STAGING_HOSTNAME && method === "PATCH" ? { action: "next" } : { action: "not_found" };
  }
  // PAP-1356: global fail-closed fence so unknown hosts cannot fall through.
  const loadoutId = "[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
  const setRoot = new RegExp("^/api/bo/pinoria/selfs/" + loadoutId + "/set$").test(pathname);
  // PAP-1486 / Epic PAP-1097 PNR-WARD: exact Starter command and authorized
  // member media must pass the host fence before the BO BFF/Core ACL re-check.
  // Never allow arbitrary Set descendants, foreign hosts or alternate verbs.
  const setCommand = new RegExp("^/api/bo/pinoria/selfs/" + loadoutId + "/set/(apply|clear|starter)$").test(pathname);
  const setMemberMedia = new RegExp("^/api/bo/pinoria/selfs/" + loadoutId + "/set/media/[0-7]$").test(pathname);
  if (setRoot || setCommand || setMemberMedia) return hostname === BO_STAGING_HOSTNAME &&
    (setCommand ? method === "POST" : method === "GET") ? { action: "next" } : { action: "not_found" };
  if (/^\/api\/bo\/pinoria\/selfs\/[^/]+\/set(?:\/|$)/.test(pathname)) return { action: "not_found" };
  const loadoutRoute = new RegExp("^/api/bo/pinoria/selfs/" + loadoutId + "/loadout(?:/media/(AURA_GROUND|AURA_BACK|BACK|OUTFIT|HAIR|FACE|HEADWEAR|PATH_MARK))?$").exec(pathname);
  if (loadoutRoute) return hostname === BO_STAGING_HOSTNAME && (loadoutRoute[1] ? method === "GET" : (method === "GET" || method === "POST"))
    ? { action: "next" } : { action: "not_found" };
  // Reject malformed descendants without passing through generic BO / foreign-host routes.
  if (new RegExp("^/api/bo/pinoria/selfs/" + loadoutId + "/loadout/").test(pathname)) return { action: "not_found" };
  // PAP-1342: protected source Link GET cannot fall through on foreign hosts.
  const diaryLinkRead = /^\/api\/(ho|bo)\/learning\/path-diaries\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/mission-links$/i.exec(pathname);
  if (diaryLinkRead) return method === "GET" && hostname === (diaryLinkRead[1]!.toLowerCase()==="ho" ? HO_STAGING_HOSTNAME : BO_STAGING_HOSTNAME)
    ? {action:"next"} : {action:"not_found"};
  if (pathname === GLOBAL_TERMS_API || pathname.startsWith(GLOBAL_TERMS_API + "/"))
    return { action: hostname === HO_STAGING_HOSTNAME && isGlobalTermsRequest(pathname, method) ? "next" : "not_found" };
  // PAP-1248: hard host and verb fence BEFORE HO/production generic fallthrough.
  if (pathname === "/api/bo/open-studio/walkin/parent-contact-lookup" || pathname === "/api/bo/open-studio/walkin/parent-center-proofs")
    return hostname === BO_STAGING_HOSTNAME && method === "POST" ? {action:"next"} : {action:"not_found"};
  // PAP-1421: Bills staging slice; exact paths/verbs, no HO/TOS/Production fallthrough.
  if (pathname === "/bo/bills") return hostname === BO_STAGING_HOSTNAME && method === "GET" ? {action:"next"} : {action:"not_found"};
  if (pathname === "/api/bo/billing/bill-drafts" || pathname.startsWith("/api/bo/billing/bill-drafts/"))
    return (hostname === BO_STAGING_HOSTNAME || (hostname === BO_HOSTNAME && billingRead && method === "GET")) && billMethodAllowed(pathname.slice("/api/bo/".length),method) ? {action:"next"} : {action:"not_found"};
  // PAP-1210: exact Center Mission Assignment read and Staging-only writes.
  // Core owns effective Manager permission, Center/Student linkage, CAS and audit.
  const assignmentRead = /^\/api\/bo\/learning\/mission-assignments(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?\/?$/i.test(pathname);
  const assignmentChange = /^\/api\/bo\/learning\/mission-assignments\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i.test(pathname);
  const assignmentCancel = /^\/api\/bo\/learning\/mission-assignments\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/cancel\/?$/i.test(pathname);
  // PAP-1332: one source-authorized Mission Diary projection; no child wildcard.
  // Middleware must admit the path before the BO BFF can enforce Center/actor ACL.
  const assignmentDiaryRead = /^\/api\/bo\/learning\/mission-assignments\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/diaries\/?$/i.test(pathname);
  // PAP-1210: exact Staging-only Center Assignment audit read.
  const assignmentHistoryRead = /^\/api\/bo\/learning\/mission-assignments\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/history\/?$/i.test(pathname);
  // PAP-1676 / PAP-1210: admit only the three independent Completion endpoints.
  // Host fence precedes the BO BFF, which rechecks auth/Center and Core CAS/audit.
  const assignmentCompletion = /^\/api\/bo\/learning\/mission-assignments\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/(execution|completion-history|reopen)$/i.exec(pathname);
  if (assignmentCompletion) {
    const operation = assignmentCompletion[1]!.toLowerCase();
    const allowed = hostname === BO_STAGING_HOSTNAME &&
      (operation === "reopen" ? method === "POST" : method === "GET");
    return { action: allowed ? "next" : "not_found" };
  }
  if (assignmentRead || assignmentChange || assignmentCancel || assignmentDiaryRead || assignmentHistoryRead) {
    const readAllowed = assignmentRead && isBoHostname(hostname) && method === "GET";
    const diaryReadAllowed = assignmentDiaryRead && hostname === BO_STAGING_HOSTNAME && method === "GET";
    const writeAllowed = hostname === BO_STAGING_HOSTNAME && ((pathname.replace(/\/$/, "") === "/api/bo/learning/mission-assignments" && method === "POST") || (assignmentChange && method === "PUT") || (assignmentCancel && method === "POST"));
    const historyReadAllowed = assignmentHistoryRead && hostname === BO_STAGING_HOSTNAME && method === "GET";
    return readAllowed || diaryReadAllowed || historyReadAllowed || writeAllowed ? { action: "next" } : { action: "not_found" };
  }

  if (hostname === HO_STAGING_HOSTNAME) {
    const p = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
    // PAP-1669 / PLT-ATTR FSG2: exact HO Founder-only Custom Attributes routes.
    const attributeBase = p === "/api/ho/custom-attributes/definitions";
    const attributeDetail = /^\/api\/ho\/custom-attributes\/definitions\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:\/history)?$/.test(p);
    // PAP-1906 / PLT-ATTR: exact Staging Founder lifecycle command; facade + Core retain auth/CAS.
    const attributeLifecycle = /^\/api\/ho\/custom-attributes\/definitions\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/lifecycle$/.test(p);
    if (attributeLifecycle) return {action: method === "POST" ? "next" : "not_found"};
    if (attributeBase || attributeDetail) return {action: (attributeBase ? method === "GET" || method === "POST" : method === "GET" || (method === "PATCH" && !p.endsWith("/history"))) ? "next" : "not_found"};
    // PAP-2865: exact native HO Assignment read; the facade and Core recheck Founder and Center.
    if (pathname === "/api/ho/learning/mission-assignments" || pathname.startsWith("/api/ho/learning/mission-assignments/")) {
      const exact = /^\/api\/ho\/learning\/mission-assignments(?:\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})?$/.test(pathname);
      return { action: exact && method === "GET" ? "next" : "not_found" };
    }
    // PAP-1594: Founder-only Path directory GET; all non-GET verbs remain hidden.
    if (p === "/api/ho/learning/paths") return { action: method === "GET" ? "next" : "not_found" };
    // PAP-1221: HO Staging-only Diary GLOBAL read, exact collection/UUID detail.
    // BFF HO pilot gate + Core Founder learning.diary.global.view remain mandatory.
    if (/^\/api\/ho\/learning\/path-diaries(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/mission-links)?)?$/i.test(p))
      return { action: method === "GET" ? "next" : "not_found" };
    // PAP-1207: exact HO GLOBAL MissionDefinition writer only; Core rechecks GLOBAL Founder.
    if (p === "/api/ho/learning/missions") return { action: method === "POST" ? "next" : "not_found" };
    if (/^\/api\/ho\/learning\/missions\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/(?:lesson|pathway)-publication$/.test(pathname))
      return {action:hostname===HO_STAGING_HOSTNAME && (method==="GET"||method==="POST") ? "next" : "not_found"};
    // PAP-1207: exact Founder Mission audit GET; no other verbs or descendant paths.
    if (/^\/api\/ho\/learning\/missions\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/history$/.test(p))
      return { action: method === "GET" ? "next" : "not_found" };
    if (/^\/api\/ho\/learning\/missions\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(p))
      return { action: (method === "PUT" || method === "GET") ? "next" : "not_found" };
    const staffRateWrite = /^\/api\/ho\/staff\/[0-9a-f-]{36}\/compensation$/.test(p);
    const staffRateCorrection = /^\/api\/ho\/staff\/[0-9a-f-]{36}\/compensation\/[0-9a-f-]{36}$/.test(p);
    const staffPasswordReset = /^\/api\/ho\/staff\/[0-9a-f-]{36}\/password-reset$/.test(p);
    const staffRoleWrite = /^\/api\/ho\/staff\/[0-9a-f-]{36}\/role$/.test(p);
    const hoRoleDefinitionWrite = /^\/api\/ho\/system\/roles\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/update$/i.test(p);
    if (p === "/api/ho/workforce/global-week-registration") return method === "GET" || method === "POST" ? { action: "next" } : { action: "not_found" };
    if (p === "/api/ho/workforce/global-termweeks") return method === "GET" || method === "POST" ? { action: "next" } : { action: "not_found" };
    if (p === "/api/ho/workforce/shift-templates") return method === "GET" || method === "POST" ? { action: "next" } : { action: "not_found" };
    if (/^\/api\/ho\/workforce\/shift-templates\/[0-9a-f-]{36}\/(?:update|status)$/.test(p)) return method === "POST" ? { action: "next" } : { action: "not_found" };
    if (/^\/api\/ho\/workforce\/global-termweeks\/[0-9a-f-]{36}\/update$/.test(p)) return method === "POST" ? { action: "next" } : { action: "not_found" };
    // PAP-2373: only the two exact native HO role lifecycle POSTs.
    if (p === "/api/ho/system/roles/create" || /^\/api\/ho\/system\/roles\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/archive$/.test(p))
      return { action: method === "POST" ? "next" : "not_found" };
    if (method === "POST" && (staffRoleWrite || hoRoleDefinitionWrite)) return { action: "next" };
    if (method === "POST" && staffPasswordReset) return { action: "next" };
    if ((method === "GET" || method === "POST") && staffRateWrite) return { action: "next" };
    // PAP-996: distinct Founder-only, HO Staging-only PATCH for a single immutable rate-row identity.
    if (method === "PATCH" && staffRateCorrection) return { action: "next" };
    // PAP-1092: exact HO one-use Pass routes, Founder pilot + Core GLOBAL permission.
    if (p === "/api/ho/open-studio/walkin/inventory" && method === "GET") return { action: "next" };
    if (["/api/ho/open-studio/walkin/batches", "/api/ho/open-studio/walkin/revoke"].includes(p) && method === "POST") return { action: "next" };
    const authPost = ["/api/staff-auth/login", "/api/staff-auth/logout", "/api/staff-auth/change-password"].includes(p);
    if (method === "POST" && authPost) return { action: "next" };
    // PAP-1126: exact HO Item paths AND verbs, never a generic HO write aperture.
    const itemBase = p === "/api/ho/pinoria/items" || p === "/api/ho/pinoria/items/gift-audiences";
    const itemUpload = p === "/api/ho/pinoria/items/uploads";
    const itemRecord = /^\/api\/ho\/pinoria\/items\/[0-9a-f-]{36}$/.test(p);
    const itemPublish = /^\/api\/ho\/pinoria\/items\/[0-9a-f-]{36}\/(?:publish|unpublish|delete-draft)$/.test(p);
    const itemMedia = /^\/api\/ho\/pinoria\/items\/[0-9a-f-]{36}\/(?:media|draft-media|close-eye-media|draft-close-eye-media)$/.test(p);
    if (itemBase || itemUpload || itemRecord || itemPublish || itemMedia) {
      const allowed = (itemBase && (method === "GET" || method === "POST"))
        || (itemUpload && method === "POST")
        || (itemRecord && (method === "GET" || method === "PATCH"))
        || (itemPublish && method === "POST")
        || (itemMedia && method === "GET");
      return allowed ? { action:"next" } : { action:"not_found" };
    }
    if (method !== "GET" && method !== "HEAD") return { action: "not_found" };
    if (p.startsWith("/api/") && method !== "GET") return { action: "not_found" };
    if (p === "/") return { action: "redirect", pathname: HO_HOME_PATH };
    if (["/api/bo/workforce/staff-records", "/ho", ...Object.values(HO_PAGE_PATHS), "/staff-login", "/staff-password/change", "/api/staff-auth/status", "/api/bo/context", "/api/bo/centers", "/api/bo/access/users", "/api/bo/access/roles", "/api/bo/access/permissions", "/api/bo/access/audit", "/api/bo/learning/syllabi", "/api/bo/learning/syllabi/owners", "/api/bo/learning/missions", "/api/bo/pinoria/worlds", "/api/bo/pinoria/ward/catalog", "/api/bo/pinoria/ward/sets", "/api/bo/pinoria/effects/catalog", "/favicon.ico"].includes(p) || /^\/api\/bo\/access\/roles\/[0-9a-f-]{36}$/.test(p) || /^\/api\/bo\/(?:learning\/syllabi|learning\/missions)\/[0-9a-f-]{36}$/.test(p) || isFrameworkAsset(p) || p === "/bo-skeleton/ho-scoped.css") return { action: "next" };
    return { action: "not_found" };
  }
  if (isPathWithin(pathname, "/tos-v4") && !tosV4StagingHost(hostname)) return { action: "not_found" };
  // HO never leaks through BO/TOS, production, workers.dev, localhost or unknown hosts.
  if (isPathWithin(pathname, "/ho") || isPathWithin(pathname, "/api/ho") || isPathWithin(pathname, "/prototype")) return { action: "not_found" };
  if (hostname === RETIRED_TEAM_HOSTNAME) return { action: "not_found" };

  if (hostname === STAFF_REGISTRATION_HOSTNAME) {
    const normalized = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
    if (normalized === "/staff/register" || normalized === "/api/staff-registration" || normalized === "/favicon.ico" || isFrameworkAsset(normalized)) return { action: "next" };
    return { action: "not_found" };
  }

  if (isStaffRegistrationPath(pathname) && !isLocalOrPreviewHostname(hostname)) return { action: "not_found" };

  if (hostname === BO_HOSTNAME || hostname === BO_STAGING_HOSTNAME) {
    // PAP-3165: BO 'Bản tin' (News) Staging-only page & authenticated proxy.
    // BFF and Core independently enforce Staff auth, role, Center scope, and append-only audit.
    if (pathname === "/bo/news" || pathname === "/bo/news/") {
      return hostname === BO_STAGING_HOSTNAME && (method === "GET" || method === "HEAD")
        ? { action: "next" } : { action: "not_found" };
    }
    if (pathname === "/api/bo/news" || pathname.startsWith("/api/bo/news/")) {
      const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
      const isCollection = pathname === "/api/bo/news" && (method === "GET" || method === "PUT");
      const isDetail = new RegExp(`^/api/bo/news/${uuid}$`, "i").test(pathname) && method === "GET";
      const isRespond = new RegExp(`^/api/bo/news/${uuid}/blocks/[A-Za-z0-9_-]{1,64}/responses$`, "i").test(pathname) && method === "POST";
      return hostname === BO_STAGING_HOSTNAME && (isCollection || isDetail || isRespond)
        ? { action: "next" } : { action: "not_found" };
    }
    // PAP-1220: exact Classroom Diary Center read-only module and bounded Core facade,
    // Staging BO only. BFF independently checks credentials/query; Core authorizes Center + Path.
    // No HO GLOBAL, no writes, no Production exposure, no arbitrary Diary child/media route.
    if (pathname === "/bo/classroom-diaries") {
      return hostname === BO_STAGING_HOSTNAME && (method === "GET" || method === "HEAD")
        ? { action: "next" } : { action: "not_found" };
    }
    if (/^\/api\/bo\/learning\/path-diaries(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/mission-links)?)?$/i.test(pathname)) {
      return hostname === BO_STAGING_HOSTNAME && method === "GET"
        ? { action: "next" } : { action: "not_found" };
    }
    // PAP-2261 · Core BO — student-scoped Path Diary read for PAP-2221.
    // Exact Center+Student GET only; BFF and Core independently validate ACL/scope.
    if (/^\/api\/bo\/learning\/students\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/path-diaries$/i.test(pathname)) {
      return hostname === BO_STAGING_HOSTNAME && method === "GET"
        ? { action: "next" } : { action: "not_found" };
    }
    // PAP-1224: new Pass TDD is BO Staging-only; production retains legacy Open Studio.
    if (pathname === "/bo/open-studio-passes") return (method==="GET"||method==="HEAD") ? {action:"next"} : {action:"not_found"};
    // PAP-1211: one exact synthetic salary adjustment E2E path, Founder BFF guarded.
    // Never allow this route on Production/HO/TOS or for other payment subjects.
    const salaryE2EAdjustment="/api/bo/workforce/payroll/periods/01a171ed-eb78-7941-b1de-dd4c020457b7/staff/01a18a28-6d8e-7db7-acbb-a18a942a5e72/adjustments";
    if (pathname === salaryE2EAdjustment) {
      return hostname === BO_STAGING_HOSTNAME && (method === "GET" || method === "POST")
        ? { action: "next" } : { action: "not_found" };
    }
    // PAP-1125: exact Shift Plan creation admission; Core still enforces BO identity, Center grant, idempotency and version.
    // Keep non-POST verbs denied at the host edge rather than expanding the generic BO route allowlist.
    if (pathname === "/bo/pinoria-avatars") {
      return hostname === BO_STAGING_HOSTNAME && (method === "GET" || method === "HEAD") ? { action: "next" } : { action: "not_found" };
    }
    if (pathname === "/api/bo/workforce/planning/shift-plan") {
      return method === "POST" ? { action: "next" } : { action: "not_found" };
    }
    // PAP-1252: exact read-only BO TV Health; BFF and Core enforce Center-scoped tv.view.
    // The host fence admits neither Production nor non-GET methods.
    const spatialPath=/^\/api\/bo\/pinoria\/tv-config\/spatial\/(head|versions|version|active|drafts|publish|revert)$/.exec(pathname);
    if (spatialPath) {
      const read=["head","versions","version","active"].includes(spatialPath[1]);
      return hostname===BO_STAGING_HOSTNAME && (read?method==="GET":method==="POST") ? {action:"next"} : {action:"not_found"};
    }
    if (pathname === "/api/bo/workforce/staff-registration-eligible-roles") {
      return hostname === BO_STAGING_HOSTNAME && method === "GET" ? {action:"next"} : {action:"not_found"};
    }
    if (pathname === "/api/bo/tv/operator-health") {
      return hostname === BO_STAGING_HOSTNAME && method === "GET" ? { action: "next" } : { action: "not_found" };
    }
    // PAP-1111 G4: admit only staging BO note-only assignment edits.
    // Next and Core still enforce Staff identity, Center ACL, CAS and audit.
    if (hostname === BO_STAGING_HOSTNAME && pathname === "/api/bo/workforce/planning/assignment/note") {
      return method === "POST" ? { action: "next" } : { action: "not_found" };
    }
    // PAP-1353: exact Self-Item BO Staging host/verb fence before PAP-1300 BFF/Core ACL.
    const selfItemId = "[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
    const selfItemRead = new RegExp("^/api/bo/pinoria/selfs/" + selfItemId + "/(?:items|catalog)$").test(pathname);
    const selfItemCommand = new RegExp("^/api/bo/pinoria/selfs/" + selfItemId + "/items/" + selfItemId + "/(?:grant|revoke)$").test(pathname);
    if (selfItemRead || selfItemCommand) {
      return hostname === BO_STAGING_HOSTNAME && (selfItemRead ? method === "GET" : method === "POST")
        ? { action: "next" } : { action: "not_found" };
    }
    // PAP-1625 FG2: exact Staging-only Directory GET + Create Self POST.
    // Child paths/other verbs/HO/TOS/Production remain denied; Core reauthorizes Center.
    if (pathname.replace(/\/$/, "") === "/api/bo/pinoria/avatars") {
      return hostname === BO_STAGING_HOSTNAME && (method === "GET" || method === "POST")
        ? { action: "next" } : { action: "not_found" };
    }
    // PAP-1043 / PAP-2225: exact Staging Running Class commands; BFF/Core still authorize.
    const rcCreate=pathname==="/api/bo/delivery/running-classes/create-inactive";
    const rcInline=/^\/api\/bo\/delivery\/running-classes\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/inline$/.test(pathname);
    if(rcCreate||rcInline)return hostname===BO_STAGING_HOSTNAME && method===(rcCreate?"POST":"PATCH")?{action:"next"}:{action:"not_found"};
    // PAP-1432: exact staging-only evidence reads, never a broad operational API allowance.
    if (pathname === "/api/bo/workforce/timekeeping/photo-evidence" ||
      /^\/api\/bo\/workforce\/timekeeping\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/photo\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/media$/.test(pathname)) {
      return hostname === BO_STAGING_HOSTNAME && method === "GET" ? {action:"next"} : {action:"not_found"};
    }
    // PAP-1035: Worker-first admission must match the already-authenticated
    // BO read facade. This is a staging-only GET/HEAD fence, never a write bypass.
    if (hostname === BO_STAGING_HOSTNAME && (method === "GET" || method === "HEAD") && (isBoStagingS3ReadPath(pathname) || isBoStagingRunningClassEnrollmentReadPath(pathname))) return { action: "next" };
    // PAP-1598: one exact authenticated presentation asset; no prototype JS/HTML or API admission.
    if (hostname === BO_HOSTNAME && pathname === "/bo-skeleton/styles.css" && (method === "GET" || method === "HEAD")) return { action: "next" };
    if (pathname === "/") return { action: "redirect", pathname: "/bo" };
    if ((hostname === BO_STAGING_HOSTNAME && method === "GET" && pathname.replace(/\/$/, "") === "/api/bo/school/enrollments") || ((method === "GET" || method === "HEAD") && ["/team-legacy-global.css", "/bo-legacy-foundation.css"].includes(pathname)) || isBoLocalAuthPath(pathname) || isApprovedBoPath(pathname) || isFrameworkAsset(pathname) || (hostname === BO_STAGING_HOSTNAME && isBoStagingStylesheet(pathname))) return { action: "next" };
    return { action: "not_found" };
  }

  if (hostname === TOS_HOSTNAME || hostname === TOS_STAGING_HOSTNAME) {
    if (isPathWithin(pathname, "/bo") || isPathWithin(pathname, "/api/bo")) return { action: "not_found" };
    // Staging review uses the V4 renderer; Production TOS remains unchanged.
    if (hostname === TOS_STAGING_HOSTNAME && pathname === "/" && (method === "GET" || method === "HEAD")) {
      return { action: "redirect", pathname: "/tos-v4" };
    }
    return { action: "next" };
  }

  return { action: "next" };
}

/** PAP-1037: admit only canonical class-scoped Enrollment reads on BO Staging.
 * The BO facade independently authenticates and enforces Core Center/Path/Class ACL.
 * Never admit writes or widen Production/HO host-boundary routes.
 */
export function isBoStagingRunningClassEnrollmentReadPath(pathname: string): boolean {
  return /^\/api\/bo\/delivery\/running-classes\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/enrollments$/.test(pathname);
}

export function isBoStagingS3ReadPath(pathname: string): boolean {
  const uuid="[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
  return new RegExp(`^/api/bo/subscriptions/${uuid}(?:/(?:enrollments|placement))?$`).test(pathname)
    || new RegExp(`^/api/bo/enrollments/${uuid}$`).test(pathname)
    || pathname==="/api/bo/enrollments/capacity";
}
function isBoStagingStylesheet(pathname: string): boolean {
  return /^\/bo-skeleton\/(?:styles|playground|playground-v22|playground-v23|full-detail-v24|full-detail-v25)\.css$/.test(pathname);
}

function isBoLocalAuthPath(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  return ["/staff-login", "/staff-password/change", "/api/staff-auth/login", "/api/staff-auth/status", "/api/staff-auth/change-password", "/api/staff-auth/logout"].includes(normalized);
}

export function requiresBoStaffPasswordSession(host: string, pathname: string): boolean {
  if (!isBoHostname(host)) return false;
  const normalized = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  return isPathWithin(normalized, "/bo");
}

function isApprovedBoPinoriaOperationalPath(normalized: string): boolean {
  const id = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
  return normalized === "/api/bo/pinoria/worlds"
    || normalized === "/api/bo/pinoria/worlds/media"
    || new RegExp(`^/api/bo/pinoria/worlds/(?:${id}|${id}/scenes|scenes/${id}|scenes/${id}/layers|layers/${id})$`).test(normalized)
    || normalized === "/api/bo/pinoria/onboarding/sets"
    || new RegExp(`^/api/bo/pinoria/onboarding/(?:sets/${id}|(?:students|staff)/${id}(?:/grant)?)$`).test(normalized);
}

function isApprovedBoLegacyFounderPinoriaPath(normalized: string): boolean {
  const id = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
  return normalized === "/api/founder/pinoria/wish/catalog"
    || new RegExp(`^/api/founder/pinoria/wish/catalog/(?:bearers|sets)(?:/${id})?$`).test(normalized)
    || new RegExp(`^/api/founder/pinoria/wish/catalog/wearables/${id}/projection$`).test(normalized)
    || normalized === "/api/founder/pinoria/wish/banners"
    || new RegExp(`^/api/founder/pinoria/wish/banners/${id}(?:/(?:validation|schedule|activate|retire))?$`).test(normalized)
    || normalized === "/api/founder/pinoria/wish/rules"
    || normalized === "/api/founder/pinoria/wish/release-phases"
    || new RegExp(`^/api/founder/pinoria/wish/release-phases/${id}(?:/(?:validation|publish|retire|assign))?$`).test(normalized)
    || normalized === "/api/founder/pinoria/wish/resources/energy-seeds/learners"
    || new RegExp(`^/api/founder/pinoria/wish/resources/energy-seeds/learners/${id}(?:/corrections)?$`).test(normalized)
    || normalized === "/api/founder/pinoria/companions/species"
    || new RegExp(`^/api/founder/pinoria/companions/species/${id}(?:/(?:activate|archive))?$`).test(normalized)
    || normalized === "/api/founder/pinoria/companions/eggs";
}

function isApprovedBoPath(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  if (isApprovedBoPinoriaOperationalPath(normalized) || isApprovedBoLegacyFounderPinoriaPath(normalized)) return true;
  // PAP-1033: admit Subscription Shared Views through the BO host fence. The authenticated BFF
  // and Core enforce GLOBAL membership.subscription.view for reads and separate GLOBAL manage for writes.
  if (/^\/api\/bo\/views\/(?:students|classes|subscriptions)(?:\/(?:[0-9a-f-]{36}(?:\/rename)?|reorder))?$/.test(normalized)) return true;
  if (/^\/api\/bo\/identity\/parents\/[0-9a-f-]{36}\/detail$/.test(normalized)) return true;
  if ([
    "/bo",
    "/bo/profile",
    "/bo/staff",
    "/bo/workforce",
    "/bo/workforce-shift-plans",
    "/bo/workforce-availability",
    "/bo/workforce-assignments",
    "/bo/payroll-periods",
    "/bo/workforce/check-in-exceptions",
    "/bo/workforce/timekeeping",
    "/bo/workforce/duty-exceptions",
    "/bo/workforce/compensation",
    "/bo/workforce/payroll",
    "/bo/workforce/payroll/extra-time",
    "/bo/training-results",
    "/bo/training",
    "/bo/training/builder",
    "/bo/learners",
    "/bo/student-visits",
    "/bo/subscriptions",
    "/bo/bills",
    "/bo/sales/leads",
    "/bo/open-studio",
    "/api/bo/open-studio/walkin/inventory",
    "/api/bo/open-studio/walkin/batches",
    "/api/bo/open-studio/walkin/assign",
    "/api/bo/open-studio/walkin/revoke",
    "/bo/delivery-activation",
    "/bo/calendar",
    "/bo/running-classes",
    "/bo/sessions",
    "/bo/registrations",
    "/bo/syllabus",
    "/bo/practice",
    "/bo/missions",
    "/bo/pinoria-effects",
    "/bo/pinoria-tv-policy",
    "/bo/pinoria-tv-operator",
    "/bo/pinoria-wish",
    "/bo/pinoria-activities",
    "/bo/pinoria-companions",
    "/bo/pinoria-ward/learners",
    "/bo/content",
    "/bo/system/policies",
    "/bo/system/policies",
    "/bo/system/audit",
    "/bo/system/ai-data",
    "/bo/system/pancake",
    "/staff-login",
    "/api/staff-auth/login",
    "/api/staff-auth/logout",
    "/api/staff-auth/status",
    "/api/bo/context",
    "/api/bo/legacy-imports/pap21/dry-run",
    "/api/bo/legacy-imports/pap21/execute",
    "/api/bo/tv/displays",
    "/api/bo/tv/devices",
    "/api/bo/pinoria/effects/catalog",
    "/api/bo/learners",
    "/api/bo/audit/subject",
    "/api/bo/identity/parents",
    "/api/bo/identity/parents/directory",
    "/api/bo/student-intakes",
    "/api/bo/practice/authoring-context",
    "/api/bo/practice/repertoire-access/context",
    "/api/bo/practice/repertoire-access",
    "/api/bo/practice/repertoire-access/grants",
    "/api/bo/practice/resources",
    "/api/bo/practice/media",
    "/api/bo/open-studio/operations",
    "/api/bo/open-studio/listing-catalog",
    "/api/bo/open-studio/learners",
    "/api/bo/open-studio/passes",
    "/api/bo/open-studio/listings",
    "/api/bo/open-studio/member-path-centers/assign",
    "/api/bo/open-studio/member-path-centers/reassign",
    "/api/bo/open-studio/member-centers/assign",
    "/api/bo/open-studio/member-centers/reassign",
    "/api/bo/open-studio/passes/issue-monthly-path",
    "/api/bo/open-studio/passes/issue-bring-a-friend",
    "/api/bo/open-studio/admission",
    "/api/bo/centers",
    "/api/bo/delivery/bootstrap-state",
    "/api/bo/delivery/calendar-scope",
    "/api/bo/delivery/calendar-exclusions",
    "/api/bo/delivery/calendar-exclusions/preview",
    "/api/bo/delivery/enrollment-activation",
    "/api/bo/delivery/terms",
    "/api/bo/delivery/term-weeks",
    "/api/bo/delivery/learning-spaces",
    "/api/bo/delivery/running-classes",
    "/api/bo/delivery/running-class-blocks",
    "/api/bo/delivery/materializations",
    "/api/bo/policies/delivery/materialization.v1/versions",
    "/api/bo/path-programs",
    "/api/bo/running-classes",
    "/api/bo/syllabi",
    "/api/bo/sessions",
    "/api/bo/access/roles",
    "/api/bo/access/permissions",
    "/api/bo/access/audit",
    "/api/bo/access/users",
    "/api/bo/workforce/staff-records",
    "/api/bo/workforce/staff-onboarding",
    "/api/bo/workforce/staff-registration-settings",
    "/api/bo/workforce/staff-registration-requests",
    "/api/bo/workforce/timekeeping",
    "/api/bo/workforce/timekeeping/centers",
    "/api/bo/workforce/duty/checkout-exceptions",
    "/api/bo/workforce/planning/bootstrap",
    "/api/bo/workforce/planning/global-weeks",
    "/api/bo/workforce/planning/shift-templates",
    "/api/bo/workforce/planning/weekly",
    "/api/bo/workforce/planning/week-control",
    "/api/bo/workforce/planning/availability/registration",
    "/api/bo/workforce/planning/availability/lock",
    "/api/bo/workforce/planning/availability/reopen",
    "/api/bo/workforce/planning/planning/publish",
    "/api/bo/workforce/planning/planning/reopen",
    "/api/bo/workforce/planning/operational-assignment",
    "/api/bo/workforce/planning/assignment",
    "/api/bo/workforce/planning/assignment/cancel",
    "/api/bo/access/assignments",
    "/api/bo/access/assignments/remove",
    "/api/bo/access/users/status",
    "/api/bo/access/support-sessions",
    "/api/bo/access/perimeter-reconcile",
    "/favicon.ico",
  ].includes(normalized)) return true;
  // PAP-863: source-backed, exact BO contracts only. All operations still require Staff
  // password authentication and the canonical Core permission checks.
  if (/^\/api\/bo\/learning\/missions(?:\/[0-9a-f-]{36})?$/.test(normalized)
    || /^\/api\/bo\/student-visits(?:\/check-in|\/[0-9a-f-]{36}(?:\/(?:check-out|correct))?)?$/.test(normalized)
    || /^\/api\/bo\/workforce\/payroll\/periods(?:\/[0-9a-f-]{36}(?:\/(?:staff-rollup|settlements)|\/staff\/[0-9a-f-]{36}\/(?:preview|finalize))?)?$/.test(normalized)
    || /^\/api\/bo\/workforce\/payroll\/settlements\/[0-9a-f-]{36}\/paid$/.test(normalized)
    || /^\/api\/bo\/workforce\/payroll\/extra-time\/reviews(?:\/[0-9a-f-]{36}(?:\/decision)?)?$/.test(normalized)
    || /^\/api\/bo\/workforce\/staff-records\/[0-9a-f-]{36}\/private\/compensation(?:\/[0-9a-f-]{36})?$/.test(normalized)
    || /^\/api\/bo\/pinoria\/tv-config\/policy\/(?:head|versions|version|active|drafts|publish|revert)$/.test(normalized)) return true;
  if (normalized === "/api/founder/web-cms/manifests/sync") return true;
  if (/^\/api\/founder\/ai\/change-sets(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/(?:approve|reject|reconcile))?)?$/.test(normalized)) return true;
  return /^\/api\/bo\/learning\/syllabi(?:\/owners|\/media(?:\/[0-9a-f-]{36}\/preview)?|\/[0-9a-f-]{36}(?:\/(?:draft|publish|next-draft|archive))?|\/versions\/[0-9a-f-]{36}\/(?:artchitect-profile|pianohouse-profile|little-piner-profile))?$/.test(normalized)
    || /^\/api\/bo\/acquisition\/intents(?:\/[0-9a-f-]{36}(?:\/(?:contacted|verify-contact|close))?)?$/.test(normalized)
    || /^\/api\/bo\/acquisition\/leads\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/archive$/.test(normalized)
    || /^\/api\/bo\/acquisition\/pancake\/(?:settings|channels(?:\/[0-9a-f-]{36}\/configure)?)$/.test(normalized)
    || /^\/api\/bo\/web-cms\/slots(?:\/[0-9a-f-]{36}(?:\/(?:history|draft|publish|rollback))?)?$/.test(normalized)
    || /^\/api\/bo\/pinoria\/ward\/catalog(?:\/(?:items|variants)(?:\/[0-9a-f-]{36})?)?$/.test(normalized)
    || /^\/api\/bo\/pinoria\/ward\/sets(?:\/[0-9a-f-]{36}(?:\/members)?)?$/.test(normalized)
    || normalized === "/api/bo/pinoria/ward/set-webm-assets"
    || /^\/api\/bo\/pinoria\/ward\/learners(?:\/[0-9a-f-]{36}(?:\/(?:grants|revocations|loadout|accessories))?)?$/.test(normalized)
    || /^\/api\/bo\/practice\/repertoire-access\/grants\/[0-9a-f-]{36}\/revoke$/.test(normalized)
    || /^\/api\/bo\/practice\/resources\/[0-9a-f-]{36}(?:\/drafts)?$/.test(normalized)
    || /^\/api\/bo\/practice\/versions\/[0-9a-f-]{36}(?:\/(?:pages|publish))?$/.test(normalized)
    || /^\/api\/bo\/tv\/devices\/[0-9a-f-]{36}\/update$/.test(normalized)
    || /^\/api\/bo\/access\/roles\/[0-9a-f-]{36}(?:\/(?:duplicate|update|archive))?$/.test(normalized)
    || /^\/api\/bo\/access\/users\/[0-9a-f-]{36}\/staff-password\/reset$/.test(normalized)
    || /^\/api\/bo\/workforce\/staff-records\/[0-9a-f-]{36}(?:\/(?:status|pinoria|private(?:\/documents\/[0-9a-f-]{36})?))?$/.test(normalized)
    || /^\/api\/bo\/workforce\/staff-registration-requests\/[0-9a-f-]{36}\/(?:approve|reject)$/.test(normalized)
    || /^\/api\/bo\/workforce\/timekeeping\/[0-9a-f-]{36}\/(?:corrections|resolve-missed-checkout)$/.test(normalized)
    || /^\/api\/bo\/workforce\/duty\/checkout-exceptions\/[0-9a-f-]{36}\/approve$/.test(normalized)
    || /^\/api\/bo\/workforce\/training\/(?:academy\/results|catalog|modules|assignments|staff\/[0-9a-f-]{36}|versions\/[0-9a-f-]{36}\/(?:draft|publish)|modules\/[0-9a-f-]{36}\/(?:next-draft|retire)|assignments\/[0-9a-f-]{36}\/signoff|qualifications\/[0-9a-f-]{36}\/revoke)$/.test(normalized)
    || /^\/api\/bo\/workforce\/planning\/check-in-exceptions(?:\/centers|\/[0-9a-f-]{36}(?:\/(?:approve|decline))?)?$/.test(normalized)
    || /^\/api\/bo\/workforce\/planning\/shift-templates\/[0-9a-f-]{36}\/status$/.test(normalized)
    || /^\/api\/bo\/workforce\/planning\/availability\/[0-9a-f-]{36}\/void$/.test(normalized)
    || /^\/api\/bo\/sessions\/[0-9a-f-]+\/registrations$/.test(normalized)
    || /^\/api\/bo\/delivery\/term-weeks\/[0-9a-f-]{36}\/(?:update|delete)$/.test(normalized)
    || /^\/api\/bo\/delivery\/terms\/[0-9a-f-]{36}\/neutralize$/.test(normalized)
    || /^\/api\/bo\/delivery\/(?:learning-spaces|running-classes)\/[0-9a-f-]{36}\/lifecycle$/.test(normalized)
    || /^\/api\/bo\/delivery\/sessions\/[0-9a-f-]{36}\/syllabus-binding$/.test(normalized)
    || /^\/api\/bo\/delivery\/calendar-exclusions\/[0-9a-f-]{36}$/.test(normalized)
    || /^\/api\/bo\/policies\/delivery\/materialization\.v1\/versions\/[0-9a-f-]{36}\/publish$/.test(normalized)
    || /^\/api\/bo\/policies\/delivery\/future_reservation\.v1\/(?:effective|stream|versions)$/.test(normalized)
    || /^\/api\/bo\/policies\/delivery\/future_reservation\.v1\/versions\/[0-9a-f-]{36}\/publish$/.test(normalized)
    || /^\/api\/bo\/policies\/workforce\/(?:AVAILABILITY_WINDOW_V1|PLANNING_WINDOW_V1)\/(?:effective|stream|versions)$/.test(normalized)
    || /^\/api\/bo\/policies\/workforce\/(?:AVAILABILITY_WINDOW_V1|PLANNING_WINDOW_V1)\/versions\/[0-9a-f-]{36}\/publish$/.test(normalized)
    || /^\/api\/bo\/policies\/open_studio\/(?:monthly_path_pass\.v1|bring_a_friend\.v1|public_acquisition\.v1|cancellation\.v1)\/(?:effective|stream|versions)$/.test(normalized)
    || /^\/api\/bo\/policies\/open_studio\/(?:monthly_path_pass\.v1|bring_a_friend\.v1|public_acquisition\.v1|cancellation\.v1)\/versions\/[0-9a-f-]{36}\/publish$/.test(normalized)
    || /^\/api\/bo\/policies\/workforce\/(?:AVAILABILITY_ELIGIBILITY|TIMEKEEPING_ELIGIBILITY)\/(?:effective|stream|versions)$/.test(normalized)
    || /^\/api\/bo\/policies\/workforce\/(?:AVAILABILITY_ELIGIBILITY|TIMEKEEPING_ELIGIBILITY)\/versions\/[0-9a-f-]{36}\/publish$/.test(normalized)
    || /^\/api\/bo\/student-intakes\/[0-9a-f-]{36}\/void$/.test(normalized)
    || /^\/api\/bo\/open-studio\/students\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/lifecycle$/.test(normalized)
    || /^\/api\/bo\/students\/[0-9a-f-]{36}\/lifecycle$/.test(normalized)
    || /^\/api\/bo\/students\/[0-9a-f-]{36}\/pinoria(?:\/companions\/[0-9a-f-]{36}\/feed)?$/.test(normalized)
    || /^\/api\/bo\/identity\/parents\/[0-9a-f-]{36}\/pin\/reset$/.test(normalized)
    || /^\/api\/bo\/billing\/product-plans$/.test(normalized)
    || normalized === "/api/bo/billing/sales"
    || /^\/api\/bo\/billing\/bills\/[0-9a-f-]{36}(?:\/(?:transactions|void))?$/.test(normalized)
    || /^\/api\/bo\/billing\/transactions\/[0-9a-f-]{36}\/void$/.test(normalized)
    || (normalized === "/api/bo/catalog/paths" || /^\/api\/bo\/catalog\/paths\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(normalized))
    || /^\/api\/bo\/catalog\/specialty-(?:families|modules)$/.test(normalized)
    || normalized === "/api/bo/specialty/catalog"
    || /^\/api\/bo\/specialty\/students\/[0-9a-f-]{36}$/.test(normalized)
    || /^\/api\/bo\/specialty\/(?:offers(?:\/[0-9a-f-]{36}\/configure)?|relics|rewards|purchases(?:\/evaluate)?|allocations\/[0-9a-f-]{36}\/(?:claims|complete)|physical-rewards\/[0-9a-f-]{36}\/fulfill)$/.test(normalized)
    || /^\/api\/bo\/policies\/specialty\/(?:purchase\.v1|session_settlement\.v1|completion\.v1|reward\.v1)\/(?:effective|stream|versions)$/.test(normalized)
    || /^\/api\/bo\/policies\/specialty\/(?:purchase\.v1|session_settlement\.v1|completion\.v1|reward\.v1)\/versions\/[0-9a-f-]{36}\/publish$/.test(normalized)
    || /^\/api\/bo\/subscriptions(?:\/[0-9a-f-]{36}\/(?:activate|renew|supersede|cancel|neutralize|service-grants|pauses|renewal-grace|projected-completion))?$/.test(normalized)
    || /^\/api\/bo\/billing\/(?:product-plans|sales|bills\/[0-9a-f-]{36}(?:\/(?:transactions|void))?|transactions\/[0-9a-f-]{36}\/void)$/.test(normalized)
    || /^\/api\/bo\/subscription-pauses\/[0-9a-f-]{36}\/cancel$/.test(normalized)
    || /^\/api\/bo\/renewal-grace\/[0-9a-f-]{36}\/revoke$/.test(normalized)
    || /^\/api\/bo\/enrollments(?:\/(?:bulk-preflight|bulk-place|[0-9a-f-]{36}\/(?:transfer|end)))?$/.test(normalized)
    || /^\/api\/bo\/open-studio\/listings\/[0-9a-f-]{36}\/(?:publish|close|cancel)$/.test(normalized)
    || /^\/api\/bo\/open-studio\/passes\/[0-9a-f-]{36}\/(?:revoke|claim-eligibility)$/.test(normalized);
}

export function requiresTosStaffSession(host: string, pathname: string): boolean {
  if(normalizeHostname(host)===TOS_STAGING_HOSTNAME&&isStudentHouseStagePage(pathname))return true;
  if (tosV4StagingHost(normalizeHostname(host)) &&
      (isPathWithin(pathname, "/tos-v4") || isScopedTosCanonicalPath(pathname))) return true;
  if (![TOS_HOSTNAME, TOS_STAGING_HOSTNAME].includes(normalizeHostname(host))) return false;
  const normalized = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  if (normalized === "/") return true;
  return ["/dashboard", "/schedule", "/availability", "/classroom", "/tasks", "/training", "/open-studio", "/pinoria", "/pinoria-tv", "/tv", "/timesheet", "/earnings", "/check-in", "/info"]
    .some((prefix) => normalized === prefix || normalized.startsWith(prefix + "/"));
}


function isStaffRegistrationPath(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  return normalized === "/staff/register" || normalized === "/api/staff-registration";
}

function isLocalOrPreviewHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname.endsWith(".workers.dev");
}

function isFrameworkAsset(pathname: string): boolean {
  return pathname.startsWith("/_next/");
}

function isPathWithin(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function normalizeHostname(host: string): string {
  return host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}
