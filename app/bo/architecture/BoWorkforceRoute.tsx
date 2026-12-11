"use client";
import { useContext, useMemo } from "react";
import { BoRegistrationWorkspace, type BoWorkspaceSource } from "@/app/bo/components/registration/BoRegistrationWorkspace";
import { useBoStagingUser, useBoProductionNativeReadUser,useBoM11WorkforceUser } from "@/app/bo/components/registration/BoRuntimeBoundary";
import { useBoCenterSelection } from "@/app/bo/components/registration/BoCenterSelection";
import { boCenterModuleScope, boScopedModuleHref } from "@/app/bo/components/registration/BoGlobalCenterPolicy";
import { TddHostMenu } from "@/app/components/workspace-adapters/SurfaceWorkspace";
import { BoModuleFactory, type BoModuleReadAdapter } from "./BoModuleFactory";
import { unifiedBoWorkspaceSource } from "./bo-unified-workspace-source";
import { createBoProductionNativeReadSource } from "./bo-production-native-read-source";
import { BoWorkforceAssignmentReadOnlyContext } from "@/app/bo/components/registration/BoWorkforceAssignmentNoteEditor";

function WorkforceCenterPending({ message, denied }: { message: string; denied: boolean }) {
  const menu = useContext(TddHostMenu);
  return <section aria-label="Chọn cơ sở cho Workforce">{menu("workforce-center-menu-btn")}
    <p role={denied ? "alert" : "status"}>{message}</p>
  </section>;
}
export function BoWorkforceRoute({ moduleKey, adapter }: { moduleKey: string; adapter: BoModuleReadAdapter }) {
  // The two explicitly admitted Production readers are not Staging review users.
  const stagingUser = useBoStagingUser();
  const nativeReadUser = useBoProductionNativeReadUser(moduleKey);
  const m11User=useBoM11WorkforceUser(moduleKey);
  const currentUser = stagingUser ?? m11User ?? nativeReadUser;
  const productionRead = !stagingUser && !m11User && !!nativeReadUser;
  const center = useBoCenterSelection();
  const selected = center?.selected ?? "";
  const options = useMemo(() => ({ centerId: selected }), [selected]);
  const authorizedIds = center?.centers.map(c => c.id) ?? [];
  const source = useMemo<BoWorkspaceSource>(() => ({
    ...unifiedBoWorkspaceSource,
    ...(m11User?{async load(key:string,fetcher:typeof fetch,requestedOptions:Record<string,string>){if(key!==moduleKey||!selected||!authorizedIds.includes(selected)||requestedOptions.centerId!==selected)throw Error("M11_WORKFORCE_SCOPE_DENIED");return unifiedBoWorkspaceSource.load(key,fetcher,{centerId:selected});}}:{}),
    routeForModule: (key: string) => {
      const href = unifiedBoWorkspaceSource.routeForModule?.(key) ?? "/bo?module=" + encodeURIComponent(key);
      return boScopedModuleHref(href, key, selected, authorizedIds);
    },
  }), [selected, center?.centers,m11User,moduleKey]);
  const productionReadSource = useMemo(() => productionRead
    ? createBoProductionNativeReadSource(moduleKey, selected, authorizedIds) : null,
    [productionRead, moduleKey, selected, center?.centers]);
  if (currentUser && boCenterModuleScope(moduleKey) === "CENTER") {
    const blocked = !center || center.loading || Boolean(center.error) || !selected ||
      !authorizedIds.includes(selected);
    const message = center?.error || (center?.loading ? "Đang xác thực danh sách cơ sở…" :
      "Chọn trung tâm tại góc trên trái để xem dữ liệu Workforce.");
    return <BoWorkforceAssignmentReadOnlyContext.Provider value={productionRead}><BoRegistrationWorkspace currentUser={currentUser} source={productionReadSource ?? source} moduleKey={moduleKey}
      options={options} content={blocked ? <WorkforceCenterPending message={message}
        denied={Boolean(center?.error)} /> : undefined} /></BoWorkforceAssignmentReadOnlyContext.Provider>;
  }
  if (currentUser) return <BoRegistrationWorkspace currentUser={currentUser} source={unifiedBoWorkspaceSource} moduleKey={moduleKey} />;
  return <BoModuleFactory moduleKey={moduleKey} adapter={adapter} />;
}
