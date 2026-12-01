"use client";

import { useEffect, useState } from "react";
import { BoProperties } from "@/app/bo/components/BoProperties";
import { BoApiError } from "@/lib/bo-api-error";
import { currentStaffProperties } from "@/lib/staff-current-profile-presentation";
import { readNativeCurrentStaffProfile, type StaffCurrentProfile } from "@/lib/staff-current-profile-read";
import { surfaceSession, type CenterSource, type SurfaceSession } from "@/lib/workspace-adapters/session";

type Props = { actorId: string; staffMemberId: string; centerId: string; centerSource: CenterSource };
type ReadState = { kind: "ready"; profile: StaffCurrentProfile } | { kind: "denied" } | { kind: "error" };

/** PAP-2488 current canonical operational fields. No original-evidence or directory fallback. */
export function StaffCurrentProfileLiveRead({ actorId, staffMemberId, centerId, centerSource }: Props) {
  const selectionKey = JSON.stringify([actorId, staffMemberId, centerId, centerSource]);
  const [result, setResult] = useState<{ key: string; value: ReadState } | null>(null);
  const state = result?.key === selectionKey ? result.value : null;
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let session: SurfaceSession | undefined;
    const selection = Object.freeze({ staffMemberId, selectedCenterId: centerId });
    const publish = (value: ReadState) => {
      if (active && !controller.signal.aborted) setResult({ key: selectionKey, value });
    };
    async function load() {
      try {
        session = surfaceSession("BO", window.location.origin, fetch, { id: centerId, source: centerSource });
        const profile = await readNativeCurrentStaffProfile({
          session, actorId, selection, signal: controller.signal,
          isCurrentSelection: candidate => active && !controller.signal.aborted &&
            candidate.staffMemberId === selection.staffMemberId && candidate.selectedCenterId === selection.selectedCenterId,
        });
        publish({ kind: "ready", profile });
      } catch (error: unknown) {
        publish({ kind: error instanceof BoApiError && [401, 403, 404].includes(error.status) ? "denied" : "error" });
      } finally {
        session?.dispose();
      }
    }
    void load();
    return () => { active = false; controller.abort(); session?.dispose(); };
  }, [actorId, staffMemberId, centerId, centerSource, selectionKey]);
  return <section className="v24-prop-section" aria-label="Thông tin hiện tại" data-staff-current-profile-live-read>
    <div className="v24-section-heading"><h4>Thông tin hiện tại</h4></div>
    {!state ? <p role="status">Đang xác nhận thông tin hiện tại…</p>
      : state.kind === "denied" ? <p role="status">Không thể truy cập thông tin hiện tại của nhân sự này.</p>
      : state.kind === "error" ? <p role="status">Không thể xác nhận thông tin hiện tại.</p>
      : <>
        <BoProperties authority items={currentStaffProperties(state.profile)}/>
        {state.profile.person === null && <p role="status">Chưa có liên kết Person được xác nhận.</p>}
        <p className="settings-hint">Thông tin hiện tại chỉ đọc; không thay đổi hồ sơ đã đăng ký.</p>
      </>}
  </section>;
}
