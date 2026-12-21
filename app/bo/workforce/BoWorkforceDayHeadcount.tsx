"use client";
// PAP-1939 / PAP-1934 · Epic PAP-1064 Shift Scheduling.
// Founder-approved single compact table; local presentation, no shared BO/HO schema mutation.
import type { CSSProperties } from "react";

export interface BoWorkforceDayHeadcount {
  hourly?: { incomplete: boolean; slots: Array<{hour:number; rows: Array<{pathProgramId:string;male:number;female:number;unknown:number}>}> };
  centerId: string;
  localDate: string;
  rows: Array<{ pathProgramId: string; pathDisplayName: string; male: number; female: number; unknown: number; total: number }>;
  coverage: "PROJECTED_ENROLLMENTS_GRACE_AND_MANUAL_ONLY";
  diagnostics: string[];
}
export type DayHeadcountLoad =
  | { scope: string; status: "loading" }
  | { scope: string; status: "error" }
  | { scope: string; status: "ready"; data: BoWorkforceDayHeadcount };

export async function fetchWorkforceDayHeadcount(centerId: string, localDate: string): Promise<BoWorkforceDayHeadcount> {
  const query = new URLSearchParams({ centerId, localDate });
  const response = await fetch("/api/bo/classroom/day-headcounts?" + query, {
    method: "GET", credentials: "same-origin", cache: "no-store",
  });
  if (!response.ok) throw new Error("Không thể đọc số học viên từ Core.");
  const parsed: unknown = await response.json();
  if (!parsed || typeof parsed !== "object" || !("data" in parsed)) throw new Error("Thiếu dữ liệu học viên");
  const data = parsed.data as BoWorkforceDayHeadcount | null;
  if (!data || data.centerId !== centerId || data.localDate !== localDate || !Array.isArray(data.rows)
    || data.coverage !== "PROJECTED_ENROLLMENTS_GRACE_AND_MANUAL_ONLY"
    || !data.rows.every(r => typeof r.pathProgramId === "string" && typeof r.pathDisplayName === "string"
      && [r.male, r.female, r.unknown, r.total].every(n => Number.isSafeInteger(n) && n >= 0)
      && r.total === r.male + r.female)) {
    throw new Error("Dữ liệu học viên không khớp Center/ngày hoặc contract.");
  }
  if (!Array.isArray(data.diagnostics) || !data.diagnostics.every(d => typeof d === "string")) {
    throw new Error("Thiếu thông tin phạm vi dự phóng.");
  }
  const h = data.hourly;
  if (h !== undefined && (!h || typeof h.incomplete !== "boolean" || !Array.isArray(h.slots)
    || h.slots.length !== 3 || ![18,19,20].every(hour => h.slots.some(slot => slot?.hour === hour))
    || !h.slots.every(slot => Array.isArray(slot.rows)
      && slot.rows.every(row => row && ["AC","PH","LP"].includes(row.pathProgramId)
        && [row.male,row.female,row.unknown].every(n => Number.isSafeInteger(n) && n >= 0))
      && new Set(slot.rows.map(row => row.pathProgramId)).size === slot.rows.length))) {
    return { ...data, hourly: { incomplete: true, slots: [] } };
  }
  return data;
}

const shell: CSSProperties = {
  minWidth: 0, marginBottom: 10, border: "1px solid var(--bo-color-border)",
  borderRadius: 7, overflow: "hidden",
};
const table: CSSProperties = {
  width: "100%", minWidth: 0, maxWidth: "100%", tableLayout: "fixed",
  borderCollapse: "collapse", borderSpacing: 0, fontSize: "var(--bo-font-caption)", lineHeight: 1.3,
};
const cell: CSSProperties = {
  height: 26, minHeight: 0, position: "static", padding: "4px",
  borderBottom: "1px solid var(--bo-color-border)", background: "var(--bo-color-surface)",
  fontVariantNumeric: "tabular-nums", boxSizing: "border-box",
};
const head: CSSProperties = {
  ...cell, background: "var(--bo-color-table-heading)", fontWeight: 650, cursor: "default",
  letterSpacing: "normal",
};
const first: CSSProperties = { ...cell, textAlign: "left", width: "auto", minWidth: 0, fontWeight: 600, whiteSpace: "normal", overflowWrap: "anywhere" };
const caption: CSSProperties = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)", whiteSpace: "nowrap" };

export function BoWorkforceDayHeadcount({ state, scope }: { state: DayHeadcountLoad; scope: string }) {
  const ready = state.scope === scope && state.status === "ready" ? state.data : null;
  const emptyMessage = state.scope !== scope || state.status === "loading"
    ? "Đang tải số học viên…" : state.status === "error" ? "Không thể tải số học viên" : "Chưa có dữ liệu theo giờ";
  const forecast=ready?.hourly;
  const partial=ready?.diagnostics.some(d => d !== "BOOKINGS_AND_SWAPS_REQUIRE_SESSION_RETIREMENT");
  return <div style={shell}>
    {!forecast && <div role="status" style={{padding:8}}>{emptyMessage}</div>}
    {forecast && <table style={table} aria-label="Dự phóng học viên theo giờ buổi tối">
      <caption style={caption}>Số học viên nam, nữ theo khung giờ từ 18 đến 21 giờ</caption>
      <thead><tr><th scope="col" style={{...head,width:40}}>Path</th>
        {[18,19,20].map(h=><th scope="col" key={h} style={{...head,textAlign:"center"}} title={h+"–"+(h+1)+" giờ"}>{h-12}–{h-11}</th>)}
      </tr></thead>
      <tbody>{["AC","PH","LP"].map(path=><tr key={path}>
        <th scope="row" style={first}>{path}</th>
        {[18,19,20].map(h=>{
          const slot=forecast.slots.find(s=>s.hour===h);
          const row=slot?.rows.find(r=>r.pathProgramId===path);
          const unavailable=!slot||(!row&&(partial||forecast.incomplete));
          return <td key={h} style={{...cell,textAlign:"center",whiteSpace:"nowrap"}} aria-label={unavailable ? "Chưa đủ dữ liệu" : (row?.male ?? 0)+" nam, "+(row?.female ?? 0)+" nữ, "+(row?.unknown ?? 0)+" chưa rõ giới tính"}
            title={row?.unknown?row.unknown+" chưa rõ giới tính":undefined}>
            {unavailable ? "—" : (
              <span aria-hidden="true" style={{display:"inline-flex",gap:8,fontWeight:700}}>
                <span style={{color:"var(--bo-palette-blue-34)",fontWeight:700}}>{row?.male ?? 0}</span>
                <span style={{color:"var(--bo-palette-rose-01)",fontWeight:700}}>{row?.female ?? 0}</span>
              </span>
            )}
          </td>;
        })}
      </tr>)}</tbody>
    </table>}
    {forecast&&(partial||forecast.incomplete)&&<small>Dự phóng chưa đầy đủ. Dấu — nghĩa là chưa đủ dữ liệu.</small>}
  </div>;
}

