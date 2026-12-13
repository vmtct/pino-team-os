"use client";

import { useEffect, useState } from "react";
import { BoProperties } from "@/app/bo/components/BoProperties";
import { BoApiError } from "@/lib/bo-api-error";
import { formatPinoDateOnly, formatPinoDateTime } from "@/lib/pino-datetime";
import { readNativeStaffDossier } from "@/lib/staff-directory-native-read";
import { staffGenderLabel } from "@/lib/staff-registration-gender";
import type { ApprovedRegistrationEvidence, SelectedRegistrationDossier } from "@/lib/staff-registration-evidence-read";
import { surfaceSession, type CenterSource, type SurfaceSession } from "@/lib/workspace-adapters/session";

type ReadState = { kind: "ready"; dossier: SelectedRegistrationDossier } | { kind: "denied" } | { kind: "error" };
type Props = { actorId: string; staffMemberId: string; centerId: string; centerSource: CenterSource };

/** PAP-2488: immutable submitted evidence, not a substitute for the current editable profile. */
function OriginalEvidence({ evidence }: { evidence: ApprovedRegistrationEvidence }) {
  const row = evidence.original;
  const document = (side: "front" | "back") => {
    if (evidence.documentMetadataAuthorized === false) return "Kh\u00f4ng c\u00f3 quy\u1ec1n xem t\u00e0i li\u1ec7u";
    const item = evidence.documents.find(doc => doc.side === side);
    return item ? `Đã lưu · ${item.mimeType} · ${item.byteSize} bytes` : "Chưa có thông tin";
  };
  return <>
    <BoProperties authority items={[
      { key: "submittedAt", label: "Ngày gửi", value: formatPinoDateTime(evidence.submittedAt) },
      { key: "consent", label: "Xác nhận thông tin và đồng ý sử dụng", value: evidence.consentAccepted === true ? "\u0110\u00e3 x\u00e1c nh\u1eadn" : "Ch\u01b0a c\u00f3 d\u1eef li\u1ec7u x\u00e1c nh\u1eadn" },
      { key: "registrationId", label: "Hồ sơ gốc", value: evidence.registrationId },
    ]}/>
    <div className="v24-section-heading"><h4>Thông tin cá nhân đã gửi</h4></div>
    <BoProperties authority items={[
      { key: "legalName", label: "Họ và tên theo CCCD", value: row.legalName },
      { key: "email", label: "Email cá nhân", value: row.email },
      { key: "mobile", label: "Số điện thoại", value: row.mobile },
      { key: "dateOfBirth", label: "Ngày sinh", value: formatPinoDateOnly(row.dateOfBirth) },
      { key: "gender", label: "Giới tính", value: row.gender === null ? "Chưa có dữ liệu gốc" : staffGenderLabel(row.gender) },
      { key: "currentAddress", label: "Địa chỉ hiện tại khi đăng ký", value: row.currentAddress },
    ]}/>
    <div className="v24-section-heading"><h4>Xác minh CCCD đã gửi</h4></div>
    <BoProperties authority items={[
      { key: "governmentIdNumber", label: "Số CCCD", value: row.governmentIdNumber },
      { key: "governmentIdFront", label: "CCCD · Mặt trước", value: document("front") },
      { key: "governmentIdBack", label: "CCCD · Mặt sau", value: document("back") },
    ]}/>
    <div className="v24-section-heading"><h4>Thông tin nhận lương đã gửi</h4></div>
    <BoProperties authority items={[
      { key: "bankName", label: "Ngân hàng", value: row.bankName },
      { key: "bankAccountNumber", label: "Số tài khoản", value: row.bankAccountNumber },
      { key: "bankAccountHolder", label: "Tên chủ tài khoản", value: row.bankAccountHolder },
      { key: "bankBranch", label: "Chi nhánh", value: row.bankBranch },
    ]}/>
  </>;
}

export function StaffDossierLiveRead({ actorId, staffMemberId, centerId, centerSource }: Props) {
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
        const dossier = await readNativeStaffDossier({
          session, actorId, selection, signal: controller.signal,
          isCurrentSelection: candidate => active && !controller.signal.aborted &&
            candidate.staffMemberId === selection.staffMemberId && candidate.selectedCenterId === selection.selectedCenterId,
        });
        publish({ kind: "ready", dossier });
      } catch (error: unknown) {
        publish({ kind: error instanceof BoApiError && [401, 403, 404].includes(error.status) ? "denied" : "error" });
      } finally {
        session?.dispose();
      }
    }
    void load();
    return () => { active = false; controller.abort(); session?.dispose(); };
  }, [actorId, staffMemberId, centerId, centerSource, selectionKey]);
  return <section className="v24-prop-section" aria-label="Thông tin gốc đã submit" data-staff-dossier-live-read>
    <div className="v24-section-heading"><h4>Thông tin gốc đã submit</h4></div>
    {!state ? <p role="status">Đang xác nhận hồ sơ đăng ký…</p>
      : state.kind === "denied" ? <p role="status">Không thể truy cập hồ sơ đăng ký này.</p>
      : state.kind === "error" ? <p role="status">Không thể xác nhận dữ liệu hồ sơ đăng ký.</p>
      : state.dossier.status === "AVAILABLE" ? <OriginalEvidence evidence={state.dossier.evidence}/>
      : state.dossier.status === "AMBIGUOUS" ? <p role="status">Không xác định được hồ sơ đăng ký gốc duy nhất.</p>
      : <p role="status">Chưa có liên kết hồ sơ đăng ký gốc.</p>}
    <p className="settings-hint">Bản đăng ký gốc chỉ đọc. Ảnh CCCD hiện chỉ có thông tin tệp; không thay thế hồ sơ hiện tại.</p>
  </section>;
}
