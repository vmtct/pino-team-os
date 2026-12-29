"use client";
import {ChecklistNavContext} from "@/app/shared/checklist/ChecklistNavContext";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { LogoutButton } from "@/app/components/tos-shell/LogoutButton";
import Image from "next/image";
import { boNavigation } from "@/app/bo/navigation";
import Link from "next/link";
import { hoRecordId } from "@/lib/ho-routes";
import { readScopedStudentRecordRoute } from "@/lib/bo-student-detail-route";
import type { BoModule } from "@/lib/bo-registration";
import { TddRenderer, type TddStage } from "@/app/components/workspace-renderer/Renderer";
import { SurfaceWorkspace, TddHostMenu, type SurfaceWorkspaceProps } from "@/app/components/workspace-adapters/SurfaceWorkspace";
import type { FieldSchema } from "@/lib/workspace-schema";
import readApi from "@/public/bo-authority-source/school-adapters.js";
import { defaultTable, norm, type BoRecord, type BoTableState } from "@/lib/bo-registration";
import { BoApplicationShellContext } from "../../shell/BoApplicationShellContext";
import { BoCenterSwitcher } from "./BoCenterSwitcher";
import { pinoLocalizedLabel, pinoLocaleSearchMatches, pinoLocaleStorageKey, type PinoLanguage } from "@/lib/pino-nav-locale";
import { PinoNavLocaleContext, LocalizedModuleTitle } from "@/lib/pino-nav-locale-context";
import { BoDataTable } from "./BoDataTable";
import { BoQuickView } from "./BoQuickView";
import { BoTimekeepingInlineEditor } from "./BoTimekeepingInlineEditor";
import { BoStudentLatestSubscription } from "./BoStudentLatestSubscription";
import { BoStudentCreate } from "./BoStudentCreate";
import { BoWorkforceShiftPlanCreate } from "./BoWorkforceShiftPlanCreate";
import { BoFullDetail } from "./BoFullDetail";
import { RunningClassCreateDrawer } from "../../running-classes/RunningClassDraftControls";
import { classPropertyFields } from "../../running-classes/running-class-presentation";
import type { RunningClassProvider } from "../../running-classes/running-class-provider";
import type { ClassCreate } from "../../running-classes/running-class-draft";
import type { ClassEditCommand } from "../../running-classes/running-class-presentation";
import type { RunningClassReview } from "../../running-classes/running-class-review";
import { BoTableSettings, type BoSavedView } from "./BoTableSettings";
export type BoWorkspaceSource = { hideAudit?: boolean; modules: Record<string, BoModule>; load: (key: string, fetcher: typeof fetch, options: Record<string, string>) => Promise<BoRecord[]>; scopeLabel: (key: string, options: Record<string, string>) => string; surface?: "ho"; readOnly?: boolean; ephemeral?: boolean; allowStudentCreate?: boolean; runningClassReview?: RunningClassReview; runningClassLive?: RunningClassProvider; runningClassChecklistActorId?: string; staffDetailLive?: (record:BoRecord,options:Record<string,string>)=>React.ReactNode; staffDetailReview?: (record:BoRecord,options:Record<string,string>,onSaved:(record:BoRecord,rows:BoRecord[])=>void)=>React.ReactNode; isModuleReadOnly?: (key: string) => boolean; routeForModule?: (key: string) => string; loadRecordDetails?: (key: string, record: BoRecord, fetcher: typeof fetch) => Promise<BoRecord> };
type WorkspaceSnapshot = { table: BoTableState; views: BoSavedView[]; activeView: string | null };
type Context = { displayName: string | null };
const icons: Record<string, string> = { students: "◉", classes: "▦", subscriptions: "▤", enrollments: "↗", visits: "◷", staffs: "◉", termWeeks: "▦", timekeeping: "◷", salaryPeriods: "▤", worlds: "◈", catalog: "▦", sets: "▤", users: "◉", roles: "▣", audits: "≡" };
/** One React owner for every live /bo table, drawer and detail. No prototype JS executes. */
export function BoRegistrationWorkspace<F extends readonly FieldSchema[] = readonly FieldSchema[]>({ currentUser, moduleKey = "students", options = {}, source = readApi, content, headerContent, tdd, tddAdapter, shellOnly = false }: { shellOnly?: boolean; tddAdapter?: SurfaceWorkspaceProps<F>; tdd?: TddStage<F>; source?: BoWorkspaceSource; currentUser: Context; moduleKey?: string; options?: Record<string, string>; content?: React.ReactNode; headerContent?: React.ReactNode }) {
  if (tdd && tddAdapter) throw Error("Choose one TDD controller");
  if (tddAdapter && (tddAdapter.adapter.schema.key !== moduleKey || !Object.hasOwn(source.modules, moduleKey) || tddAdapter.adapter.schema.surface !== (source.surface === "ho" ? "HO" : "BO"))) throw Error("TDD workspace adapter mismatch");
  if (tddAdapter && (source.readOnly || source.isModuleReadOnly?.(moduleKey)) && tddAdapter.adapter.mutation) throw Error("Read-only workspace cannot admit mutations");
  if (tdd && (tdd.props.schema.key !== moduleKey || !Object.hasOwn(source.modules, moduleKey) || tdd.props.schema.surface !== (source.surface === "ho" ? "HO" : "BO"))) throw Error("TDD workspace adapter mismatch");
  if (tdd && (source.readOnly || source.isModuleReadOnly?.(moduleKey)) && (tdd.props.schema.capabilities.edit || tdd.props.schema.capabilities.create)) throw Error("Read-only workspace cannot admit write capabilities");
  const key = Object.hasOwn(source.modules, moduleKey) ? moduleKey : "students";
  return <BoWorkspace shellOnly={shellOnly} source={source} key={key + JSON.stringify(options)} moduleKey={key} options={options} currentUser={currentUser} content={tddAdapter ? <SurfaceWorkspace {...tddAdapter} /> : tdd ? <TddRenderer view={tdd} /> : content} headerContent={headerContent} />;
}
/** A content menu uses the outer controller while keeping its own header slot. */
function BoApplicationMenuSlot({ onMount, children }: { onMount: () => () => void; children: React.ReactNode }) {
  useLayoutEffect(() => onMount(), [onMount]);
  return <>{children}</>;
}
function BoWorkspace({ moduleKey, options, currentUser, source, content, headerContent, shellOnly }: { shellOnly: boolean; source: BoWorkspaceSource; moduleKey: string; options: Record<string, string>; currentUser: Context; content?: React.ReactNode; headerContent?: React.ReactNode }) {
  const ho = source.surface === "ho";
  const checklistNav=useContext(ChecklistNavContext);
  const surface = ho ? "ho" : "bo";
  const inheritedLocale = useContext(PinoNavLocaleContext);
  const [localLanguage, setLocalLanguage] = useState<PinoLanguage>("vi");
  const [languageReady, setLanguageReady] = useState(false);
  const language = inheritedLocale?.surface === surface ? inheritedLocale.language : localLanguage;
  const applicationMenu = useContext(BoApplicationShellContext);
  const inApplicationShell = Boolean(applicationMenu) && !ho;
  const [applicationMenuSlots, setApplicationMenuSlots] = useState(0);
  const attachApplicationMenu = useCallback(() => {
    setApplicationMenuSlots(count => count + 1);
    return () => setApplicationMenuSlots(count => count - 1);
  }, []);
  const readOnly = source.readOnly || source.isModuleReadOnly?.(moduleKey) === true;
  const shiftPlanCreate = moduleKey === "workforce-shift-plans" && !ho;
  const classReview = moduleKey === "classes" && source.ephemeral ? source.runningClassReview : undefined;
  const classLive = moduleKey === "classes" && !source.ephemeral && !ho ? source.runningClassLive : undefined;
  const studentCreate = moduleKey === "students" && (source === readApi || source.allowStudentCreate) && !readOnly;
  const definition = source.modules[moduleKey], [rows, setRows] = useState<BoRecord[]>([]), [loadState, setLoadState] = useState("loading");
  const [retry, setRetry] = useState(0);
  // PAP-2802: a pending/replaced directory load resets the drawer on publication.
  // Only admit Student Create against the current successfully loaded directory.
  const [studentReadyLoad, setStudentReadyLoad] = useState<{source: BoWorkspaceSource; options: Record<string,string>; retry: number; label: string} | null>(null);
  const studentCreateReady = loadState === "ready" && studentReadyLoad?.source === source &&
    studentReadyLoad.options === options && studentReadyLoad.retry === retry && studentReadyLoad.label === definition.label;
  const [classError,setClassError]=useState("");
  const [classPending,setClassPending]=useState(false);
  const [table, setTable] = useState(() => defaultTable(definition.fields)), [page, setPage] = useState(1), [filterOpen, setFilterOpen] = useState(false);
  const [drawer, setDrawer] = useState<BoRecord | "create" | null>(null), [detail, setDetail] = useState<BoRecord | null>(null), [settings, setSettings] = useState<string | null>(null);
  const [undoAvailable, setUndoAvailable] = useState(false);
  const [views, setViews] = useState<BoSavedView[]>([]), [activeView, setActiveView] = useState<string | null>(null);
  const [navSearch, setNavSearch] = useState(""), [collapsed, setCollapsed] = useState<string[]>([]), [mobileOpen, setMobileOpen] = useState(false);
  const [hoNavReady, setHoNavReady] = useState(false);
  // One local browser preference per surface; never changes Center, route or records.
  useEffect(() => {
    // PAP-1726: synthetic/ephemeral TDD exemplars never touch browser storage.
    if (inheritedLocale?.surface === surface || source.ephemeral) return;
    let active = true;
    // Read the browser preference after hydration, without a synchronous effect setState.
    queueMicrotask(() => {
      if (!active) return;
      try {
        const saved = localStorage.getItem(pinoLocaleStorageKey(surface));
        if (saved === "en" || saved === "vi") setLocalLanguage(saved);
      } catch { /* Keep VI if local storage is disabled. */ }
      setLanguageReady(true);
    });
    return () => { active = false; };
  }, [surface, inheritedLocale?.surface, source.ephemeral]);
  useEffect(() => {
    if (!languageReady || inheritedLocale?.surface === surface || source.ephemeral) return;
    try { localStorage.setItem(pinoLocaleStorageKey(surface), localLanguage); }
    catch { /* Local state still works. */ }
  }, [surface, localLanguage, languageReady, inheritedLocale?.surface, source.ephemeral]);
  const [hoRecordNotFound, setHoRecordNotFound] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const parentReadOnly = moduleKey === "parents";
  const [detailRetry, setDetailRetry] = useState(0);
  const history = useRef<WorkspaceSnapshot[]>([]), future = useRef<WorkspaceSnapshot[]>([]), tableRef = useRef(table), viewsRef = useRef(views), activeViewRef = useRef(activeView), returnScroll = useRef(0), returnTableScroll = useRef({ left: 0, top: 0 }), returnSubject = useRef<string | null>(null), restorePending = useRef(false), sidebar = useRef<HTMLElement>(null);
  useEffect(() => { tableRef.current = table; viewsRef.current = views; activeViewRef.current = activeView; }, [table, views, activeView]);
  // HO sidebar state survives client route transitions but is never shared with BO.
  useEffect(() => {
    if (!ho || source.ephemeral) return;
    try {
      const state = JSON.parse(sessionStorage.getItem("pino:ho:sidebar:v1") || "{}") as {collapsed?:unknown;search?:unknown};
      if (Array.isArray(state.collapsed)) setCollapsed(state.collapsed.filter((x):x is string => typeof x === "string" && Object.values(source.modules).some(m => m.group === x)).slice(0,10));
      if (typeof state.search === "string") setNavSearch(state.search.slice(0,100));
    } catch { /* storage unavailable or invalid; continue with defaults */ }
    setHoNavReady(true);
  }, [ho, source]);
  useEffect(() => {
    if (!ho || !hoNavReady || source.ephemeral) return;
    try { sessionStorage.setItem("pino:ho:sidebar:v1", JSON.stringify({collapsed,search:navSearch})); } catch { /* keep navigation working when storage is unavailable */ }
  }, [ho,hoNavReady,collapsed,navSearch,source.ephemeral]);
  const scopedStudentDetail = !ho && !source.ephemeral && moduleKey === "students" && Boolean(options.centerId);
  function syncRecordFromUrl(data: BoRecord[]) {
    if (scopedStudentDetail) {
      const route=readScopedStudentRecordRoute(window.location.search,options.centerId!);
      const row=route.id?data.find(record=>record.id===route.id):undefined;
      setDrawer(route.detail?null:row??null);
      setDetail(route.detail?row??null:null);
      setHoRecordNotFound(route.invalid||Boolean(route.id&&!row));
      return;
    }
    const rawTarget = new URL(window.location.href).searchParams.get("record");
    const target = classReview ? rawTarget === classReview.fixtureId ? rawTarget : null : source.ephemeral && moduleKey === "staffs" && rawTarget === "STAFF-DIRECTORY-MOCK-001" ? rawTarget : hoRecordId(rawTarget);
    const row = target ? data.find(r => r.id === target) : undefined;
    const showStaffDetail = (moduleKey === "staffs" || Boolean(classReview?.checklist)) && new URL(window.location.href).searchParams.get("surface") === "detail";
    setDrawer(showStaffDetail ? null : row ?? null);
    setDetail(showStaffDetail ? row ?? null : null);
    setHoRecordNotFound(Boolean(target && !row));
  }
  function setRecordUrl(id: string | null, staffDetail = false) {
    const url = new URL(window.location.href);
    if (id && (!classReview || id === classReview.fixtureId)) url.searchParams.set("record", id); else url.searchParams.delete("record");
    if (scopedStudentDetail) { url.searchParams.set("centerId", options.centerId!); if (id && staffDetail) url.searchParams.set("surface","detail"); else url.searchParams.delete("surface"); }
    if (moduleKey === "staffs" || classReview?.checklist) { if (id && staffDetail && (!classReview || id===classReview.fixtureId)) url.searchParams.set("surface","detail"); else url.searchParams.delete("surface"); if(classReview?.checklist)url.searchParams.delete("tab"); }
    window.history.pushState(null, "", url.pathname + url.search + url.hash);
    setHoRecordNotFound(false);
  }
  const drawerId = drawer !== "create" ? drawer?.id ?? null : null;
  useEffect(() => {
    if (!ho || !drawerId || !source.loadRecordDetails) return;
    const row = rows.find(record => record.id === drawerId);
    if (!row) return;
    const controller = new AbortController();
    const fetcher: typeof fetch = (input,init) => fetch(input,{...init,signal:init?.signal ? AbortSignal.any([init.signal,controller.signal]) : controller.signal});
    setDetailLoading(true); setDetailError("");
    void source.loadRecordDetails(moduleKey,row,fetcher).then(full => {
      if (controller.signal.aborted) return;
      if (full.id !== drawerId) throw new Error("Directory detail identity mismatch");
      setDrawer(current => current && current !== "create" && current.id === drawerId ? full : current);
      setDetailLoading(false);
    }).catch(error => {
      if (controller.signal.aborted) return;
      setDetailError(error instanceof Error ? error.message : "Không thể tải chi tiết.");
      setDetailLoading(false);
    });
    return () => controller.abort();
  }, [ho,drawerId,source,moduleKey,rows,detailRetry]);
  useEffect(() => {
    if (loadState !== "ready") return;
    const onBack = () => syncRecordFromUrl(rows);
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate",onBack);
  }, [ho,loadState,rows]);

  useEffect(() => {
    // Specialized screens own their Core reads: the generic school adapter must not
    // fetch an unused second table or create unrelated generic drawers.
    if (shellOnly) return;
    if (content) { document.title = definition.label + (ho ? " · PINO Head Office" : " · PINO BO"); return; }
    const cancel = new AbortController();
    setLoadState("loading"); setRows([]); setDrawer(null); setDetail(null); if (moduleKey === "students") setStudentReadyLoad(null);
    // Cancellation and the adapter timeout both apply. Unmounted/stale module reads never publish.
    const fetcher: typeof fetch = (input, init) => fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([cancel.signal, init.signal]) : cancel.signal });
    void source.load(moduleKey, fetcher, options).then(data => { if (!cancel.signal.aborted) { setRows(data); setLoadState("ready"); if (moduleKey === "students") setStudentReadyLoad({source, options, retry, label: definition.label}); syncRecordFromUrl(data); } }).catch((error: unknown) => { if (!cancel.signal.aborted) { setRows([]); setLoadState(error instanceof Error ? error.message : "Không thể tải dữ liệu."); } });
    document.title = definition.label + (ho ? " · PINO Head Office" : " · PINO BO");
    return () => cancel.abort();
  }, [moduleKey, definition.label, options, source, retry, ho, content, shellOnly]);
  function update(patch: Partial<BoTableState>) { history.current.push({ table: structuredClone(tableRef.current), views: structuredClone(viewsRef.current), activeView: activeViewRef.current }); history.current = history.current.slice(-60); future.current = []; setUndoAvailable(true); setTable(t => ({ ...t, ...patch })); setPage(1); setActiveView(null); }
  function undo(redo = false) { const source = redo ? future : history, target = redo ? history : future, previous = source.current.pop(); if (!previous) return; target.current.push({ table: structuredClone(tableRef.current), views: structuredClone(viewsRef.current), activeView: activeViewRef.current }); setUndoAvailable(Boolean(history.current.length)); setTable(previous.table); setViews(previous.views); setPage(1); setActiveView(previous.activeView); }
  const undoRef = useRef(undo); useEffect(() => { undoRef.current = undo; });
  useEffect(() => { const key = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || (e.target instanceof Element && e.target.closest("input,textarea,select"))) return; e.preventDefault(); undoRef.current(e.shiftKey); }; document.addEventListener("keydown", key); return () => document.removeEventListener("keydown", key); }, []);
  useEffect(() => {
    if (!mobileOpen) return;
    const origin = document.activeElement as HTMLElement | null, prev = document.body.style.overflow;
    document.body.style.overflow = "hidden"; sidebar.current?.querySelector<HTMLButtonElement>(".nav-collapse-actions button:not(:disabled)")?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMobileOpen(false); if (e.key === "Tab") { const items = [...sidebar.current!.querySelectorAll<HTMLElement>('button:not(:disabled), input, a[href]')].filter(e => e.getClientRects().length); if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items.at(-1)?.focus(); } else if (!e.shiftKey && document.activeElement === items.at(-1)) { e.preventDefault(); items[0]?.focus(); } } };
    document.addEventListener("keydown", key); return () => { document.removeEventListener("keydown", key); document.body.style.overflow = prev; origin?.focus(); };
  }, [mobileOpen]);
  // PAP-1447 / Epic PAP-1097: route-only Self Directory uses canonical BO navigation.
  // Keep its TDD/Core loader outside the legacy and Workforce module registries.
  const selfNav = !ho
    ? boNavigation.find(group => group.label === "Pinoria")?.items.find(item => item.href === "/bo/pinoria-avatars")
    : undefined;
  const visibleModules=source.hideAudit ? Object.fromEntries(Object.entries(source.modules).filter(([key])=>key!=="audits")) : ho&&!checklistNav&&moduleKey!=="checklist"?Object.fromEntries(Object.entries(source.modules).filter(([key])=>key!=="checklist")):source.modules;
  const navModules = selfNav && !Object.hasOwn(source.modules, "pinoria-avatars")
    ? { ...visibleModules, "pinoria-avatars": { label: selfNav.label, group: "PINORIA", fields: [] } }
    : visibleModules;
  const groups = [...new Set(Object.values(navModules).map(m => m.group))];
  const allCollapsed = groups.length > 0 && groups.every(group => collapsed.includes(group));
  function menu(id: string) { if (inApplicationShell) return applicationMenu!(id); return <button type="button" className="mobile-menu lab-menu" id={id} aria-label="Mở menu" aria-expanded={mobileOpen} aria-controls="sidebar" onClick={event => { event.currentTarget.focus({ preventScroll: true }); setMobileOpen(v => !v); }}>☰</button>; }
  function back() { restorePending.current = true; setDetail(null); setRecordUrl(null); }
  useLayoutEffect(() => { if (detail || !restorePending.current) return; restorePending.current = false; window.scrollTo(0, returnScroll.current); const scroll = document.getElementById("table-scroll"); if (scroll) { scroll.scrollLeft = returnTableScroll.current.left; scroll.scrollTop = returnTableScroll.current.top; } document.querySelector<HTMLElement>('[data-open="' + returnSubject.current + '"]')?.focus({ preventScroll: true }); }, [detail]);
  const userLabel = currentUser.displayName || "Tài khoản";
  let scope = ""; try { scope = source.scopeLabel(moduleKey, options); } catch { /* adapter renders the invalid range error, with no fallback data */ }

  const liveReady=Boolean(classLive && loadState==="ready" && classLive.state().loaded);
  const livePending=Boolean(classLive && (classPending || classLive.state().pending));
  async function runLiveClass(operation:()=>Promise<BoRecord>,kind:"create"|"edit"|"retry"){
    if(!classLive||classPending)throw Error("Running Class chưa sẵn sàng.");
    setClassPending(true);setClassError("");
    try{
      const updated=await operation();
      if(!classLive.state().loaded)throw Error("Phạm vi lớp đã thay đổi.");
      setRows(classLive.list());setLoadState("ready");
      if(kind==="edit")setDetail(current=>current?.id===updated.id?updated:current);
      else {setDrawer(updated);setDetail(null);setRecordUrl(updated.id);}
    }catch(error){
      setRows([]);setDrawer(null);setDetail(null);setLoadState("Không thể xác nhận dữ liệu lớp.");
      setClassError(error instanceof Error?error.message:"Không thể xác nhận thao tác.");throw error;
    }finally{setClassPending(false);}
  }
  const createLive=(command:ClassCreate)=>runLiveClass(()=>classLive!.create(command),"create");
  const editLive=(command:ClassEditCommand)=>runLiveClass(()=>classLive!.edit(command),"edit");
  const workspaceContent = <>{shellOnly && applicationMenuSlots === 0 ? menu("bo-application-menu-btn") : null}{content ? content : detail ? <><BoFullDetail key={detail.id} module={definition} moduleKey={moduleKey} record={detail} mobileMenu={menu("detail-menu-btn")} onBack={back}
        reviewOnly={source.ephemeral && moduleKey === "students"}
        staffReviewOnly={source.ephemeral === true && moduleKey === "staffs"}
        staffDetailLiveContent={!ho && source.ephemeral !== true && moduleKey === "staffs" ? source.staffDetailLive?.(detail, options) : undefined}
        staffDetailContent={source.ephemeral===true&&moduleKey==="staffs"&&source.staffDetailReview?source.staffDetailReview(detail,options,(updated,nextRows)=>{if(updated.id!==detail.id)return;setRows(nextRows);setDetail(current=>current?.id===updated.id?updated:current);}):undefined}
        runningClassReview={classReview}
        initialTab={classReview?.checklist ? ({detail:"Detail",enrollment:"Enrollment",checklist:"Checklist",history:"Lịch Sử"} as Record<string,string>)[new URL(window.location.href).searchParams.get("tab")??"detail"] : undefined}
        onTabChanged={classReview?.checklist&&detail.id===classReview.fixtureId ? next=>{const u=new URL(window.location.href);const tab=({"Detail":"detail","Enrollment":"enrollment","Checklist":"checklist","Lịch Sử":"history"} as Record<string,string>)[next];if(!tab)return;u.searchParams.set("record",detail.id);u.searchParams.set("surface","detail");u.searchParams.set("tab",tab);window.history.replaceState(null,"",u.pathname+u.search);} : undefined}
        runningClassLive={liveReady?classLive:undefined}
        runningClassChecklistActorId={liveReady?source.runningClassChecklistActorId:undefined}
        runningClassLiveEditable={!readOnly&&Boolean(classLive?.writable)&&!livePending}
        onRunningClassLiveEdit={editLive}
        onRunningClassSaved={classReview ? (updated:BoRecord)=>{setRows(classReview.list());setDetail(updated);} : undefined}
        onStudentRenamed={!source.ephemeral && !ho && moduleKey === "students" ? nextName => {
          setRows(rows => rows.map(row => row.id === detail.id ? { ...row, name: nextName } : row));
          setDetail(row => row && row.id === detail.id ? { ...row, name: nextName } : row);
        } : undefined}
        enableStudentSubscriptions={!ho && moduleKey === "students"} />{!source.ephemeral && !ho && moduleKey === "timekeeping" ? <BoTimekeepingInlineEditor key={detail.id + ":" + String(detail.status ?? "") + ":" + String(detail.latestCorrectionId ?? "")} record={detail} onSaved={updated => { setRows(current => current.map(row => row.id === updated.id ? updated : row)); setDetail(current => current && current.id === updated.id ? updated : current); }} /> : null}</> : <section id="list-screen"><div className="page-heading"><div className="page-heading-left">{menu("menu-btn")}<h1><LocalizedModuleTitle label={definition.label} moduleKey={moduleKey} /></h1></div><div className="heading-actions">{!readOnly ? <button id="settings-btn" type="button" className="settings-trigger" title="Cài đặt bảng" aria-label="Cài đặt bảng" onClick={() => setSettings("home")}>☷</button> : null}{!readOnly && !parentReadOnly && (moduleKey !== "classes" || Boolean(classReview) || (liveReady&&classLive?.writable&&!livePending)) ? <button id="add-record" type="button" className="primary-btn" disabled={studentCreate && !studentCreateReady} onClick={() => { if (!studentCreate || studentCreateReady) setDrawer("create"); }}><span>＋</span> Tạo mới</button> : null}{shiftPlanCreate ? <button id="add-shift-plan" type="button" className="primary-btn" onClick={() => setDrawer("create")}>＋ Tạo Shift Plan</button> : null}</div></div>{headerContent ?? null}{classLive && (classError||livePending) ? <div role="status" className="settings-hint">{classError || "Đang xác nhận thao tác Running Class."} {classLive.state().pending && (classLive.state().recovery==="READBACK"||classLive.state().recovery==="SAME_CREATE") ? <button type="button" className="secondary-btn" disabled={classPending} onClick={()=>{void runLiveClass(()=>classLive.retry(),"retry").catch(()=>{});}}>Kiểm tra lại thao tác</button> : classLive.state().pending ? "Cần đối soát thao tác chưa xác định trước khi ghi tiếp." : null}</div> : null}{classLive && !liveReady && !classPending && !classLive.state().pending ? <button type="button" className="secondary-btn" onClick={()=>{setClassError("");setRetry(n=>n+1);}}>Tải lại danh sách</button> : null}{scope ? <p className="settings-hint">{scope}</p> : null}{hoRecordNotFound ? <p role="status" className="settings-hint">Bản ghi trong liên kết không còn trong danh sách hoặc không có quyền xem.</p> : null}{ho && loadState !== "loading" && loadState !== "ready" ? <button type="button" className="secondary-btn" onClick={() => setRetry(n => n + 1)}>Thử lại</button> : null}<BoDataTable legacyStyles={ho} hideViewTabs={moduleKey === "staffs" && Boolean(headerContent)} minimal={readOnly} module={definition} rows={rows} loadState={loadState} value={table} update={update} page={page} setPage={setPage} selected={typeof drawer === "object" ? drawer?.id : undefined} onOpen={record => { setDrawer(record); setRecordUrl(record.id); if (ho) { setDetailLoading(Boolean(source.loadRecordDetails)); setDetailError(""); } }} onSettings={setSettings} filterOpen={filterOpen} setFilterOpen={setFilterOpen} views={views} changeViews={next => { update({}); setViews(next); }} activeView={activeView} applyView={view => { update(view?.state ?? defaultTable(definition.fields)); setActiveView(view?.id ?? null); }} reset={() => update(defaultTable(definition.fields))} undo={() => undo()} canUndo={undoAvailable} /></section>}</>;
  const overlays = <>
    {drawer === "create" && classReview ? <RunningClassCreateDrawer catalog={classReview.catalog} selectedCenterId={classReview.selectedCenterId} onClose={()=>setDrawer(null)} onCreate={command=>{const created=classReview.create(command);setRows(classReview.list());setDrawer(created);setRecordUrl(created.id);}} /> : drawer === "create" && liveReady && classLive?.writable ? <RunningClassCreateDrawer catalog={classLive.catalog()} selectedCenterId={options.centerId} onClose={()=>setDrawer(null)} onCreate={createLive}/> : drawer === "create" && shiftPlanCreate ? <BoWorkforceShiftPlanCreate key={options.centerId ?? ""} selectedCenterId={options.centerId} onClose={() => setDrawer(null)} onCreated={() => { setDrawer(null); setRetry(n => n + 1); }} /> : drawer === "create" && studentCreate ? <BoStudentCreate onClose={() => setDrawer(null)} onCreated={() => { setDrawer(null); setRetry(n => n + 1); }} /> : drawer ? <BoQuickView moduleKey={moduleKey} legacyStyles={ho} detailLoading={ho && detailLoading} detailError={ho ? detailError : ""} onRetryDetail={() => setDetailRetry(x => x + 1)} onTimekeepingSaved={!source.ephemeral && !ho && moduleKey === "timekeeping" ? updated => { setRows(current => current.map(row => row.id === updated.id ? updated : row)); setDrawer(current => current && current !== "create" && current.id === updated.id ? updated : current); } : undefined} extraSection={!ho && moduleKey === "students" && drawer !== "create" ? <BoStudentLatestSubscription key={drawer.id+":"+options.centerId} studentId={drawer.id} centerId={!source.ephemeral ? options.centerId ?? "" : ""} /> : undefined} key={typeof drawer === "string" ? "create" : drawer.id} module={classReview || liveReady ? {...definition,fields:classPropertyFields} : definition} record={drawer === "create" ? null : classReview ? classReview.properties(drawer.id) : liveReady && classLive ? classLive.properties(drawer.id) ?? null : drawer} onClose={() => { setDrawer(null); setRecordUrl(null); }} onDetail={() => { if (drawer === "create") return; returnScroll.current = window.scrollY; const scroll = document.getElementById("table-scroll"); returnTableScroll.current = { left: scroll?.scrollLeft ?? 0, top: scroll?.scrollTop ?? 0 }; returnSubject.current = drawer.id; setDetail(drawer); setDrawer(null); if(scopedStudentDetail||moduleKey==="staffs"||classReview?.checklist)setRecordUrl(drawer.id,true);else setRecordUrl(null); window.scrollTo(0, 0); }} /> : null}

    {settings ? <BoTableSettings screen={settings} setScreen={setSettings} onClose={() => setSettings(null)} fields={definition.fields} rows={rows} value={table} update={update} views={views} setViews={next => { update({}); setViews(next); }} applyView={view => { update(view.state); setActiveView(view.id); }} /> : null}
</>;
  return <PinoNavLocaleContext.Provider value={{ surface, language }}><TddHostMenu.Provider value={menu}>{inApplicationShell ? <>{workspaceContent}{overlays}</> : <><div id="app" data-surface={ho ? "ho" : undefined} data-bo-runtime="react" data-bo-module={moduleKey}><aside ref={sidebar} className={"sidebar " + (mobileOpen ? "show" : "")} id="sidebar">{ho ? <><div className="brand"><Image className="ho-brand-logo" src="https://assets.pinohouse.art/core/Pino%20Logo.png" alt="PINO House" width={46} height={46} unoptimized /><div className="brand-type"><strong>PINO House</strong><small>Head Office</small></div></div></> : <BoCenterSwitcher />}<div className="sidebar-finder"><label className="nav-query"><span>⌕</span><input id="nav-search" aria-label="Tìm module" placeholder="Tìm module..." autoComplete="off" value={navSearch} onChange={e => setNavSearch(e.target.value)} /></label><div className="nav-collapse-actions"><button type="button" id="pino-nav-toggle-all" title={allCollapsed ? "Mở tất cả nhóm" : "Thu tất cả nhóm"} aria-label={allCollapsed ? "Mở tất cả nhóm" : "Thu tất cả nhóm"} aria-expanded={!allCollapsed} onClick={() => setCollapsed(allCollapsed ? [] : groups)}>{allCollapsed ? "⊞" : "⊟"}</button><button type="button" id="pino-locale-toggle" title={language === "vi" ? "Switch to English" : "Chuyển sang Tiếng Việt"} aria-label={language === "vi" ? "Switch to English" : "Chuyển sang Tiếng Việt"} onClick={() => setLocalLanguage(value => value === "vi" ? "en" : "vi")}>{language === "vi" ? "EN" : "VI"}</button></div></div><nav id="lab-nav" className="nav-scroll" aria-label="Module">{groups.map(group => { const items = Object.entries(navModules).filter(([id, m]) => m.group === group && (pinoLocaleSearchMatches(surface, id, m.label, navSearch) || norm(group).includes(norm(navSearch)) || norm(pinoLocalizedLabel(surface, "Nav Group", group, group, language)).includes(norm(navSearch)))), expanded = Boolean(navSearch) || !collapsed.includes(group); return items.length ? <section className="nav-group" key={group}><button type="button" className="nav-group-toggle" aria-expanded={expanded} onClick={() => setCollapsed(c => c.includes(group) ? c.filter(g => g !== group) : [...c, group])}><span>{pinoLocalizedLabel(surface, "Nav Group", group, group, language)}</span><span className="nav-group-caret">{expanded ? "⌄" : "›"}</span></button>{expanded ? <div className="nav-group-links">{items.map(([key, m]) => (ho ? <Link className={"nav-link " + (key === moduleKey ? "active" : "")} aria-current={key === moduleKey ? "page" : undefined} href={source.routeForModule?.(key) ?? "/ho/centers"} prefetch={false} key={key} onClick={() => setMobileOpen(false)}><span className="nav-icon">{icons[key] || "▦"}</span><span className="nav-title">{pinoLocalizedLabel(surface, "Nav Item", key, m.label, language)}</span></Link> : <Link prefetch={false} className={"nav-link " + (key === moduleKey ? "active" : "")} aria-current={key === moduleKey ? "page" : undefined} href={selfNav && key === "pinoria-avatars" ? (selfNav.href ?? "/bo/pinoria-avatars") : source.routeForModule?.(key) ?? (key === "students" ? "/bo" : "/bo?module=" + key)} key={key} onClick={() => setMobileOpen(false)}><span className="nav-icon">{icons[key] || "▦"}</span><span className="nav-title">{pinoLocalizedLabel(surface, "Nav Item", key, m.label, language)}</span></Link>))}</div> : null}</section> : null; })}</nav><div className="sidebar-footer"><div className="avatar">{userLabel[0]}</div><div><strong>{userLabel}</strong><small>PINO House</small></div>{ho ? <LogoutButton /> : <span className="user-options">···</span>}</div></aside>

    <button type="button" className={"mobile-shade " + (mobileOpen ? "show" : "")} id="nav-scrim" aria-label="Đóng menu" onClick={() => setMobileOpen(false)} /><div className="shell"><main className="workspace" id="workspace">{shellOnly ? <BoApplicationShellContext.Provider value={id => <BoApplicationMenuSlot onMount={attachApplicationMenu}>{menu(id)}</BoApplicationMenuSlot>}>{workspaceContent}</BoApplicationShellContext.Provider> : workspaceContent}</main></div>{overlays}</div></>}</TddHostMenu.Provider></PinoNavLocaleContext.Provider>;

}
