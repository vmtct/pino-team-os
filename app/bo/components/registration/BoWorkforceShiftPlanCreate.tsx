"use client";
import { useEffect, useRef, useState } from "react";
import { boApi } from "@/lib/bo-api";
import { workforceRead, type GlobalWeekResult } from "@/app/bo/architecture/workforce-read-client";
import type { BoWorkforcePlanningBootstrap } from "@/lib/bo-model";
import type { BoField, BoRecord } from "@/lib/bo-registration";
import type { CreateDrawerField } from "@/app/components/workspace-renderer/Properties";
import { BoQuickView } from "./BoQuickView";

const fields: BoField[] = [
  { key: "centerId", label: "Center", type: "relation", icon: "↗", w: 172 },
  { key: "termWeekId", label: "TermWeek", type: "relation", icon: "↗", w: 235 },
  { key: "registrationOpen", label: "Mở đăng ký Staff", type: "boolean", icon: "☑", w: 140 },
  { key: "reason", label: "Lý do tạo", type: "textarea", icon: "Aa", w: 180 },
];

/** PAP-2894 / PAP-2815: native shared DSA drawer, explicitly scoped Center. */
export function BoWorkforceShiftPlanCreate({ selectedCenterId, onClose, onCreated }: {
  selectedCenterId?: string; onClose: () => void; onCreated: () => void;
}) {
  const [centers, setCenters] = useState<BoWorkforcePlanningBootstrap["centers"]>([]);
  const [centerId, setCenterId] = useState("");
  const [weeks, setWeeks] = useState<GlobalWeekResult["termWeeks"]>([]);
  const [weeksCenter, setWeeksCenter] = useState("");
  const [termWeekId, setTermWeekId] = useState("");
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [loadingWeeks, setLoadingWeeks] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [control, setControl] = useState<{ centerId: string; termWeekId: string; exists: boolean } | null>(null);
  const selectedCenter = centers.find(center => center.id === centerId);
  const canCreate = !!selectedCenter && (registrationOpen ? selectedCenter.canReopenAvailability : selectedCenter.canLockAvailability);
  const currentControl = control?.centerId === centerId && control.termWeekId === termWeekId ? control : null;
  const ready = !bootstrapLoading && !loadingWeeks && weeksCenter === centerId && weeks.some(week => week.id === termWeekId);
  const canSubmit = ready && !!currentControl && !currentControl.exists && !!reason.trim() && canCreate && !busy;

  useEffect(() => {
    let active = true;
    void workforceRead.bootstrap().then(data => {
      if (!active) return;
      const eligible = data.centers.filter(center => center.canEditPlanning && (center.canReopenAvailability || center.canLockAvailability));
      setCenters(eligible);
      const initial = eligible.find(center => center.id === selectedCenterId);
      setCenterId(initial?.id ?? "");
      setRegistrationOpen(initial?.canReopenAvailability ?? false);
      setBootstrapLoading(false);
    }).catch((cause: unknown) => {
      if (active) { setError(cause instanceof Error ? cause.message : "Không thể tải Center."); setBootstrapLoading(false); }
    });
    return () => { active = false; };
  }, [selectedCenterId]);

  useEffect(() => {
    let active = true;
    setWeeks([]); setWeeksCenter(""); setTermWeekId(""); setControl(null);
    if (!centerId) { setLoadingWeeks(false); return; }
    setLoadingWeeks(true); setError("");
    void workforceRead.globalWeeks(centerId).then(result => {
      if (!active) return;
      const sorted = [...result.termWeeks].sort((a, b) => a.startDate.localeCompare(b.startDate));
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
      const recommended = sorted.find(week => week.startDate <= today && week.endDate >= today)
        ?? sorted.find(week => week.startDate > today) ?? sorted.at(-1);
      setWeeks(sorted); setWeeksCenter(centerId); setTermWeekId(recommended?.id ?? ""); setLoadingWeeks(false);
    }).catch((cause: unknown) => {
      if (active) { setError(cause instanceof Error ? cause.message : "Không thể tải TermWeek."); setLoadingWeeks(false); }
    });
    return () => { active = false; };
  }, [centerId]);

  useEffect(() => {
    let active = true;
    setControl(null);
    if (!centerId || !termWeekId || weeksCenter !== centerId) return;
    void boApi.workforceWeekControl(centerId, termWeekId).then(state => {
      if (active) setControl({ centerId, termWeekId, exists: state.availability.shiftPlanExists === true });
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Không thể đọc trạng thái kế hoạch.");
    });
    return () => { active = false; };
  }, [centerId, termWeekId, weeksCenter]);

  function selectCenter(id: string) {
    if (busyRef.current || id === centerId) return;
    setCenterId(id); setWeeks([]); setWeeksCenter(""); setTermWeekId(""); setControl(null); setError("");
    setRegistrationOpen(centers.find(center => center.id === id)?.canReopenAvailability ?? false);
  }

  function selectWeek(id: string) { setTermWeekId(id); setControl(null); setError(""); }
  function close() { if (!busyRef.current) onClose(); }

  async function create() {
    if (busyRef.current || !canSubmit) return;
    busyRef.current = true; setBusy(true); setError("");
    try {
      const state = await boApi.workforceWeekControl(centerId, termWeekId);
      if (state.availability.shiftPlanExists) {
        setControl({ centerId, termWeekId, exists: true });
        throw new Error("Center đã có Shift Plan cho TermWeek này.");
      }
      await boApi.createWorkforceShiftPlan({ centerId, termWeekId, expectedVersion: state.availability.controlVersion,
        open: registrationOpen, reason: reason.trim() }, crypto.randomUUID());
      onCreated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể tạo Shift Plan.");
    } finally { busyRef.current = false; setBusy(false); }
  }

  const selectedWeek = weeksCenter === centerId ? weeks.find(week => week.id === termWeekId) : undefined;
  const dateLabel = (value: string) => value.split("-").reverse().join("/");
  const draft: BoRecord = { id: "", name: "", centerId, termWeekId, registrationOpen, reason };
  const createFields: Record<string, CreateDrawerField> = {
    centerId: { id: "plan-center", value: centerId, onChange: selectCenter, required: true,
      control: <select id="plan-center" className="edit-input" value={centerId} required disabled={bootstrapLoading || busy} onChange={e => selectCenter(e.target.value)}>
        <option value="">Chọn Center</option>{centers.map(c => <option key={c.id} value={c.id}>{c.displayName}</option>)}
      </select> },
    termWeekId: { id: "plan-week", value: termWeekId, onChange: selectWeek, required: true,
      control: <div style={{display:"grid",gap:4,minWidth:0}}>
        <select id="plan-week" className="edit-input" value={termWeekId} required aria-describedby={selectedWeek?"plan-week-dates":undefined} disabled={!centerId || bootstrapLoading || loadingWeeks || busy || weeksCenter !== centerId} onChange={e => selectWeek(e.target.value)}>
          <option value="">Chọn TermWeek</option>{weeks.map(w => <option key={w.id} value={w.id}>{w.code}</option>)}
        </select>
        {selectedWeek ? <small id="plan-week-dates" className="settings-hint" style={{margin:0,whiteSpace:"normal"}}>{dateLabel(selectedWeek.startDate)} – {dateLabel(selectedWeek.endDate)}</small> : null}
      </div> },
    registrationOpen: { id: "plan-registration", value: String(registrationOpen), onChange: v => setRegistrationOpen(v === "true"),
      control: <input id="plan-registration" type="checkbox" checked={registrationOpen} disabled={!selectedCenter || busy || !(selectedCenter.canReopenAvailability && selectedCenter.canLockAvailability)} onChange={e => setRegistrationOpen(e.target.checked)} /> },
    reason: { id: "plan-reason", value: reason, onChange: setReason, required: true,
      control: <textarea id="plan-reason" className="edit-input" value={reason} maxLength={500} required disabled={busy} onChange={e => setReason(e.target.value)} /> },
  };
  return <BoQuickView moduleKey="workforce-shift-plans" module={{ label: "Shift Plan", group: "Workforce", fields }} record={null}
    onClose={close} create={{ title: "Tạo Center Shift Plan", path: "Workforce", draft, fields, createFields,
      busy: !canSubmit, error, editable: () => false, onChange: () => {}, onCreate: create }}
    extraSection={<>
      {bootstrapLoading || loadingWeeks ? <p role="status" className="settings-hint">Đang tải dữ liệu…</p> : null}
      {!bootstrapLoading && !centers.length ? <p role="status" className="settings-hint">Bạn chưa có quyền quản lý Center nào.</p> : null}
      {!bootstrapLoading && centers.length > 0 && !centerId ? <p role="status" className="settings-hint">Chọn Center được cấp quyền để tiếp tục.</p> : null}
      {ready && !currentControl && !error ? <p role="status" className="settings-hint">Đang kiểm tra kế hoạch…</p> : null}
      {currentControl?.exists ? <p role="status" className="settings-hint">Center Shift Plan đã tồn tại cho tuần này.</p> : null}
      {selectedCenter && !canCreate ? <p role="status" className="settings-hint">Bạn không có quyền mở hoặc đóng đăng ký Staff cho Center này.</p> : null}
      {busy ? <p role="status" className="settings-hint">Đang tạo…</p> : null}
    </>} />;
}
