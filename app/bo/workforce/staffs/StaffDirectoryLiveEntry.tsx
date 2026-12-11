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
import {readM11StaffCompensation, readNativeStaffDirectory } from "@/lib/staff-directory-native-read";
import { adapterError, surfaceSession,boProductionStaffSession } from "@/lib/workspace-adapters/session";

/** PAP-1536 / PAP-2411: real scoped List; preserves the existing native TDD and registration tab. */
export function StaffDirectoryLiveEntry({ currentUser, actorId, options,productionRead=false }: {
  currentUser: { displayName: string | null }; actorId: string; options: Record<string, string>;productionRead?:boolean;
}) {
  const center = useBoCenterSelection();
  const selected = center?.selected ?? "";
  const centerSource = center?.source ?? "centers";
  const validCenter = Boolean(center && !center.loading && !center.error && center.centers.some(c => c.id === selected));
  const centerName = validCenter ? center?.centers.find(c => c.id === selected)?.displayName ?? "" : "";
  const source = useMemo<BoWorkspaceSource>(() => ({
    ...unifiedBoWorkspaceSource,
    ...(productionRead?{fullDocumentNavigation:true,readOnly:true,staffIncomeLoad:async(staffMemberId:string)=>{
      if(!validCenter)throw adapterError(403);
      const session=boProductionStaffSession(window.location.origin,fetch,{id:selected,source:"centers"},actorId),ctl=new AbortController();
      try{return await readM11StaffCompensation({session,actorId,centerId:selected,staffMemberId,signal:ctl.signal});}finally{ctl.abort();session.dispose();}
    }}:{}),
    staffDetailLive: (record, requested) => validCenter && requested.centerId === selected
      ? productionRead?<section className="property-section"><h3>{"H\u1ed3 s\u01a1 nh\u00e2n s\u1ef1"}</h3><p role="status">{"H\u1ed3 s\u01a1 chi ti\u1ebft, ng\u00e2n h\u00e0ng v\u00e0 h\u1ed3 s\u01a1 g\u1ed1c ch\u01b0a kh\u1ea3 d\u1ee5ng tr\u00ean Production."}</p></section>:<>
        <StaffCurrentProfileLiveRead key={JSON.stringify(["current", actorId, selected, centerSource, record.id])} actorId={actorId} staffMemberId={record.id} centerId={selected} centerSource={centerSource}/>
        <StaffCurrentBankLiveRead key={JSON.stringify(["bank", actorId, selected, centerSource, record.id])} actorId={actorId} staffMemberId={record.id} centerId={selected} centerSource={centerSource}/>
        <StaffDossierLiveRead key={JSON.stringify([actorId, selected, centerSource, record.id])} actorId={actorId} staffMemberId={record.id} centerId={selected} centerSource={centerSource}/>
      </>
      : undefined,
    isModuleReadOnly: key => key === "staffs" || unifiedBoWorkspaceSource.isModuleReadOnly?.(key) === true,
    scopeLabel: (key, requested) => key === "staffs" ? centerName : unifiedBoWorkspaceSource.scopeLabel(key, requested),
    async load(key, fetcher, requested) {
      if (key !== "staffs"){if(productionRead)throw adapterError(403);return unifiedBoWorkspaceSource.load(key, fetcher, requested);}
      if (!validCenter || requested.centerId !== selected) throw adapterError(403);
      const session = productionRead?boProductionStaffSession(window.location.origin,fetcher,{id:selected,source:"centers"},actorId):surfaceSession("BO", window.location.origin, fetcher, { id: selected, source: centerSource });
      const controller = new AbortController();
      try {
        // The native workspace also cancels every fetch on view/Center/route change.
        return await readNativeStaffDirectory({ session, actorId, centerId: selected, signal: controller.signal,productionRead });
      } finally {
        controller.abort();
        session.dispose();
      }
    },
  }), [actorId, centerName, centerSource, selected, validCenter,productionRead]);
  return <StaffDirectoryWorkspace currentUser={currentUser} options={options} centerId={selected}
    source={source} registration={productionRead?<p role="status">{"\u0110\u0103ng k\u00fd nh\u00e2n s\u1ef1 ch\u01b0a \u0111\u01b0\u1ee3c m\u1edf tr\u00ean Production."}</p>:<StaffRegistrationSection embedded />} />;
}
