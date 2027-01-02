"use client";
import {BoStagingPresentation} from "../components/registration/BoStagingPresentation";
import {menuHints,type MenuHints} from "@/lib/bo-menu-hints";
import { useEffect, useMemo, useState } from "react";
import { canOpenAfterschoolAccounts } from "../afterschool-accounts/accounts-nav-access";
import { canOpenPosts } from "../piner-posts/posts-nav-access";
import { canOpenGuests } from "../mytime-guests/nav-access";
import {canOpenWorkshop} from "@/app/components/mytime-workshop/nav-access";
import { usePathname, useSearchParams } from "next/navigation";
import type { BoShellContext } from "@/lib/bo-shell-gate";
import { BoRegistrationWorkspace, type BoWorkspaceSource } from "../components/registration/BoRegistrationWorkspace";
import { boScopedModuleHref } from "../components/registration/BoGlobalCenterPolicy";
import { BoContentCenterBoundary, useBoCenterSelection } from "../components/registration/BoCenterSelection";
import { unifiedBoWorkspaceSource } from "../architecture/bo-unified-workspace-source";
import { boNavigation } from "../navigation";
import {openingEvidenceBoModule} from "@/lib/opening-evidence-host-contract";
import { nativePayrollModule } from "@/lib/bo-native-payroll-route";
import { boProductionNativeReadPath, isBoProductionNativeReadModule } from "@/lib/bo-production-native-read";

// Keep Production's existing destinations and content dispatch. Staging-only
// adapters and aliases are not enabled by adopting the shared presentation.
const destinations = boNavigation.flatMap(group => group.items.flatMap(item => [
  ...(item.href && item.href !== "/bo/open-studio-passes" && item.href !== "/bo/piner-posts" && item.href !== "/bo/guests" && item.href !== "/bo/mytime-workshops" && item.href !== "/bo/enrollments" ? [{ href: item.href, label: item.label, group: group.label }] : []),
  ...(item.children ?? []).filter(child => child.href !== item.href).map(child => ({ ...child, group: group.label })),
]));
const destinationKey = (href: string) => href === "/bo" ? "overview" : href.slice("/bo/".length);
// PAP-3271: Hide salary/payroll entries from BO sidebar navigation while
// preserving routes, architecture contracts, and timekeeping/extra-time ops.
const hiddenPayrollNavKeys = new Set([
  "workforce/compensation",
  "workforce/payroll",
  "payroll-periods",
]);
const visibleBoModules = <T extends Record<string, unknown>>(modules: T): T =>
  Object.fromEntries(Object.entries(modules).filter(([key]) => !hiddenPayrollNavKeys.has(key))) as T;
const productionSource: BoWorkspaceSource = {
  modules: visibleBoModules(Object.fromEntries(destinations.map(item => [destinationKey(item.href), { label: item.label, group: item.group, fields: [] }]))),
  routeForModule: key => destinations.find(item => destinationKey(item.href) === key)?.href ?? "/bo",
  scopeLabel: () => "",
  load: async () => { throw Error("Application chrome cannot load module data"); },
};

// These existing admitted direct pages have their own content adapters. Register
// presentation destinations only; never call those adapters from the outer shell.
const newsModule = { label: "Bản tin", group: "Workspace", fields: [] };
const otherDirectModules = {
  enrollments: { label: "Lịch học", group: "SCHOOL", fields: [] },
  "pinoria-wish-events": { label: "Wish Events", group: "Pinoria", fields: [] },
  "opening-evidence": { label: "Mở lớp & ca", group: "SCHOOL", fields: [] },
  "classroom-diaries": { label: "Nhật ký lớp học", group: "SCHOOL", fields: [] },
  "sales/leads": { label: "Leads", group: "Operations", fields: [] },
  "open-studio-passes": { label: "Pass Trạm Nghệ Thuật", group: "Open Studio", fields: [] },
  "payroll-daily": { label: "Bảng lương ngày", group: "WORKFORCE", fields: [] },
  "payroll-exceptions": { label: "Ngoại lệ & thêm giờ", group: "WORKFORCE", fields: [] },
};
const directModules = {
  news: newsModule,
  ...otherDirectModules,
};
const stagingSource: BoWorkspaceSource = {
  ...unifiedBoWorkspaceSource,
  modules: { news: newsModule, ...unifiedBoWorkspaceSource.modules, ...otherDirectModules },
  routeForModule: key => Object.hasOwn(directModules, key) ? "/bo/" + key : unifiedBoWorkspaceSource.routeForModule!(key),
};

/** One BO chrome owner for content-only and workspace-owning routes on both hosts. */
// Give active table reads priority over optional menu checks.
const menuFetch: typeof fetch = (input, init) => fetch(input, { ...init, priority: "low" });

export function BoApplicationShell({ currentUser, staging, productionNativeReads = false, children }: {
  currentUser: Pick<BoShellContext, "displayName" | "email">;
  staging: boolean;
  productionNativeReads?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const query = useSearchParams();
  const center = useBoCenterSelection();
  const centerId = staging && !center?.loading && !center?.error ? center?.selected ?? "" : "";
  const [hints,setHints]=useState<MenuHints|null>(null);
  const skip=hints?.centerId===centerId?hints.skip:null;
  useEffect(()=>{
    if(!centerId)return;
    const ctl=new AbortController();
    void menuFetch("/api/bo/context?"+new URLSearchParams({centerId}),{
      signal:ctl.signal,credentials:"same-origin",cache:"no-store",redirect:"error"
    }).then(r=>r.ok?r.json():null).catch(()=>null).then(value=>{
      if(!ctl.signal.aborted)setHints(menuHints(centerId,value));
    });
    return ()=>{ctl.abort();setHints(null)};
  },[centerId]);
  const [accountsCenter, setAccountsCenter] = useState<string | null>(null);
  const [postsCenter, setPostsCenter] = useState<string | null>(null);
  useEffect(() => {
    if (!centerId) return;
    const controller = new AbortController();
    void canOpenAfterschoolAccounts(centerId, controller.signal, menuFetch).then(allowed => {
      if (!controller.signal.aborted) setAccountsCenter(allowed ? centerId : null);
    });
    return () => {
      controller.abort();
      setAccountsCenter(null);
    };
  }, [centerId]);
  const showAccounts = Boolean(centerId && accountsCenter === centerId);
  useEffect(() => {
    if (!centerId||!skip||skip.posts) return;
    const controller = new AbortController();
    void canOpenPosts(centerId, controller.signal, menuFetch).then(allowed => {
      if (!controller.signal.aborted) setPostsCenter(allowed ? centerId : null);
    });
    return () => { controller.abort(); setPostsCenter(null); };
  }, [centerId,skip]);
  const showPosts = Boolean(centerId && postsCenter === centerId);
  const [guestsCenter,setGuestsCenter]=useState<string|null>(null);
  useEffect(()=>{
    if(!skip||skip.guests||!centerId)return;
    const ctl=new AbortController();
    void canOpenGuests(centerId,ctl.signal, menuFetch).then(allowed=>{if(!ctl.signal.aborted)setGuestsCenter(allowed?centerId:null);});
    return ()=>{ctl.abort();setGuestsCenter(null);};
  },[centerId,skip]);
  const showGuests=Boolean(centerId&&guestsCenter===centerId);
  const [workshopCenter,setWorkshopCenter]=useState<string|null>(null);
  useEffect(()=>{
    if(!skip||skip.workshop||!centerId||!staging)return;
    const ctl=new AbortController();
    void canOpenWorkshop("BO",centerId,ctl.signal, menuFetch).then(allowed=>{if(!ctl.signal.aborted)setWorkshopCenter(allowed?centerId:null);});
    return ()=>{ctl.abort();setWorkshopCenter(null);};
  },[centerId,staging,skip]);
  const showWorkshop=Boolean(staging&&centerId&&workshopCenter===centerId);
  const scopedSource = useMemo<BoWorkspaceSource>(() => ({
    ...stagingSource,
    hideAudit: !skip || skip.audit,
    modules: visibleBoModules({
      ...stagingSource.modules,
      ...(centerId ? {"training-results":{label:"Kết quả đào tạo",group:"WORKFORCE",fields:[]}} : {}),
      ...(showAccounts ? {"afterschool-accounts": { label: "Tài khoản", group: "SCHOOL", fields: [] }} : {}),
      ...(showPosts ? {"piner-posts": { label: "Posts", group: "Piner App", fields: [] }} : {}),
      ...(showGuests ? {"guests": {label:"Khách",group:"Operations",fields:[]}} : {}),
      ...(showWorkshop ? {"mytime-workshops": {label:"Workshop MyTime",group:"Operations",fields:[]}} : {}),
    }),
    routeForModule: key => key === "training-results" ? "/bo/training-results?"+new URLSearchParams({centerId}) : key === "classes" ? "/bo/running-classes"+(centerId?"?"+new URLSearchParams({centerId}):"") : key === "afterschool-accounts" && showAccounts
      ? "/bo/afterschool-accounts?" + new URLSearchParams({ centerId })
      : key === "piner-posts" && showPosts ? "/bo/piner-posts?" + new URLSearchParams({ centerId })
      : key==="guests"&&showGuests ? "/bo/guests?"+new URLSearchParams({centerId})
      : key==="mytime-workshops"&&showWorkshop ? "/bo/mytime-workshops?"+new URLSearchParams({centerId})
      : key === "enrollments" && centerId ? "/bo/enrollments?" + new URLSearchParams({centerId})
      : boScopedModuleHref(stagingSource.routeForModule!(key), key,
        center?.selected ?? "", center?.centers.map(item => item.id) ?? []),
  }), [center?.selected, center?.centers, centerId, showAccounts, showPosts, showGuests, showWorkshop, skip]);
  const productionScopedSource = useMemo<BoWorkspaceSource>(() => ({
    ...productionSource,
    routeForModule: key => {
      const href = productionSource.routeForModule!(key);
      return productionNativeReads && isBoProductionNativeReadModule(key) && !center?.loading && !center?.error
        ? boScopedModuleHref(href, key, center?.selected ?? "", center?.centers.map(c => c.id) ?? [])
        : href;
    },
  }), [productionNativeReads, center?.loading, center?.error, center?.selected, center?.centers]);
  const productionDestination = destinations.find(item => item.href === pathname)
    ?? destinations.filter(item => item.href !== "/bo" && pathname.startsWith(item.href + "/"))
      .sort((left, right) => right.href.length - left.href.length)[0];
  const productionKey = destinationKey(productionDestination?.href ?? "/bo");
  const stagingKey = pathname === "/bo" || pathname === "/bo/"
    ? query.get("module") ?? "students"
    : pathname === "/bo/news" || pathname.startsWith("/bo/news/")
    ? "news"
    : pathname==="/bo/running-classes"?"classes":pathname==="/bo/workforce/staffs"?"staffs":nativePayrollModule(pathname) ?? openingEvidenceBoModule(pathname) ?? pathname.slice("/bo/".length);
  return <BoStagingPresentation.Provider value={staging}><BoRegistrationWorkspace shellOnly currentUser={currentUser}
    moduleKey={staging ? stagingKey : productionKey}
    source={staging ? scopedSource : productionScopedSource}
    content={<BoContentCenterBoundary staging={staging} productionNativeRead={productionNativeReads && boProductionNativeReadPath(pathname)}>{children}</BoContentCenterBoundary>} /></BoStagingPresentation.Provider>;
}
