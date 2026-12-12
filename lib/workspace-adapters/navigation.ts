import {M11_HO_DIARY_PAGE,m11HoDiaryPage} from "../ho-m11-diary-contract";
import {M11_HO_STAFF_PAGE,m11HoStaffPage} from "../ho-m11-staff-contract";
import { HO_PAGE_PATHS, hoRecordId } from "../ho-routes";
import { BO_LEGACY_QUERY_MODULES, BO_TARGET_ROUTES, currentBoModuleHref } from "../bo-url-contract";
import { decideHostBoundary, HO_STAGING_HOSTNAME, isBoHostname } from "../host-boundary";
import type { TableQuery, FieldSchema } from "../workspace-schema";
import {m11HoLearningFeature,m11HoLearningPage,type M11HoLearningFeature} from "../ho-m11-learning-contract";
import {M11_HO_TERMS_PAGE,m11HoTermsPage,M11_HO_TERM_WEEKS_PAGE,m11HoTermWeeksPage} from "../ho-m11-terms-contract";
import {M11_HO_BILLS_PAGE,m11HoBillsPage} from "../ho-m11-bills-contract";
import { HO_PRODUCTION_ORIGIN } from "../ho-production-admission";
import {M11_GUEST_PAGE,m11GuestParentPageQuery} from "../bo-m11-guest-parent-contract";
import {M11_WORKSHOP_PAGE,m11DirectoryPage} from "../bo-m11-directory-contract";
import {M11_BILLS,M11_ENROLLMENTS,m11SchoolPage} from "../bo-m11-school-contract";
import {M11_PASS_PAGE,m11PassPage} from "../bo-m11-pass-contract";
import {M11_MISSION_PAGE,m11MissionPage} from "../bo-m11-mission-contract";
import {M11_DIARY_PAGE,m11DiaryPage} from "../bo-m11-diary-contract";
import {nativePostId} from "../../app/bo/piner-posts/native-post-query";

export type AdapterLocation<F extends readonly FieldSchema[]> = { readonly kind: "table" | "drawer" | "detail"; readonly recordId?: string; readonly tab: string; readonly query: TableQuery<F> };
export type AdapterNavigation<F extends readonly FieldSchema[]> = {
  readonly read: () => AdapterLocation<F>;
  readonly change: (state: AdapterLocation<F>, replace?: boolean) => void;
  readonly subscribe: (listener: () => void) => () => void;
  readonly capture: (recordId: string) => void; readonly restore: () => void;
};
/** URL keeps existing record links; owned history state carries tab/query/stage.
 * No route creation, redirect, cross-surface navigation or auth inference. */
export function browserTddNavigation<F extends readonly FieldSchema[]>(surface:"BO"|"HO",moduleKey:string,initialQuery:TableQuery<F>):AdapterNavigation<F>{
 return createBrowserTddNavigation(surface,moduleKey,initialQuery,false);
}
/** PAP-2706: Guest-only navigation on the native renderer. No auth inference or legacy alias. */
export function boProductionGuestNavigation<F extends readonly FieldSchema[]>(initialQuery:TableQuery<F>):AdapterNavigation<F>{
 return createBrowserTddNavigation("BO","guests",initialQuery,true);
}
export function boProductionWorkshopNavigation<F extends readonly FieldSchema[]>(initialQuery:TableQuery<F>):AdapterNavigation<F>{return createBrowserTddNavigation("BO","mytime-workshops",initialQuery,false,true);}
export function boProductionSchoolNavigation<F extends readonly FieldSchema[]>(moduleKey:"enrollments"|"bills",initialQuery:TableQuery<F>):AdapterNavigation<F>{return createBrowserTddNavigation("BO",moduleKey,initialQuery,false,false,true);}
export function boProductionDiaryNavigation<F extends readonly FieldSchema[]>(initialQuery:TableQuery<F>):AdapterNavigation<F>{return createBrowserTddNavigation("BO","classroom-diaries",initialQuery,false,false,false,true);}
export function boProductionMissionNavigation<F extends readonly FieldSchema[]>(initialQuery:TableQuery<F>):AdapterNavigation<F>{return createBrowserTddNavigation("BO","missions",initialQuery,false,false,false,false,true);}
export function boProductionPassNavigation<F extends readonly FieldSchema[]>(initialQuery:TableQuery<F>):AdapterNavigation<F>{return createBrowserTddNavigation("BO","open-studio-passes",initialQuery,false,false,false,false,false,true);}
export function hoProductionBillsNavigation<F extends readonly FieldSchema[]>(initialQuery:TableQuery<F>):AdapterNavigation<F>{return createBrowserTddNavigation("HO","bills",initialQuery,false,false,false,false,false,false,true);}
export function hoProductionLearningNavigation<F extends readonly FieldSchema[]>(feature:M11HoLearningFeature,initialQuery:TableQuery<F>):AdapterNavigation<F>{return createBrowserTddNavigation("HO",feature,initialQuery,false,false,false,false,false,false,false,feature);}
export function hoProductionTermsNavigation<F extends readonly FieldSchema[]>(initialQuery:TableQuery<F>):AdapterNavigation<F>{return createBrowserTddNavigation("HO","globalTerms",initialQuery,false,false,false,false,false,false,false,null,true);}
export function hoProductionTermWeeksNavigation<F extends readonly FieldSchema[]>(initialQuery:TableQuery<F>):AdapterNavigation<F>{return createBrowserTddNavigation("HO","termWeeks",initialQuery,false,false,false,false,false,false,false,null,false,true);}
export function hoProductionDiaryNavigation<F extends readonly FieldSchema[]>(initialQuery:TableQuery<F>):AdapterNavigation<F>{return createBrowserTddNavigation("HO","classroomDiaries",initialQuery,false,false,false,false,false,false,false,null,false,false,true);}
export function hoProductionStaffNavigation<F extends readonly FieldSchema[]>(initialQuery:TableQuery<F>):AdapterNavigation<F>{return createBrowserTddNavigation("HO","staffs",initialQuery,false,false,false,false,false,false,false,null,false,false,false,true);}
function createBrowserTddNavigation<F extends readonly FieldSchema[]>(surface: "BO" | "HO", moduleKey: string, initialQuery: TableQuery<F>,productionGuest:boolean,productionWorkshop=false,productionSchool=false,productionDiary=false,productionMission=false,productionPass=false,productionHoBills=false,productionHoLearning:M11HoLearningFeature|null=null,productionHoTerms=false,productionHoTermWeeks=false,productionHoDiary=false,productionHoStaff=false): AdapterNavigation<F> {
  if(productionPass&&(surface!=="BO"||moduleKey!=="open-studio-passes"||location.origin!=="https://bo.pinohouse.art"||location.pathname!==M11_PASS_PAGE||!m11PassPage(M11_PASS_PAGE,new URLSearchParams(location.search))))throw Error("TDD navigation route mismatch");
  if(productionMission&&(surface!=="BO"||moduleKey!=="missions"||location.origin!=="https://bo.pinohouse.art"||location.pathname!==M11_MISSION_PAGE||!m11MissionPage(M11_MISSION_PAGE,new URLSearchParams(location.search))))throw Error("TDD navigation route mismatch");
  if(productionDiary&&(surface!=="BO"||moduleKey!=="classroom-diaries"||location.origin!=="https://bo.pinohouse.art"||location.pathname!==M11_DIARY_PAGE||!m11DiaryPage(M11_DIARY_PAGE,new URLSearchParams(location.search))))throw Error("TDD navigation route mismatch");
  if(productionSchool&&(surface!=="BO"||!["enrollments","bills"].includes(moduleKey)||location.origin!=="https://bo.pinohouse.art"||location.pathname!==(moduleKey==="bills"?M11_BILLS:M11_ENROLLMENTS)||!m11SchoolPage(location.pathname,new URLSearchParams(location.search))))throw Error("TDD navigation route mismatch");
  if(productionWorkshop&&(surface!=="BO"||moduleKey!=="mytime-workshops"||location.origin!=="https://bo.pinohouse.art"||location.pathname!==M11_WORKSHOP_PAGE||!m11DirectoryPage(M11_WORKSHOP_PAGE,new URLSearchParams(location.search))))throw Error("TDD navigation route mismatch");
  if(productionGuest&&(surface!=="BO"||moduleKey!=="guests"||location.origin!=="https://bo.pinohouse.art"||location.pathname!==M11_GUEST_PAGE||!m11GuestParentPageQuery(M11_GUEST_PAGE,new URLSearchParams(location.search))))throw Error("TDD navigation route mismatch");
  const productionHo = surface === "HO" && location.origin === HO_PRODUCTION_ORIGIN;
  if(productionHoBills&&(!productionHo||moduleKey!=="bills"||location.pathname!==M11_HO_BILLS_PAGE||!m11HoBillsPage(new URLSearchParams(location.search))))throw Error("TDD navigation route mismatch");
  if(productionHoLearning&&(!productionHo||moduleKey!==productionHoLearning||m11HoLearningFeature(location.pathname)!==productionHoLearning||!m11HoLearningPage(location.pathname,new URLSearchParams(location.search))))throw Error("TDD navigation route mismatch");
  if(productionHoTerms&&(!productionHo||moduleKey!=="globalTerms"||location.pathname!==M11_HO_TERMS_PAGE||!m11HoTermsPage(new URLSearchParams(location.search))))throw Error("TDD navigation route mismatch");
  if(productionHoTermWeeks&&(!productionHo||moduleKey!=="termWeeks"||location.pathname!==M11_HO_TERM_WEEKS_PAGE||!m11HoTermWeeksPage(new URLSearchParams(location.search))))throw Error("TDD navigation route mismatch");
  if(productionHoDiary&&(!productionHo||moduleKey!=="classroomDiaries"||location.pathname!==M11_HO_DIARY_PAGE||!m11HoDiaryPage(new URLSearchParams(location.search))))throw Error("TDD navigation route mismatch");
  if(productionHoStaff&&(!productionHo||moduleKey!=="staffs"||location.pathname!==M11_HO_STAFF_PAGE||!m11HoStaffPage(new URLSearchParams(location.search))))throw Error("TDD navigation route mismatch");
  if (productionHo && moduleKey !== "centers"&&!productionHoBills&&!productionHoLearning&&!productionHoTerms&&!productionHoTermWeeks&&!productionHoDiary&&!productionHoStaff) throw Error("TDD navigation route mismatch");
  const known = surface === "HO" ? Object.hasOwn(HO_PAGE_PATHS, moduleKey) : BO_TARGET_ROUTES.some(v => v.key === moduleKey) || BO_LEGACY_QUERY_MODULES.some(key => key === moduleKey);
  if (!known || (surface === "BO" ? !isBoHostname(location.hostname) : !productionHo && location.hostname !== HO_STAGING_HOSTNAME)) throw Error("TDD navigation route mismatch");
  const route = surface === "HO" ? HO_PAGE_PATHS[moduleKey as keyof typeof HO_PAGE_PATHS]
    : BO_TARGET_ROUTES.find(v => v.key === moduleKey)?.path;
  const expected = new URL(surface === "BO" ? (route && location.pathname === route ? route : currentBoModuleHref(moduleKey, {})) : route ?? "/invalid", location.origin);
  const currentModule = new URLSearchParams(location.search).get("module");
  if (location.pathname !== expected.pathname || (surface === "BO" && expected.pathname === "/bo" && (currentModule ?? "students") !== (expected.searchParams.get("module") ?? "students")) ||
      (!productionHo && !productionGuest && !productionWorkshop && !productionSchool && !productionDiary && !productionMission && !productionPass && decideHostBoundary(location.host, expected.pathname).action !== "next")) throw Error("TDD navigation route mismatch");
  const key = "pino:tdd:" + surface + ":" + moduleKey;
  let focused: HTMLElement | null = null, recordId: string | null = null, scroll = { x: 0, y: 0, left: 0, top: 0 };
  return {
    read() {
      const raw=new URLSearchParams(location.search).get("record");
      const selected = productionGuest||productionWorkshop||productionSchool||productionDiary||productionMission||productionPass||productionHoBills||productionHoLearning||productionHoTerms||productionHoTermWeeks||productionHoDiary||productionHoStaff?(nativePostId(raw)?raw:null):hoRecordId(raw);
      const owned = history.state?.[key] as AdapterLocation<F> | undefined;
      return { kind: selected ? owned?.recordId === selected && owned.kind === "detail" ? "detail" : "drawer" : "table", ...(selected ? { recordId: selected } : {}),
        tab: owned?.recordId === selected && typeof owned.tab === "string" ? owned.tab : "overview", query: owned?.query ?? initialQuery };
    },
    change(state, replace = false) {
      if (!["table", "drawer", "detail"].includes(state.kind) || (state.kind !== "table" && !(productionGuest||productionWorkshop||productionSchool||productionDiary||productionMission||productionPass||productionHoBills||productionHoLearning||productionHoTerms||productionHoTermWeeks||productionHoDiary||productionHoStaff?nativePostId(state.recordId):hoRecordId(state.recordId ?? null)))) throw Error("Invalid selected record");
      const url = new URL(location.href);
      if (state.kind === "table") url.searchParams.delete("record"); else url.searchParams.set("record", state.recordId!);
      history[replace ? "replaceState" : "pushState"]({ ...history.state, [key]: state }, "", url.pathname + url.search + url.hash);
      window.dispatchEvent(new Event(key));
    },
    subscribe(listener) { window.addEventListener("popstate", listener); window.addEventListener(key, listener); return () => { window.removeEventListener("popstate", listener); window.removeEventListener(key, listener); }; },
    capture(id) { recordId = id; focused = document.activeElement instanceof HTMLElement ? document.activeElement : null; const table = document.getElementById("table-scroll"); scroll = { x: window.scrollX, y: window.scrollY, left: table?.scrollLeft ?? 0, top: table?.scrollTop ?? 0 }; },
    restore() { requestAnimationFrame(() => { window.scrollTo(scroll.x, scroll.y); const table = document.getElementById("table-scroll"); if (table) { table.scrollLeft = scroll.left; table.scrollTop = scroll.top; }
      const target = focused?.isConnected ? focused : [...document.querySelectorAll<HTMLElement>("button[data-open]")].find(node => node.dataset.open === recordId); target?.focus({ preventScroll: true }); }); },
  };
}
