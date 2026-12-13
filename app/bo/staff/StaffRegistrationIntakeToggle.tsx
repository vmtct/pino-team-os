"use client";

import { useEffect, useRef, useState } from "react";
import { boApi } from "@/lib/bo-api";
import styles from "../bo.module.css";

type IntakeState = {
  enabled: boolean;
  updatedAt: string | null;
  updatedByUserId: string | null;
  version: number;
};

export type StaffRegistrationIntakeService=Pick<typeof boApi,"staffRegistrationIntake"|"setStaffRegistrationIntake">;
export function StaffRegistrationIntakeToggle({service=boApi,compact=false,preview=false}:{service?:StaffRegistrationIntakeService;compact?:boolean;preview?:boolean}={}) {
  const [state, setState] = useState<IntakeState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const inFlight = useRef(false);

  useEffect(() => {
    let current = true;
    setState(null);
    setError("");
    void service.staffRegistrationIntake()
      .then((next) => { if (typeof next.enabled !== "boolean") throw new Error("Invalid intake state"); if (current) setState(next); })
      .catch((cause) => { if (current) setError(cause instanceof Error ? cause.message : "Không thể đọc trạng thái link đăng ký."); });
    return () => { current = false; };
  }, [service, refresh]);

  async function toggle() {
    if (!state || busy || inFlight.current) return;
    inFlight.current = true;
    const nextEnabled = !state.enabled;
    setBusy(true);
    setError("");
    try {
      const next = await service.setStaffRegistrationIntake(nextEnabled);
      if (typeof next.enabled !== "boolean" || next.enabled !== nextEnabled) {
        throw new Error("Ch\u01b0a x\u00e1c nh\u1eadn \u0111\u01b0\u1ee3c tr\u1ea1ng th\u00e1i nh\u1eadn \u0111\u0103ng k\u00fd.");
      }
      setState(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kh\u00f4ng th\u1ec3 \u0111\u1ed5i tr\u1ea1ng th\u00e1i nh\u1eadn \u0111\u0103ng k\u00fd.");
      if (compact) setState(null);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const enabled = state?.enabled === true;
  if (compact) return (
    <div className={styles.intakeTitleRow} data-staff-intake-toolbar>
      <span id="staff-intake-compact-label">
        {"Nh\u1eadn \u0111\u0103ng k\u00fd"}{preview ? " (m\u1eabu Founder)" : ""}
      </span>
      {state ? <button type="button" role="switch" aria-checked={enabled}
        aria-labelledby="staff-intake-compact-label"
        className={styles.intakeSwitch+(enabled ? " "+styles.intakeSwitchOn : "")}
        title={enabled ? "T\u1eaft nh\u1eadn \u0111\u0103ng k\u00fd" : "B\u1eadt nh\u1eadn \u0111\u0103ng k\u00fd"}
        onClick={()=>void toggle()} disabled={busy}>
        <span className={styles.intakeKnob}/>
      </button> : <span role="status">{error ? "Ch\u01b0a x\u00e1c minh" : "\u0110ang t\u1ea3i..."}</span>}
      {error ? <><span className={styles.intakeError} role="alert">{error}</span>
        <button type="button" className={styles.secondaryButton} disabled={busy}
          onClick={()=>setRefresh(n=>n+1)}>{"\u0110\u1ecdc l\u1ea1i"}</button></> : null}
    </div>
  );
  return (
    <section className={styles.intakePanel} data-staff-registration-list-chrome aria-labelledby="staff-registration-intake-title">
      <div className={styles.intakeCopy}>
        <div className={styles.intakeTitleRow}>
          <h2 id="staff-registration-intake-title">Self-registration link</h2>
          <span className={`${styles.statusPill} ${enabled ? styles.intakeOn : styles.intakeOff}`}>
            {state ? (enabled ? "OPEN" : "CLOSED") : "LOADING"}
          </span>
        </div>
        <p>
          Bật khi cần nhận đăng ký nhân sự mới. Tắt sẽ chặn cả trang đăng ký và submit API ở Core.
        </p>
        <code>join.pinohouse.art/staff/register</code>
        {state?.updatedAt ? <small>Cập nhật gần nhất: {new Date(state.updatedAt).toLocaleString("vi-VN")}</small> : null}
        {error ? <p className={styles.intakeError}>{error}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={enabled ? "Tắt link đăng ký nhân sự" : "Bật link đăng ký nhân sự"}
        className={`${styles.intakeSwitch} ${enabled ? styles.intakeSwitchOn : ""}`}
        onClick={() => { void toggle(); }}
        disabled={!state || busy}
      >
        <span className={styles.intakeKnob} />
      </button>
    </section>
  );
}
