"use client";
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
import { isBoM11RetiredUiPath } from "@/lib/team-m11-product-scope";
import {M11_BO_SHELL_MODULES,m11BoShellKey} from "@/lib/team-m11-shell-admission";
import {openingEvidenceBoModule} from "@/lib/opening-evidence-host-contract";
import { nativePayrollModule } from "@/lib/bo-native-payroll-route";
import { boProductionNativeReadPath, isBoProductionNativeReadModule } from "@/lib/bo-production-native-read";

// Keep Production's existing destinations and content dispatch. Staging-only
// adapters and aliases are not enabled by adopting the shared presentation.
const destinations = boNavigation.flatMap(group => group.items.flatMap(item => [
  ...(item.href && item.href !== "/bo/open-studio-passes" && item.href !== "/bo/piner-posts" && item.href !== "/bo/guests" && item.href !== "/bo/mytime-workshops" && item.href !== "/bo/enrollments" ? [{ href: item.href, label: item.label, group: group.label }] : []),
  ...(item.children ?? []).filter(child => child.href !== item.href).map(child => ({ ...child, group: group.label })),
])).filter(item => !isBoM11RetiredUiPath(item.href)).map(item => item.href === "/bo/training" ? {...item,label:"Training Assignment"} : item);
const destinationKey = (href: string) => href === "/bo" ? "overview" : href.slice("/bo/".length);
const productionSource: BoWorkspaceSource = {
  modules: Object.fromEntries(destinations.map(item => [destinationKey(item.href), { label: item.label, group: item.group, fields: [] }])),
  routeForModule: key => destinations.find(item => destinationKey(item.href) === key)?.href ?? "/bo",
  scopeLabel: () => "",
  load: async () => { throw Error("Application chrome cannot load module data"); },
};

// These existing admitted direct pages have their own content adapters. Register
// presentation destinations only; never call those adapters from the outer shell.
const directModules = {
  enrollments: { label: "Lịch học", group: "SCHOOL", fields: [] },
  "pinoria-wish-events": { label: "Wish Events", group: "Pinoria", fields: [] },
  "opening-evidence": { label: "Mở lớp & ca", group: "SCHOOL", fields: [] },
  "classroom-diaries": { label: "Nhật ký lớp học", group: "SCHOOL", fields: [] },
  "sales/leads": { label: "Leads", group: "Operations", fields: [] },
  "open-studio-passes": { label: "Pass Trạm Nghệ Thuật", group: "Open Studio", fields: [] },
  "payroll-daily": { label: "Bảng lương ngày", group: "WORKFORCE", fields: [] },
  "payroll-exceptions": { label: "Ngoại lệ & thêm giờ", group: "WORKFORCE", fields: [] },
};
const stagingSource: BoWorkspaceSource = {
  ...unifiedBoWorkspaceSource,
  modules: { ...unifiedBoWorkspaceSource.modules, ...directModules },
  routeForModule: key => Object.hasOwn(directModules, key) ? "/bo/" + key : unifiedBoWorkspaceSource.routeForModule!(key),
};

/** One BO chrome owner for content-only and workspace-owning routes on both hosts. */
export function BoApplicationShell({ currentUser, staging, productionNativeReads = false, shellPath, children }: {
  currentUser: Pick<BoShellContext, "displayName" | "email">;
  staging: boolean;
  productionNativeReads?: boolean;
  shellPath?:string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const query = useSearchParams();
  const center = useBoCenterSelection();
  const centerId = staging && !center?.loading && !center?.error ? center?.selected ?? "" : "";
  const [accountsCenter, setAccountsCenter] = useState<string | null>(null);
  const [postsCenter, setPostsCenter] = useState<string | null>(null);
  useEffect(() => {
    if (!centerId) return;
    const controller = new AbortController();
    void canOpenAfterschoolAccounts(centerId, controller.signal).then(allowed => {
      if (!controller.signal.aborted) setAccountsCenter(allowed ? centerId : null);
    });
    return () => {
      controller.abort();
      setAccountsCenter(null);
    };
  }, [centerId]);
  const showAccounts = Boolean(centerId && accountsCenter === centerId);
  useEffect(() => {
    if (!centerId) return;
    const controller = new AbortController();
    void canOpenPosts(centerId, controller.signal).then(allowed => {
      if (!controller.signal.aborted) setPostsCenter(allowed ? centerId : null);
    });
    return () => { controller.abort(); setPostsCenter(null); };
  }, [centerId]);
  const showPosts = Boolean(centerId && postsCenter === centerId);
  const [guestsCenter,setGuestsCenter]=useState<string|null>(null);
  useEffect(()=>{
    if(!centerId)return;
    const ctl=new AbortController();
    void canOpenGuests(centerId,ctl.signal).then(allowed=>{if(!ctl.signal.aborted)setGuestsCenter(allowed?centerId:null);});
    return ()=>{ctl.abort();setGuestsCenter(null);};
  },[centerId]);
  const showGuests=Boolean(centerId&&guestsCenter===centerId);
  const [workshopCenter,setWorkshopCenter]=useState<string|null>(null);
  useEffect(()=>{
    if(!centerId||!staging)return;
    const ctl=new AbortController();
    void canOpenWorkshop("BO",centerId,ctl.signal).then(allowed=>{if(!ctl.signal.aborted)setWorkshopCenter(allowed?centerId:null);});
    return ()=>{ctl.abort();setWorkshopCenter(null);};
  },[centerId,staging]);
  const showWorkshop=Boolean(staging&&centerId&&workshopCenter===centerId);
  const scopedSource = useMemo<BoWorkspaceSource>(() => ({
    ...stagingSource,
    modules: {
      ...stagingSource.modules,
      ...(showAccounts ? {"afterschool-accounts": { label: "Tài khoản", group: "SCHOOL", fields: [] }} : {}),
      ...(showPosts ? {"piner-posts": { label: "Posts", group: "Piner App", fields: [] }} : {}),
      ...(showGuests ? {"guests": {label:"Khách",group:"Operations",fields:[]}} : {}),
      ...(showWorkshop ? {"mytime-workshops": {label:"Workshop MyTime",group:"Operations",fields:[]}} : {}),
    },
    routeForModule: key => key === "classes" ? "/bo/running-classes"+(centerId?"?"+new URLSearchParams({centerId}):"") : key === "afterschool-accounts" && showAccounts
      ? "/bo/afterschool-accounts?" + new URLSearchParams({ centerId })
      : key === "piner-posts" && showPosts ? "/bo/piner-posts?" + new URLSearchParams({ centerId })
      : key==="guests"&&showGuests ? "/bo/guests?"+new URLSearchParams({centerId})
      : key==="mytime-workshops"&&showWorkshop ? "/bo/mytime-workshops?"+new URLSearchParams({centerId})
      : key === "enrollments" && centerId ? "/bo/enrollments?" + new URLSearchParams({centerId})
      : boScopedModuleHref(stagingSource.routeForModule!(key), key,
        center?.selected ?? "", center?.centers.map(item => item.id) ?? []),
  }), [center?.selected, center?.centers, centerId, showAccounts, showPosts, showGuests, showWorkshop]);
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
    : pathname==="/bo/running-classes"?"classes":pathname==="/bo/workforce/staffs"?"staffs":nativePayrollModule(pathname) ?? openingEvidenceBoModule(pathname) ?? pathname.slice("/bo/".length);
  if(shellPath&&!staging){
    const approvedCenter=!center?.loading&&!center?.error&&center?.centers.some(c=>c.id===center.selected)?center.selected:"";
    const source:BoWorkspaceSource={
      modules:Object.fromEntries(M11_BO_SHELL_MODULES.map(([path,label,group])=>[m11BoShellKey(path),{label,group,fields:[]}])),
      routeForModule:key=>{
        const path=M11_BO_SHELL_MODULES.find(([p])=>m11BoShellKey(p)===key)?.[0]??"/bo";
        return path+(approvedCenter?"?"+new URLSearchParams({centerId:approvedCenter}).toString():"");
      },
      fullDocumentNavigation:true,readOnly:true,scopeLabel:()=>"",load:async()=>{throw Error("Deferred shell has no domain reader");},
    };
    return <BoRegistrationWorkspace shellOnly currentUser={currentUser} moduleKey={m11BoShellKey(shellPath)} source={source} content={children}/>;
  }
  return <BoRegistrationWorkspace shellOnly currentUser={currentUser}
    moduleKey={staging ? stagingKey : productionKey}
    source={staging ? scopedSource : productionScopedSource}
    content={<BoContentCenterBoundary staging={staging} productionNativeRead={productionNativeReads && boProductionNativeReadPath(pathname)}>{children}</BoContentCenterBoundary>} />;
}
