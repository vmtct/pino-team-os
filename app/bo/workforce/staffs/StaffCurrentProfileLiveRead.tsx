"use client";

import { useEffect, useRef, useState } from "react";
import { BoProperties } from "@/app/bo/components/BoProperties";
import { BoApiError } from "@/lib/bo-api-error";
import { currentStaffProperties } from "@/lib/staff-current-profile-presentation";
import { readNativeCurrentStaffProfile, type StaffCurrentProfile } from "@/lib/staff-current-profile-read";
import { normalizeNativeContact, saveNativeStaffContact } from "@/lib/staff-current-contact-native-edit";
import type { StaffContactField } from "@/lib/staff-current-contact-correction";
import { normalizeStaffPersonValue, type StaffPersonField } from "@/lib/staff-current-person-correction";
import { nativePersonValue, saveNativeStaffPerson } from "@/lib/staff-current-person-native-edit";
import { STAFF_GENDER_OPTIONS } from "@/lib/staff-registration-gender";
import { surfaceSession, type CenterSource, type SurfaceSession } from "@/lib/workspace-adapters/session";
import styles from "./staff-dossier-inline.module.css";

type Props = { actorId: string; staffMemberId: string; centerId: string; centerSource: CenterSource };
type ReadState = { kind: "ready"; profile: StaffCurrentProfile; editable: boolean } | { kind: "denied" } | { kind: "error" } | { kind: "unverified" };
type Save = (field: StaffContactField | StaffPersonField, raw: string | null) => void;
type SaveContact = (field: StaffContactField, raw: string) => void;

function ContactField({ field, label, value, busy, save }: { field: StaffContactField; label: string; value: string | null; busy: boolean; save: SaveContact }) {
  const [draft, setDraft] = useState(value ?? "");
  const [invalid, setInvalid] = useState(false);
  const cancelled = useRef(false);
  return <div className={styles.editor} data-tdd-direct-field={field} data-pino-ds="bo">
    <input className="pds-direct-field" data-pds-appearance="underline" aria-label={label}
      aria-invalid={invalid || undefined} disabled={busy} type={field === "email" ? "email" : "text"}
      maxLength={field === "email" ? 320 : 500} value={draft}
      onChange={e => { setDraft(e.target.value); setInvalid(false); }}
      onBlur={() => {
        if (cancelled.current) { cancelled.current = false; return; }
        if (busy || draft === (value ?? "")) return;
        try {
          const normalized = normalizeNativeContact(field, draft);
          if (normalized === value) { setDraft(value ?? ""); return; }
        } catch { setInvalid(true); return; }
        save(field, draft);
      }}
      onKeyDown={e => {
        if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
        else if (e.key === "Escape") {
          e.preventDefault(); e.stopPropagation(); cancelled.current = true;
          setDraft(value ?? ""); setInvalid(false); e.currentTarget.blur();
        }
      }}/>
    {invalid && <span role="alert" className="pds-field-error">Giá trị không hợp lệ.</span>}
  </div>;
}

function PersonField({ field, label, person, display, busy, save }: {
  field: StaffPersonField; label: string; person: NonNullable<StaffCurrentProfile["person"]>; display: string | null; busy: boolean; save: Save;
}) {
  const value = nativePersonValue(person, field);
  const [draft, setDraft] = useState(value ?? "");
  const [invalid, setInvalid] = useState(false);
  const cancelled = useRef(false);
  const direct = { className: "pds-direct-field", "data-pds-appearance": "underline", "aria-label": label, "aria-invalid": invalid || undefined, disabled: busy };
  return <div className={styles.editor} data-tdd-direct-field={field} data-pino-ds="bo">
    {field === "gender" ? <select {...direct} value={value ?? ""} onChange={e => {
      const next = e.target.value || null;
      if (next !== value) save(field, next);
    }}><option value="">Chưa cung cấp</option>{STAFF_GENDER_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
    : <>
      {field === "birthDate" && value === null && display !== null && <span className="settings-hint">{display}</span>}
      <input {...direct} type={field === "birthDate" ? "date" : field === "mobile" ? "tel" : "text"} maxLength={field === "fullName" ? 160 : field === "mobile" ? 30 : undefined} value={draft}
        onChange={e => { setDraft(e.target.value); setInvalid(false); }}
        onBlur={() => {
          if (cancelled.current) { cancelled.current = false; return; }
          if (busy || draft === (value ?? "")) return;
          try {
            const normalized = normalizeStaffPersonValue(field, (field === "birthDate" || field === "mobile") && !draft ? null : draft);
            if (normalized === value) { setDraft(value ?? ""); return; }
            save(field, normalized);
          } catch { setInvalid(true); }
        }}
        onKeyDown={e => {
          if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
          else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelled.current = true; setDraft(value ?? ""); setInvalid(false); e.currentTarget.blur(); }
        }}/>
    </>}
    {invalid && <span role="alert" className="pds-field-error">Giá trị không hợp lệ.</span>}
  </div>;
}

/** PAP-2488 current canonical operational fields. No original-evidence or directory fallback. */
export function StaffCurrentProfileLiveRead(props: Props) {
  const selectionKey = JSON.stringify([props.actorId, props.staffMemberId, props.centerId, props.centerSource]);
  return <CurrentProfile key={selectionKey} {...props} />;
}

function CurrentProfile({ actorId, staffMemberId, centerId, centerSource }: Props) {
  const [state, setState] = useState<ReadState | null>(null);
  const [busy, setBusy] = useState(false);
  const command = useRef<Save | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let active = true, pending = false;
    let session: SurfaceSession | undefined;
    let snapshot: StaffCurrentProfile | undefined;
    const selection = Object.freeze({ staffMemberId, selectedCenterId: centerId });
    const isCurrentSelection = (candidate: typeof selection) => active && !controller.signal.aborted &&
      candidate.staffMemberId === selection.staffMemberId && candidate.selectedCenterId === selection.selectedCenterId;
    const publish = (value: ReadState) => {
      if (active && !controller.signal.aborted) setState(value);
    };
    const editable = () => snapshot?.status === "active" && session?.context.authorize("staff.record.update") === true;
    async function load() {
      try {
        session = surfaceSession("BO", window.location.origin, fetch, { id: centerId, source: centerSource });
        snapshot = await readNativeCurrentStaffProfile({ session, actorId, selection, signal: controller.signal, isCurrentSelection });
        publish({ kind: "ready", profile: snapshot, editable: editable() });
      } catch (error: unknown) {
        publish({ kind: error instanceof BoApiError && [401, 403, 404].includes(error.status) ? "denied" : "error" });
        session?.dispose();
      }
    }
    command.current = (field, rawValue) => {
      if (!active || controller.signal.aborted || pending || !session || !snapshot || !editable()) return;
      pending = true; setBusy(true);
      const saveSession = session, before = snapshot;
      void (async () => {
        try {
          if (field === "email" || field === "currentAddress") {
            snapshot = await saveNativeStaffContact({ session: saveSession, actorId, snapshot: before, field, rawValue: rawValue ?? "", signal: controller.signal, isCurrentSelection });
          } else {
            snapshot = await saveNativeStaffPerson({ session: saveSession, actorId, snapshot: before, field, rawValue, signal: controller.signal, isCurrentSelection });
          }
          publish({ kind: "ready", profile: snapshot, editable: editable() });
        } catch (error: unknown) {
          snapshot = undefined;
          saveSession.dispose();
          publish({ kind: error instanceof BoApiError && [401, 403, 404].includes(error.status) ? "denied" : "unverified" });
        } finally {
          pending = false;
          if (active && !controller.signal.aborted) setBusy(false);
        }
      })();
    };
    void load();
    return () => { active = false; command.current = null; controller.abort(); session?.dispose(); };
  }, [actorId, staffMemberId, centerId, centerSource]);
  return <section className="v24-prop-section" aria-label="Thông tin hiện tại" data-staff-current-profile-live-read>
    <div className="v24-section-heading"><h4>Thông tin hiện tại</h4></div>
    {!state ? <p role="status">Đang xác nhận thông tin hiện tại…</p>
      : state.kind === "denied" ? <p role="status">Không thể truy cập thông tin hiện tại của nhân sự này.</p>
      : state.kind === "error" ? <p role="status">Không thể xác nhận thông tin hiện tại.</p>
      : state.kind === "unverified" ? <p role="alert">Không thể xác nhận kết quả chỉnh sửa. Tải lại trang để kiểm tra dữ liệu trước khi chỉnh sửa tiếp.</p>
      : <>
        <BoProperties authority items={currentStaffProperties(state.profile).map(item => {
          const field = item.key;
          if (!state.editable) return item;
          if (field === "email" || field === "currentAddress") return { ...item, value: <ContactField key={field + state.profile.staffUpdatedAt} field={field} label={item.label}
            value={state.profile[field]} busy={busy} save={(f, v) => command.current?.(f, v)}/> };
          if (state.profile.person && (field === "fullName" || field === "gender" || field === "birthDate" || field === "mobile")) return { ...item, value:
            <PersonField key={field + state.profile.person.personId + state.profile.person.version} field={field} label={item.label}
              person={state.profile.person} display={item.value} busy={busy} save={(f, v) => command.current?.(f, v)}/> };
          return item;
        })}/>
        {busy && <p role="status">Đang xác nhận chỉnh sửa…</p>}
        {state.profile.person === null && <p role="status">Chưa có liên kết Person được xác nhận.</p>}
        <p className="settings-hint">{state.editable ? "Chỉnh sửa thông tin hiện tại được cấp quyền; không thay đổi hồ sơ đã đăng ký." : "Thông tin hiện tại chỉ đọc; không thay đổi hồ sơ đã đăng ký."}</p>
      </>}
  </section>;
}
