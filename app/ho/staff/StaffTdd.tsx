"use client";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import { useEffect, useState,useMemo,useContext } from "react";
import {TddRenderer} from "@/app/components/workspace-renderer/Renderer";
import {TddHostMenu} from "@/app/components/workspace-adapters/SurfaceWorkspace";
import {manualStaffDefinition,manualStaffQuery,type ManualStaffFields} from "./manual-create-contract";
import type {AuthorizationContext,TableQuery} from "@/lib/workspace-schema";
import { createHoTddAdapter, type AuthenticatedSurfaceAdapter } from "@/lib/workspace-adapters";
import { browserTddNavigation, type AdapterNavigation } from "@/lib/workspace-adapters/navigation";
import { TddRegistry } from "@/lib/workspace-schema";
import { SurfaceWorkspace } from "@/app/components/workspace-adapters/SurfaceWorkspace";
import { HoWorkspace } from "../HoWorkspace";
import { staffRateProvider } from "./staff-rate-provider";
import { StaffPasswordReset } from "./StaffPasswordReset";
import { StaffRoleAccess } from "./StaffRoleAccess";
import { StaffNativeWorkspace } from "./StaffNativeWorkspace";
import type {StaffCreateAdmission} from "./staff-native-command";
import { staffDefinition, staffFields, staffProvider, staffQuery } from "./schema";

type F = typeof staffFields;
type Ready = { adapter: AuthenticatedSurfaceAdapter<F>; navigation: AdapterNavigation<F> };
/** Existing HO host + TDD controller: Salary owns data and permission-bound provider only. */
export function StaffTdd({nativePrincipalId,createAdmission,productionActor,productionAccessReadOnly=false}:{nativePrincipalId?:string;createAdmission?:StaffCreateAdmission;productionActor?:string;productionAccessReadOnly?:boolean}={}) {
  return nativePrincipalId ? <StaffNativeWorkspace key={nativePrincipalId} principalId={nativePrincipalId} createAdmission={createAdmission} productionActor={productionActor} productionAccessReadOnly={productionAccessReadOnly}/> : <LegacyStaffTdd/>;
}
const lockedStaffRegistry=new TddRegistry();
const lockedStaffSchema=lockedStaffRegistry.register({...manualStaffDefinition,data:{id:"staff-production-locked",list:async()=>{throw Error("Staff compatibility unavailable")},detail:async()=>{throw Error("Staff compatibility unavailable")}}});
export function StaffBackendLocked({permissionKeys,productionAccessReadOnly}:{permissionKeys:readonly string[];productionAccessReadOnly:boolean}){
 return <HoWorkspace module="staffs" productionReadOnly productionAccessReadOnly={productionAccessReadOnly} content={<StaffLockedContent permissionKeys={permissionKeys}/>}/>;
}
function StaffLockedContent({permissionKeys}:{permissionKeys:readonly string[]}){
 const menu=useContext(TddHostMenu),context=useMemo<AuthorizationContext>(()=>({surface:"HO",authorize:key=>permissionKeys.includes(key)}),[permissionKeys]);const [query,setQuery]=useState<TableQuery<ManualStaffFields>>(manualStaffQuery);
 return <><TddRenderer view={{kind:"table",mobileMenu:menu("menu-btn"),props:{registry:lockedStaffRegistry,schema:lockedStaffSchema,context,query,rows:[],status:"error",onQueryChange:setQuery,onOpen:()=>{}}}}/><p role="alert">Core Production chưa hỗ trợ dữ liệu. Các thao tác đã khóa.</p></>;
}
function LegacyStaffTdd() {
  const [ready, setReady] = useState<Ready | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let adapter: AuthenticatedSurfaceAdapter<F> | null = null;
    void createHoTddAdapter({ registry: new TddRegistry(), definition: staffDefinition, provider: staffProvider }, controller.signal)
      .then(result => {
        adapter = result;
        if (controller.signal.aborted) { result.dispose();return; }
        const navigation = browserTddNavigation("HO", "staffs", staffQuery);
        setReady({ adapter: result, navigation });
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => { controller.abort();adapter?.dispose(); };
  }, [retry]);
  const content = error
    ? <p role="alert">Không tải được danh sách Staff. <button type="button" onClick={() => { setReady(null);setError(false);setRetry(x => x + 1); }}>Thử lại</button></p>
    : ready
      ? <SurfaceWorkspace adapter={ready.adapter} navigation={ready.navigation} initialQuery={staffQuery} businessForms={[staffRateProvider]} detailProperties={(properties, _context, principalId) => <StaffRoleAccess key={properties.record.id} properties={properties} staffId={properties.record.id} active={properties.record.status === "Đang làm"} principalId={principalId} />} detailOverview={(record, context, principalId) => <StaffPasswordReset staffId={record.id} displayName={String(record.name)} active={record.status === "Đang làm"} authorized={context.authorize("access.staff_password.reset")} principalId={principalId} />} />
      : <p role="status">Đang tải Staff…</p>;
  return <HoWorkspace module="staffs" content={content} />;
}
