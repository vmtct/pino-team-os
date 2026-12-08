"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  loadAuthorizedDirectoryCenters,
  type DirectoryCenter,
  type DirectoryCenterSource,
} from "../../pinoria-avatars/centers";
import { BO_ACTIVE_CENTER_SESSION_KEY, boCenterSwitchHref, restoreBoAuthorizedCenter } from "./BoGlobalCenterPolicy";

export type BoCenterSelectionState = {
  centers: readonly DirectoryCenter[];
  source: DirectoryCenterSource;
  selected: string;
  loading: boolean;
  error: string;
  selectCenter: (centerId: string) => void;
};
const Context = createContext<BoCenterSelectionState | null>(null);

/** PAP-1316/PAP-1327: Global authenticated BO shell context.
 * A session hint is never an ACL grant; every load validates it against the current Core Center list.
 * Domain modules still must explicitly admit Core-scoped read/write contracts. */
export function BoCenterSelectionProvider({ children }: { children: React.ReactNode }) {
  // App Router transitions can change query without remounting the authenticated layout.
  const routeQuery = useSearchParams().toString();
  const [centers, setCenters] = useState<readonly DirectoryCenter[]>([]);
  const [source, setSource] = useState<DirectoryCenterSource>("centers");
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const ctl = new AbortController();
    void loadAuthorizedDirectoryCenters(fetch, ctl.signal).then(result => {
      if (ctl.signal.aborted) return;
      const locationUrl = new URL(location.href);
      const candidate = restoreBoAuthorizedCenter(result.centers.map(c => c.id), locationUrl.search, safeRecentCenter());
      const current = candidate.selected;
      setCenters(result.centers);
      setSource(result.source);
      setSelected(current);
      setLoading(false);
      if (current) { try { saveRecentCenter(current); } catch { /* unavailable */ } }
      setError(candidate.invalidExplicit ? "Cơ sở trong liên kết không được cấp quyền." :
        !result.centers.length ? "Không có cơ sở được cấp quyền." : "");
    }).catch((cause: unknown) => {
      if (ctl.signal.aborted) return;
      setLoading(false);
      // Preserve explicit Core 401/403 capability failures from authorized discovery.
      setError(cause instanceof Error ? cause.message : "Không thể tải cơ sở được cấp quyền.");
    });
    return () => ctl.abort();
  }, []);
  useEffect(() => {
    const restore = () => {
      // Back/Forward must not erase a loading, 401/403, or empty-authority error.
      if (loading || !centers.length) return;
      const candidate = restoreBoAuthorizedCenter(centers.map(c => c.id), new URL(location.href).search, safeRecentCenter());
      const center = candidate.selected;
      if (center) { try { saveRecentCenter(center); } catch { /* unavailable */ } }
      setSelected(center);
      setError(candidate.invalidExplicit ?
        "Cơ sở trong liên kết không được cấp quyền." : "");
    };
    // Next App Router may change search params without a popstate event.
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [centers, loading, routeQuery]);
  const selectCenter = (centerId: string) => {
    // A stale or arbitrary Center ID must never be published as a new scope.
    if (!centers.some(c => c.id === centerId)) return;
    const state = { ...history.state };
    delete state["pino:tdd:BO:parents"];
    // PAP-1458/PAP-1316: clear every BO TDD navigation snapshot from the old Center.
    // This is browser history UI state only; Core authorization remains authoritative.
    for (const key of Object.keys(state)) if (key.startsWith("pino:tdd:BO:")) delete state[key];
    history.replaceState(state, "", boCenterSwitchHref(new URL(location.href), centerId));
    try { saveRecentCenter(centerId); } catch { /* session storage unavailable */ }
    setSelected(centerId);
    setError("");
  };
  return <Context.Provider value={{ centers, source, selected, loading, error, selectCenter }}>
    {children}
  </Context.Provider>;
}
function safeRecentCenter(): string | null {
  try { return localStorage.getItem(BO_ACTIVE_CENTER_SESSION_KEY) || sessionStorage.getItem(BO_ACTIVE_CENTER_SESSION_KEY); } catch { return null; }
}
function saveRecentCenter(centerId: string): void {
  try { localStorage.setItem(BO_ACTIVE_CENTER_SESSION_KEY, centerId); } catch { /* unavailable */ }
  try { sessionStorage.setItem(BO_ACTIVE_CENTER_SESSION_KEY, centerId); } catch { /* unavailable */ }
}
/** Presentation may share the Center control without opting Production's
 * retained content into Staging-only data adapters. */
export function BoContentCenterBoundary({ staging, productionNativeRead = false, children }: { staging: boolean; productionNativeRead?: boolean; children: React.ReactNode }) {
  const selection = useContext(Context);
  const scoped = staging || productionNativeRead;
  return <Context.Provider value={scoped ? selection : null}>{scoped ? children : <div data-bo-design-system="v23">{children}</div>}</Context.Provider>;
}
export const useBoCenterSelection = () => useContext(Context);

/** PAP-2225: local opaque sandbox presentation only; never supplies live authority. */
export function BoLocalReviewCenter({center,children}:{center:DirectoryCenter;children:React.ReactNode}) {
  if(typeof window==="undefined"||self.origin!=="null"||!["http://desktop-isrdren:8800","http://desktop-isrdren.tail3ee007.ts.net:8800"].includes(location.origin)||!((location.pathname==="/bo/running-classes"&&["RC-MOCK-CENTER","00000000-0000-7000-8000-000000000002"].includes(center.id))||(location.pathname==="/bo/parents"&&center.id==="PARENT-MOCK-CENTER")||(location.pathname==="/bo/payroll-periods"&&center.id==="00000000-0000-7000-8000-000000248101"&&!location.hash&&(!location.search||location.search==="?record=PAYROLL-PII-MOCK-001"))||(!location.hash&&((location.pathname==="/bo/guests"&&center.id==="GUEST-PII-MOCK-CENTER"&&!location.search)||(location.pathname==="/bo/afterschool-accounts"&&center.id==="ACCOUNT-PII-MOCK-CENTER"&&!location.search)||(location.pathname==="/bo/bills"&&center.id==="BILL-PII-MOCK-CENTER"&&(!location.search||location.search==="?record=BILL-PII-MOCK-001"))))||((location.pathname==="/bo/workforce-availability"||location.pathname==="/bo/workforce-assignments")&&center.id==="00000000-0000-7000-8000-000000159801"&&!location.search&&!location.hash)||(location.pathname==="/bo/missions"&&center.id==="ASSIGNMENT-MOCK-CENTER")||(location.pathname==="/bo/workforce/staffs"&&center.id==="STAFF-MOCK-CENTER")||((location.pathname==="/bo/opening-evidence"||location.pathname==="/bo/opening-evidence/class/00000000-0000-7000-8000-000000000001"||(location.pathname==="/bo/opening-evidence/class/00000000-0000-7000-8000-000000000006"&&new URLSearchParams(location.search).getAll("centerId").length===1&&new URLSearchParams(location.search).get("centerId")==="00000000-0000-7000-8000-000000000002"))&&center.id==="00000000-0000-7000-8000-000000000002")))throw Error("Local review only");
  return <Context.Provider value={{centers:[center],selected:center.id,source:"centers",loading:false,error:"",selectCenter:()=>{}}}>{children}</Context.Provider>;
}
