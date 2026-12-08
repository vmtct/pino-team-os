"use client";
import { useContext, useMemo } from "react";
import { BoRegistrationWorkspace, type BoWorkspaceSource } from "@/app/bo/components/registration/BoRegistrationWorkspace";
import { useBoStagingUser, useBoProductionNativeReadUser } from "@/app/bo/components/registration/BoRuntimeBoundary";
import { useBoCenterSelection } from "@/app/bo/components/registration/BoCenterSelection";
import { boCenterModuleScope, boScopedModuleHref } from "@/app/bo/components/registration/BoGlobalCenterPolicy";
import { TddHostMenu } from "@/app/components/workspace-adapters/SurfaceWorkspace";
import { BoModuleFactory, type BoModuleReadAdapter } from "./BoModuleFactory";
import { unifiedBoWorkspaceSource } from "./bo-unified-workspace-source";
import { assertBoProductionNativeReadScope } from "@/lib/bo-production-native-read";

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
  const currentUser = stagingUser ?? nativeReadUser;
  const productionRead = !stagingUser && !!nativeReadUser;
  const center = useBoCenterSelection();
  const selected = center?.selected ?? "";
  const options = useMemo(() => ({ centerId: selected }), [selected]);
  const authorizedIds = center?.centers.map(c => c.id) ?? [];
  const source = useMemo<BoWorkspaceSource>(() => ({
    ...unifiedBoWorkspaceSource,
    routeForModule: (key: string) => {
      const href = unifiedBoWorkspaceSource.routeForModule?.(key) ?? "/bo?module=" + encodeURIComponent(key);
      return boScopedModuleHref(href, key, selected, authorizedIds);
    },
  }), [selected, center?.centers]);
  const productionReadSource = useMemo<BoWorkspaceSource>(() => ({
    modules: { [moduleKey]: unifiedBoWorkspaceSource.modules[moduleKey] },
    readOnly: true,
    allowStudentCreate: false,
    scopeLabel: (key, opts) => unifiedBoWorkspaceSource.scopeLabel(key, opts),
    routeForModule: key => key === moduleKey ? boScopedModuleHref("/bo/" + moduleKey, key, selected, authorizedIds) : "/bo",
    async load(key, fetcher, requestedOptions) {
      assertBoProductionNativeReadScope(moduleKey, key, selected, authorizedIds, requestedOptions.centerId);
      return unifiedBoWorkspaceSource.load(key, fetcher, { centerId: selected });
    },
  }), [moduleKey, selected, center?.centers]);
  if (currentUser && boCenterModuleScope(moduleKey) === "CENTER") {
    const blocked = !center || center.loading || Boolean(center.error) || !selected ||
      !authorizedIds.includes(selected);
    const message = center?.error || (center?.loading ? "Đang xác thực danh sách cơ sở…" :
      "Chọn trung tâm tại góc trên trái để xem dữ liệu Workforce.");
    return <BoRegistrationWorkspace currentUser={currentUser} source={productionRead ? productionReadSource : source} moduleKey={moduleKey}
      options={options} content={blocked ? <WorkforceCenterPending message={message}
        denied={Boolean(center?.error)} /> : undefined} />;
  }
  if (currentUser) return <BoRegistrationWorkspace currentUser={currentUser} source={unifiedBoWorkspaceSource} moduleKey={moduleKey} />;
  return <BoModuleFactory moduleKey={moduleKey} adapter={adapter} />;
}
