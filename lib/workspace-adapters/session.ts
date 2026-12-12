import { BoApiError } from "../bo-api-error";
import {m11HoStaffApi} from "../ho-m11-staff-contract";
import {staffExpectedPrincipalHeader} from "../ho-manual-staff-create-client";
import {createM11HoBillsFetcher,m11HoBillsApi} from "../ho-m11-bills-contract";
import { isHoBillsRequest } from "../ho-bills-contract";
import { isGlobalTermsRequest } from "../ho-global-terms-contract";
import { decideHostBoundary, HO_STAGING_HOSTNAME, isBoHostname } from "../host-boundary";
import type { AuthorizationContext } from "../workspace-schema";
import { HO_PRODUCTION_ORIGIN, isHoProductionCentersRead } from "../ho-production-admission";
import {isM11NativePostApi,M11_BO_PROD_HOST} from "../bo-m11-native-be";
import {M11_BILLS,M11_ENROLLMENTS,m11SchoolReadApi} from "../bo-m11-school-contract";
import {M11_PASS_MARKER,M11_PASS_VERSION,M11_PASS_ACTOR,M11_PASS_PERMISSION,m11PassReadApi,m11PassAssignRequest,parseM11PassAssign} from "../bo-m11-pass-contract";
import {M11_MISSION_MARKER,M11_MISSION_VERSION,M11_MISSION_ACTOR,m11MissionReadApi,m11MissionReopenRequest,validM11MissionReopenBody} from "../bo-m11-mission-contract";
import {m11DiaryReadApi} from "../bo-m11-diary-contract";
import {M11_STAFF_MARKER,M11_STAFF_VERSION,m11StaffReadApi} from "../bo-m11-staff-contract";
import {isM11GuestApi,isM11ParentApi} from "../bo-m11-guest-parent-contract";
import type { SurfaceScope } from "./contracts";

export const adapterError = (status: number) => new BoApiError(status, "Không thể truy cập dữ liệu được yêu cầu.", null);
type Principal = { userId: string; permissionKeys: readonly string[] };
export type CenterSource = "centers" | "workforce/planning/bootstrap" | "delivery/calendar-scope";
/** No tokens, Authorization headers, client claims or schema grants accepted here.
 * Existing BFF/Core reauthorizes every operation; this projection controls UI only. */
export function surfaceSession(surface: "BO" | "HO", origin: string | undefined, fetcher: typeof fetch = fetch, center?: { id: string; source: CenterSource }) {
  return createSurfaceSession(surface, origin, fetcher, center, false);
}

/** Explicit PAP-1017 Centers-only transport; the ordinary HO session stays Staging-only. */
export function hoProductionCentersSession(origin: string | undefined, fetcher: typeof fetch = fetch) {
  return createSurfaceSession("HO", origin, fetcher, undefined, true);
}

/** PAP-2715: exact native Staff read adapter; record-only commands retain their own BFF. */
export function hoProductionStaffSession(origin:string|undefined,actorId:string,fetcher:typeof fetch=fetch){return createSurfaceSession("HO",origin,fetcher,undefined,true,null,actorId,false,true);}

export function hoProductionBillsSession(origin:string|undefined,actorId:string,fetcher:typeof fetch=fetch){return createSurfaceSession("HO",origin,createM11HoBillsFetcher(actorId,fetcher),undefined,true,null,actorId,true);}

/** PAP-2706: Posts-only client aperture, server BFF independently requires exact release admission. */
export function boProductionPostSession(origin:string,fetcher:typeof fetch|undefined,center:{id:string;source:CenterSource}){
 return createSurfaceSession("BO",origin,fetcher??fetch,center,false,"posts");
}
export function boProductionGuestSession(origin:string,fetcher:typeof fetch|undefined,center:{id:string;source:CenterSource},expectedActor:string){
 return createSurfaceSession("BO",origin,fetcher??fetch,center,false,"guests",expectedActor);
}
export function boProductionSchoolSession(feature:"enrollments"|"bills",origin:string|undefined,fetcher:typeof fetch|undefined,center:{id:string;source:CenterSource}){return createSurfaceSession("BO",origin,fetcher??fetch,center,false,feature);}
export function boProductionStaffSession(origin:string,fetcher:typeof fetch|undefined,center:{id:string;source:CenterSource},expectedActor:string){return createSurfaceSession("BO",origin,fetcher??fetch,center,false,"staffs",expectedActor);}
export function boProductionDiarySession(origin:string|undefined,fetcher:typeof fetch|undefined,center:{id:string;source:CenterSource},expectedActor:string){return createSurfaceSession("BO",origin,fetcher??fetch,center,false,"classroom-diaries",expectedActor);}
export function boProductionMissionSession(origin:string|undefined,fetcher:typeof fetch|undefined,center:{id:string;source:CenterSource},expectedActor:string){return createSurfaceSession("BO",origin,fetcher??fetch,center,false,"missions",expectedActor);}
export function boProductionPassSession(origin:string|undefined,fetcher:typeof fetch|undefined,center:{id:string;source:CenterSource},expectedActor:string){return createSurfaceSession("BO",origin,fetcher??fetch,center,false,"open-studio-passes",expectedActor);}
function createSurfaceSession(surface: "BO" | "HO", origin: string | undefined, fetcher: typeof fetch, center: { id: string; source: CenterSource } | undefined, productionHo: boolean,productionFeature:"posts"|"guests"|"enrollments"|"bills"|"staffs"|"classroom-diaries"|"missions"|"open-studio-passes"|null=null,expectedActor?:string,productionHoBills=false,productionHoStaff=false) {
  const base = new URL(origin ?? window.location.origin);
  if (productionHo && (surface !== "HO" || base.origin !== HO_PRODUCTION_ORIGIN)) throw adapterError(404);
  if(productionHoStaff&&(!productionHo||!expectedActor||!/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(expectedActor)))throw adapterError(403);
  if(productionFeature&&(surface!=="BO"||base.origin!=="https://"+M11_BO_PROD_HOST||!center))throw adapterError(404);
  if((productionFeature==="guests"||productionFeature==="staffs"||productionFeature==="classroom-diaries"||productionFeature==="missions"||productionFeature==="open-studio-passes")&&(!expectedActor||!/^[-0-9a-f]{36}$/.test(expectedActor)))throw adapterError(403);
  if (base.protocol !== "https:" || base.pathname !== "/" || base.search || base.hash || base.username || base.password ||
      (surface === "BO" ? !isBoHostname(base.hostname) : !productionHo && base.hostname !== HO_STAGING_HOSTNAME) ||
      (typeof window !== "undefined" && window.location.origin !== base.origin)) throw adapterError(404);
  if (surface === "BO" && (!center || !/^[0-9a-f-]{36}$/i.test(center.id))) throw adapterError(403);
  if (center && !["centers", "workforce/planning/bootstrap", "delivery/calendar-scope"].includes(center.source)) throw adapterError(403);
  if (surface === "HO" && center) throw adapterError(403);
  const scope: SurfaceScope = surface === "BO" ? Object.freeze({ surface, centerId: center!.id }) : Object.freeze({ surface });
  const lifetime = new AbortController();
  let principal: Principal | null = null, grants = new Set<string>(), revoked = false, generation = 0, applied = 0;
  const context: AuthorizationContext = Object.freeze({ ...scope, authorize: (permission: string) => !revoked && grants.has(permission) });
  const transport: typeof fetch = async (input, init) => {
    lifetime.signal.throwIfAborted();
    const url = new URL(input instanceof Request ? input.url : String(input), base);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const scopeRead=!!productionFeature&&method==="GET"&&!url.search&&(url.pathname==="/api/bo/context"||url.pathname==="/api/bo/"+center?.source);
    const nativePostRoute=productionFeature==="posts"&&isM11NativePostApi(url,method,center?.id);
    const nativeGuestRoute=productionFeature==="guests"&&isM11GuestApi(url,method,center?.id);
    const guestParentRoute=productionFeature==="guests"&&isM11ParentApi(url,method,center?.id,true);
    const schoolRoute=(productionFeature==="enrollments"||productionFeature==="bills")&&m11SchoolReadApi(url,method,center?.id)?.path===(productionFeature==="enrollments"?M11_ENROLLMENTS:M11_BILLS);
    const staffRoute=productionFeature==="staffs"?m11StaffReadApi(url,method,center?.id):null;
    const diaryRoute=productionFeature==="classroom-diaries"?m11DiaryReadApi(url,method,center?.id):null;
    const missionRead=productionFeature==="missions"?m11MissionReadApi(url,method,center?.id):null;
    const missionWrite=productionFeature==="missions"&&m11MissionReopenRequest(url,method,new Headers(init?.headers),false);
    const passRead=productionFeature==="open-studio-passes"?m11PassReadApi(url,method,center?.id):null;
    const passWrite=productionFeature==="open-studio-passes"&&m11PassAssignRequest(url,method,new Headers(init?.headers),false);
    if(passRead||passWrite){if(!principal||principal.userId!==expectedActor||revoked||!grants.has(M11_PASS_PERMISSION)||passRead?.operation==="parents"&&!grants.has("identity.parent_directory.view"))throw adapterError(403);if(passWrite){try{if(typeof init?.body!=="string")throw Error();parseM11PassAssign(JSON.parse(init.body),center!.id);}catch{throw adapterError(400);}}}
    if(productionFeature&&!scopeRead&&!nativePostRoute&&!nativeGuestRoute&&!guestParentRoute&&!schoolRoute&&!staffRoute&&!diaryRoute&&!missionRead&&!missionWrite&&!passRead&&!passWrite)throw adapterError(404);
    if(missionRead||missionWrite){
      if(!principal||principal.userId!==expectedActor||revoked||!grants.has("student.mission_assignment.view")||missionWrite&&!grants.has("student.mission_assignment.manage")||missionRead?.operation==="learners"&&(!grants.has("student.profile.view")||!grants.has("membership.subscription.view")))throw adapterError(403);
      if(missionWrite){try{if(typeof init?.body!=="string"||!validM11MissionReopenBody(JSON.parse(init.body),center!.id))throw Error();}catch{throw adapterError(400);}}
    }
    if(diaryRoute&&(!principal||principal.userId!==expectedActor||revoked||!grants.has(diaryRoute.permission)))throw adapterError(403);
    if(staffRoute&&(!principal||principal.userId!==expectedActor||revoked||!grants.has("staff.record.view")||!grants.has(staffRoute.permission)))throw adapterError(403);
    if(productionFeature==="guests"&&!scopeRead&&(!principal||principal.userId!==expectedActor||revoked))throw adapterError(403);
    // PAP-1017: only the two existing server-authorized Center reads; no client grant.
    const billRead=productionHoBills&&method==="GET"&&!url.search&&m11HoBillsApi(url.pathname,method);
    const staffDirectoryRead=productionHoStaff&&!url.search&&m11HoStaffApi(url.pathname,method)==="directory";
    if (productionHo && (url.search || !(productionHoBills?url.pathname==="/api/bo/context"&&method==="GET"||billRead:productionHoStaff?isHoProductionCentersRead(url.pathname,method)||staffDirectoryRead:isHoProductionCentersRead(url.pathname, method)))) throw adapterError(404);
    if(staffDirectoryRead&&(!principal||principal.userId!==expectedActor||revoked||!grants.has("team.bo.access")))throw adapterError(403);
    if(billRead&&(!principal||principal.userId!==expectedActor||revoked||!grants.has("billing.view")))throw adapterError(403);
    const admittedHoGlobalTerms = surface === "HO" && !url.search && isGlobalTermsRequest(url.pathname, method);
    const admittedHoBills = surface === "HO" && method === "GET" && !url.search && isHoBillsRequest(url.pathname, method);
    const admittedHoPassInventory = surface === "HO" && method === "GET" && url.pathname === "/api/ho/open-studio/walkin/inventory";
    // PAP-1295: precise HO GLOBAL TermWeek read. The HO BFF still reauthorizes Founder/ACL.
    const admittedHoGlobalTermWeeksRead = surface === "HO" && method === "GET" &&
      url.pathname === "/api/ho/workforce/global-termweeks" && url.search === "";
    // PAP-1255: exact HO read route, explicit canonical Center; Core BFF rechecks Founder/ACL.
    const hoShiftTemplateQuery = url.searchParams.getAll("centerId");
    const admittedHoShiftTemplateRead = surface === "HO" && method === "GET" &&
      url.pathname === "/api/ho/workforce/shift-templates" && hoShiftTemplateQuery.length === 1 &&
      (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(hoShiftTemplateQuery[0]!) || ["ALL","GLOBAL"].includes(hoShiftTemplateQuery[0]!)) &&
      [...url.searchParams.keys()].every(key => key === "centerId");
    const admittedHoDiary = surface === "HO" && method === "GET" && /^\/api\/ho\/learning\/path-diaries(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/mission-links)?)?$/i.test(url.pathname);
    // PAP-1221 / PAP-1207 / MISSION S3: exact Founder Path directory GET, verified
    // by the HO BFF. Never admit a generic HO API wildcard or mutation.
    const admittedHoMissionPathDirectory = surface === "HO" && method === "GET" &&
      url.pathname === "/api/ho/learning/paths" && url.search === "";
    // PAP-1342: exact same-origin Founder Mission detail read for source-owned Diary label.
    const admittedHoMissionDetail = surface === "HO" && method === "GET" && /^\/api\/ho\/learning\/missions\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(url.pathname);
    // PAP-1495 / PAP-1491 SPEC-UNLOCK: only real Founder V2 Catalog GET reads.
    // No BO surrogate, cross-origin auth, writes or generic /api/ho escape.
    const specialtyParams=url.searchParams;
    const admittedHoSpecialtyList=surface==="HO" && method==="GET" &&
      url.pathname==="/api/ho/learning/specialties" &&
      [...specialtyParams.keys()].every(key=>["limit","offset","status","search","pathProgramId"].includes(key) &&
        specialtyParams.getAll(key).length===1);
    const admittedHoSpecialtyOptions=surface==="HO" && method==="GET" && !url.search &&
      url.pathname==="/api/ho/learning/specialties/path-options";
    const admittedHoSpecialtyDetail=surface==="HO" && method==="GET" && !url.search &&
      /^\/api\/ho\/learning\/specialties\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(url.pathname);
    // PAP-1732 / PAP-1491 SPEC-UNLOCK: same-origin Founder History read, exact v7 route and bounded query.
    // The HO BFF/Core independently enforce Founder identity and redaction. Never admit writers or generic descendants.
    const admittedHoSpecialtyHistory=surface==="HO" && method==="GET" &&
      /^\/api\/ho\/learning\/specialties\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/history$/i.test(url.pathname) &&
      [...specialtyParams.keys()].every(key=>["limit","beforeVersion"].includes(key) && specialtyParams.getAll(key).length===1) &&
      (!specialtyParams.has("limit") || (/^[1-9][0-9]*$/.test(specialtyParams.get("limit")!) && Number(specialtyParams.get("limit"))<=50)) &&
      (!specialtyParams.has("beforeVersion") || (/^[1-9][0-9]*$/.test(specialtyParams.get("beforeVersion")!) && Number.isSafeInteger(Number(specialtyParams.get("beforeVersion")))));
    // PAP-2395: exact phase1 HO Staff directory read. No create/receipt or generic HO admission.
    const admittedHoStaffDirectory=surface==="HO"&&method==="GET"&&!url.search&&
      /^\/api\/ho\/staff\/directory(?:\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})?$/.test(url.pathname);
    // PAP-1407 / PAP-220: Founder HO Staff link READ ONLY. Core + HO BFF reauthorize.
    const admittedHoStaffLinkRead = surface === "HO" && method === "GET" && url.search === "" &&
      /^\/api\/ho\/staff-center-links\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(url.pathname);
    // PAP-1207: private Founder History read with bounded query; no generic /api/ho wildcard.
    const admittedHoMissionHistory = surface === "HO" && method === "GET" &&
      /^\/api\/ho\/learning\/missions\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/history$/i.test(url.pathname) &&
      [...url.searchParams.keys()].every(key => ["limit", "cursor"].includes(key) && url.searchParams.getAll(key).length === 1) &&
      (!url.searchParams.has("limit") || (/^[1-9][0-9]*$/.test(url.searchParams.get("limit")!) &&
        Number(url.searchParams.get("limit")) <= 50)) &&
      (!url.searchParams.has("cursor") || /^[A-Za-z0-9_-]{20,2048}$/.test(url.searchParams.get("cursor")!));
    if (url.origin !== base.origin || !(url.pathname.startsWith("/api/bo/") || admittedHoBills || admittedHoGlobalTerms || admittedHoPassInventory || admittedHoGlobalTermWeeksRead || admittedHoShiftTemplateRead || admittedHoDiary || admittedHoMissionDetail || admittedHoMissionPathDirectory || admittedHoMissionHistory || admittedHoStaffDirectory || admittedHoStaffLinkRead || admittedHoSpecialtyList || admittedHoSpecialtyDetail || admittedHoSpecialtyOptions || admittedHoSpecialtyHistory) || url.username || url.password || url.hash ||
        /%2f|%5c|\.\./i.test(url.pathname) || (!productionHo && !nativePostRoute && !nativeGuestRoute && !guestParentRoute && !schoolRoute && !staffRoute && !diaryRoute && !missionRead && !missionWrite && !passRead && !passWrite && decideHostBoundary(base.host, url.pathname, method).action !== "next") ||
        (surface === "HO" && method !== "GET" && !admittedHoGlobalTerms)) throw adapterError(404);
    const headers = new Headers(init?.headers);
    if(productionHoStaff&&headers.has(staffExpectedPrincipalHeader))throw adapterError(403);
    if(staffDirectoryRead)headers.set(staffExpectedPrincipalHeader,expectedActor!);
    if(headers.has(M11_PASS_MARKER)||productionFeature==="open-studio-passes"&&headers.has(M11_PASS_ACTOR))throw adapterError(403);
    if(passRead||passWrite){headers.set(M11_PASS_MARKER,M11_PASS_VERSION);headers.set(M11_PASS_ACTOR,expectedActor!);}
    if(headers.has(M11_MISSION_MARKER)||productionFeature==="missions"&&headers.has(M11_MISSION_ACTOR))throw adapterError(403);
    if(missionRead||missionWrite){headers.set(M11_MISSION_MARKER,M11_MISSION_VERSION);headers.set(M11_MISSION_ACTOR,expectedActor!);}
    if(headers.has(M11_STAFF_MARKER))throw adapterError(403);
    if(staffRoute)headers.set(M11_STAFF_MARKER,M11_STAFF_VERSION);
    if(nativeGuestRoute){if(headers.has("x-pino-expected-actor")&&headers.get("x-pino-expected-actor")!==expectedActor)throw adapterError(403);headers.set("x-pino-expected-actor",expectedActor!);}
    if (["authorization", "cookie", "host", "x-pino-surface"].some(key => headers.has(key))) throw adapterError(403);
    const signal = init?.signal ? AbortSignal.any([init.signal, lifetime.signal]) : lifetime.signal;
    if(schoolRoute&&(!principal||revoked))throw adapterError(403);
    const result = await fetcher(url.toString(), { ...init, method, headers, credentials: "same-origin", cache: "no-store", redirect: "error", signal });
    signal.throwIfAborted();
    const sessionOrScope = url.pathname === "/api/bo/context" || Boolean(center && url.pathname === "/api/bo/" + center.source);
    if (result.status === 401 || (result.status === 403 && sessionOrScope)) { grants.clear(); revoked = true; }
    return result;
  };
  async function json(path: string, signal: AbortSignal): Promise<unknown> {
    const response = await transport("/api/bo/" + path, { signal });
    if (!response.ok) throw adapterError(response.status);
    try { const body: unknown = await response.json(); if (!body || typeof body !== "object" || !("data" in body)) throw Error(); return body.data; }
    catch { throw adapterError(502); }
  }
  async function refresh(signal: AbortSignal) {
    signal.throwIfAborted();
    const current = ++generation;
    const data = await json("context", signal) as Record<string, unknown>;
    // HO uses the existing server HO gate before receiving this BO Core principal.
    if (!data || data.surface !== "BO" || data.entitled !== true || typeof data.userId !== "string" || !data.userId.trim() ||
        !Array.isArray(data.permissionKeys) || data.permissionKeys.some(p => typeof p !== "string")) throw adapterError(403);
    if (expectedActor&&data.userId!==expectedActor||principal && principal.userId !== data.userId) { grants.clear(); revoked = true; throw adapterError(401); }
    if (revoked) throw adapterError(403);
    const next = new Set(data.permissionKeys as string[]);
    if (!next.has("team.bo.access")||productionHoBills&&!next.has("billing.view")) { grants.clear(); revoked = true; throw adapterError(403); }
    if (center) {
      const allowed = await json(center.source, signal);
      const centers = center.source === "centers" ? allowed : (allowed as { centers?: unknown })?.centers;
      if (!Array.isArray(centers) || !centers.some(c => c && typeof c === "object" && c.id === center.id)) { grants.clear(); revoked = true; throw adapterError(403); }
    }
    signal.throwIfAborted();
    if (current < applied) {
      if (principal && next.size === grants.size && [...next].every(key => grants.has(key))) return principal;
      throw adapterError(409);
    }
    applied = current;
    principal = { userId: data.userId, permissionKeys: [...next] }; grants = next;
    return principal;
  }
  return { scope, context, transport, refresh, json, origin: base.origin, get principal() { return principal; },
    revoke: () => { grants.clear(); revoked = true; },
    dispose: () => { grants.clear(); revoked = true; lifetime.abort(); } };
}
export type SurfaceSession = ReturnType<typeof surfaceSession>;
