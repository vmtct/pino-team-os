"use client";
import { useMemo } from "react";
import { StaffDirectoryWorkspace } from "./StaffDirectoryWorkspace";
import { StaffDossierLiveRead } from "./StaffDossierLiveRead";
import { StaffCurrentProfileLiveRead } from "./StaffCurrentProfileLiveRead";
import { StaffCurrentBankLiveRead } from "./StaffCurrentBankLiveRead";
import { StaffRegistrationSection } from "../../staff/StaffRegistrationSection";
import { useBoCenterSelection } from "../../components/registration/BoCenterSelection";
import type { BoWorkspaceSource } from "../../components/registration/BoRegistrationWorkspace";
import { unifiedBoWorkspaceSource } from "../../architecture/bo-unified-workspace-source";
import { readNativeStaffDirectory } from "@/lib/staff-directory-native-read";
import { adapterError, surfaceSession } from "@/lib/workspace-adapters/session";

/** PAP-1536 / PAP-2411: real scoped List; preserves the existing native TDD and registration tab. */
export function StaffDirectoryLiveEntry({ currentUser, actorId, options }: {
  currentUser: { displayName: string | null }; actorId: string; options: Record<string, string>;
}) {
  const center = useBoCenterSelection();
  const selected = center?.selected ?? "";
  const centerSource = center?.source ?? "centers";
  const validCenter = Boolean(center && !center.loading && !center.error && center.centers.some(c => c.id === selected));
  const centerName = validCenter ? center?.centers.find(c => c.id === selected)?.displayName ?? "" : "";
  const source = useMemo<BoWorkspaceSource>(() => ({
    ...unifiedBoWorkspaceSource,
    staffDetailLive: (record, requested) => validCenter && requested.centerId === selected
      ? <>
        <StaffCurrentProfileLiveRead key={JSON.stringify(["current", actorId, selected, centerSource, record.id])} actorId={actorId} staffMemberId={record.id} centerId={selected} centerSource={centerSource}/>
        <StaffCurrentBankLiveRead key={JSON.stringify(["bank", actorId, selected, centerSource, record.id])} actorId={actorId} staffMemberId={record.id} centerId={selected} centerSource={centerSource}/>
        <StaffDossierLiveRead key={JSON.stringify([actorId, selected, centerSource, record.id])} actorId={actorId} staffMemberId={record.id} centerId={selected} centerSource={centerSource}/>
      </>
      : undefined,
    isModuleReadOnly: key => key === "staffs" || unifiedBoWorkspaceSource.isModuleReadOnly?.(key) === true,
    scopeLabel: (key, requested) => key === "staffs" ? centerName : unifiedBoWorkspaceSource.scopeLabel(key, requested),
    async load(key, fetcher, requested) {
      if (key !== "staffs") return unifiedBoWorkspaceSource.load(key, fetcher, requested);
      if (!validCenter || requested.centerId !== selected) throw adapterError(403);
      const session = surfaceSession("BO", window.location.origin, fetcher, { id: selected, source: centerSource });
      const controller = new AbortController();
      try {
        // The native workspace also cancels every fetch on view/Center/route change.
        return await readNativeStaffDirectory({ session, actorId, centerId: selected, signal: controller.signal });
      } finally {
        controller.abort();
        session.dispose();
      }
    },
  }), [actorId, centerName, centerSource, selected, validCenter]);
  return <StaffDirectoryWorkspace currentUser={currentUser} options={options} centerId={selected}
    source={source} registration={<StaffRegistrationSection embedded />} />;
}
