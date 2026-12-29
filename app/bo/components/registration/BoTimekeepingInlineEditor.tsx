"use client";
/** Shared BO Timekeeping inline correction & missed-checkout editor (PAP-3164 / Epic PAP-10). */
import { useRef, useState } from "react";
import { boApi, BoApiError } from "@/lib/bo-api";
import type { BoRecord } from "@/lib/bo-registration";
import { isoToLocalInput, localInputToIso } from "@/lib/bo-timekeeping-local-time";
import {
  timekeepingRecordPatchFromCorrection,
  timekeepingRecordPatchFromMissedCheckout,
  validateTimekeepingReason,
  type TimekeepingCorrectionType,
} from "@/lib/bo-timekeeping-inline-edit";

function stringField(record: BoRecord, key: string): string | null {
  const value = record[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function formatDateTime(value: string | null, timeZone: string): string {
  if (!value) return "Chưa ghi nhận";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short", timeZone }).format(date);
}

function formatError(error: unknown): string {
  if (error instanceof BoApiError) {
    if (error.status === 403) return "Bạn không có quyền điều chỉnh giờ chấm công tại cơ sở này.";
    if (error.status === 409) return `Dữ liệu đã thay đổi hoặc xung đột (${error.message}). Vui lòng tải lại.`;
    return `${error.message}${error.requestId ? ` · ${error.requestId}` : ""}`;
  }
  return error instanceof Error ? error.message : "Không thể lưu điều chỉnh chấm công.";
}

export function BoTimekeepingInlineEditor({
  record,
  onSaved,
}: {
  record: BoRecord;
  onSaved: (updated: BoRecord) => void;
}) {
  const status = stringField(record, "status");
  const isClosed = status === "CLOSED";
  const timeZone = stringField(record, "timeZone") ?? "Asia/Ho_Chi_Minh";
  const recordedIn = stringField(record, "checkIn");
  const recordedOut = stringField(record, "checkOut");
  const effectiveIn = stringField(record, "effectiveIn") ?? recordedIn;
  const effectiveOut = stringField(record, "effectiveOut") ?? recordedOut;
  const latestCorrectionId = stringField(record, "latestCorrectionId");
  const latestCorrectionReason = stringField(record, "latestCorrectionReason");
  const latestCorrectionType = stringField(record, "latestCorrectionType");
  const latestCorrectionAt = stringField(record, "latestCorrectionAt");

  const [correctionType, setCorrectionType] = useState<TimekeepingCorrectionType>("CHECK_IN_AT");
  const [localTime, setLocalTime] = useState<string>(() => {
    if (isClosed) return effectiveIn ? isoToLocalInput(effectiveIn, timeZone) : "";
    return isoToLocalInput(new Date().toISOString(), timeZone);
  });
  const [reason, setReason] = useState("");
  const [openForm, setOpenForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const attemptRef = useRef<{ signature: string; key: string } | null>(null);

  function switchType(nextType: TimekeepingCorrectionType) {
    setCorrectionType(nextType);
    const seed = nextType === "CHECK_IN_AT" ? effectiveIn : effectiveOut;
    setLocalTime(seed ? isoToLocalInput(seed, timeZone) : "");
    setError("");
    setNotice("");
  }

  function idempotencyKey(signature: string): string {
    if (attemptRef.current?.signature !== signature) {
      attemptRef.current = { signature, key: crypto.randomUUID() };
    }
    return attemptRef.current.key;
  }

  async function saveCorrection() {
    if (busy) return;
    setError("");
    setNotice("");
    const checkReason = validateTimekeepingReason(reason);
    if (!checkReason.ok) { setError(checkReason.message); return; }
    const correctedAt = localInputToIso(localTime, timeZone);
    if (!correctedAt) { setError(`Ngày và giờ không hợp lệ theo múi giờ ${timeZone}.`); return; }
    const command = {
      correctionType,
      correctedAt,
      reason: checkReason.reason,
      expectedLatestCorrectionId: latestCorrectionId,
    };
    const key = idempotencyKey(JSON.stringify({ sessionId: record.id, ...command }));
    setBusy(true);
    try {
      const result = await boApi.correctTimekeeping(record.id, command, key);
      attemptRef.current = null;
      setOpenForm(false);
      setReason("");
      setNotice("Đã lưu điều chỉnh giờ công. Lịch sử gốc được giữ nguyên.");
      onSaved(timekeepingRecordPatchFromCorrection(record, result));
    } catch (cause) {
      setError(formatError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function saveMissedCheckout() {
    if (busy) return;
    setError("");
    setNotice("");
    const checkReason = validateTimekeepingReason(reason);
    if (!checkReason.ok) { setError(checkReason.message); return; }
    const checkOutAt = localInputToIso(localTime, timeZone);
    if (!checkOutAt) { setError(`Ngày và giờ ra không hợp lệ theo múi giờ ${timeZone}.`); return; }
    if (recordedIn && Date.parse(checkOutAt) <= Date.parse(recordedIn)) {
      setError("Giờ check-out phải sau giờ check-in gốc.");
      return;
    }
    const command = { checkOutAt, reason: checkReason.reason };
    const key = idempotencyKey(JSON.stringify({ sessionId: record.id, kind: "missed", ...command }));
    setBusy(true);
    try {
      const result = await boApi.resolveMissedCheckout(record.id, command, key);
      attemptRef.current = null;
      setOpenForm(false);
      setReason("");
      setNotice("Đã chốt giờ ra cho ca chấm công.");
      onSaved(timekeepingRecordPatchFromMissedCheckout(record, result));
    } catch (cause) {
      setError(formatError(cause));
    } finally {
      setBusy(false);
    }
  }

  if (status !== "CLOSED" && status !== "OPEN") return null;

  return (
    <section
      className="property-section"
      aria-label={isClosed ? "Điều chỉnh giờ chấm công" : "Chốt giờ ra còn thiếu"}
      data-timekeeping-inline-editor
      data-timekeeping-status={status}
    >
      <h3>{isClosed ? "Điều chỉnh giờ chấm công" : "Chốt giờ ra còn thiếu"}</h3>
      {latestCorrectionId ? (
        <p className="settings-hint">
          Đã từng điều chỉnh ({latestCorrectionType ?? "CORRECTION"}): “{latestCorrectionReason ?? "—"}”
          {latestCorrectionAt ? ` · ${formatDateTime(latestCorrectionAt, timeZone)}` : ""}.
        </p>
      ) : null}

      {!openForm ? (
        <>
          <p className="settings-hint">
            {isClosed
              ? "Dữ liệu gốc giữ nguyên (append-only). Điều chỉnh mới sẽ tạo bản hiệu lực mới và ghi nhật ký."
              : "Ca đang mở chưa có giờ ra. Nhập giờ check-out thực tế để chốt ca; hệ thống không tự suy đoán."}
          </p>
          <button
            type="button"
            className="primary-btn"
            data-timekeeping-edit-trigger
            onClick={() => {
              setError("");
              setNotice("");
              if (isClosed) {
                const seed = correctionType === "CHECK_IN_AT" ? effectiveIn : effectiveOut;
                setLocalTime(seed ? isoToLocalInput(seed, timeZone) : "");
              } else {
                setLocalTime(isoToLocalInput(new Date().toISOString(), timeZone));
              }
              setOpenForm(true);
            }}
          >
            {isClosed ? "Sửa giờ Check-in / Check-out" : "Chốt giờ ra thực tế"}
          </button>
        </>
      ) : (
        <div>
          {isClosed ? (
            <div className="property-row">
              <label className="property-label" htmlFor="tk-correction-type">
                <span aria-hidden="true">▣</span>
                <span>Mục điều chỉnh</span>
              </label>
              <div className="property-control">
                <select
                  id="tk-correction-type"
                  className="edit-input"
                  value={correctionType}
                  disabled={busy}
                  onChange={event => switchType(event.target.value as TimekeepingCorrectionType)}
                >
                  <option value="CHECK_IN_AT">Giờ Check-in</option>
                  <option value="CHECK_OUT_AT">Giờ Check-out</option>
                </select>
              </div>
            </div>
          ) : null}

          <div className="property-row">
            <span className="property-label">
              <span aria-hidden="true">◷</span>
              <span>{isClosed ? "Hiệu lực hiện tại" : "Check-in gốc"}</span>
            </span>
            <div className="property-control">
              <strong>
                {formatDateTime(
                  isClosed ? (correctionType === "CHECK_IN_AT" ? effectiveIn : effectiveOut) : recordedIn,
                  timeZone,
                )}
              </strong>
            </div>
          </div>

          <div className="property-row">
            <label className="property-label" htmlFor="tk-local-datetime">
              <span aria-hidden="true">▦</span>
              <span>{isClosed ? `Giờ thực tế (${timeZone})` : `Giờ ra thực tế (${timeZone})`}</span>
            </label>
            <div className="property-control">
              <input
                id="tk-local-datetime"
                type="datetime-local"
                className="edit-input"
                value={localTime}
                disabled={busy}
                onChange={event => setLocalTime(event.target.value)}
              />
            </div>
          </div>

          <div className="property-row">
            <label className="property-label" htmlFor="tk-reason">
              <span aria-hidden="true">Aa</span>
              <span>Lý do</span>
            </label>
            <div className="property-control">
              <textarea
                id="tk-reason"
                className="edit-input"
                rows={3}
                maxLength={500}
                value={reason}
                disabled={busy}
                placeholder={isClosed ? "Vì sao cần điều chỉnh giờ công?" : "Xác nhận giờ ra thực tế bằng cách nào?"}
                onChange={event => setReason(event.target.value)}
              />
            </div>
          </div>
          <p className="settings-hint">{reason.trim().length}/500 ký tự · Tối thiểu 3 ký tự.</p>
          {error ? <p role="alert" className="edit-error">{error}</p> : null}
          <div className="heading-actions">
            <button
              type="button"
              className="secondary-btn"
              disabled={busy}
              onClick={() => { setOpenForm(false); setError(""); }}
            >
              Hủy
            </button>
            <button
              type="button"
              className="primary-btn"
              data-timekeeping-edit-save
              disabled={busy || !localTime || reason.trim().length < 3}
              onClick={() => void (isClosed ? saveCorrection() : saveMissedCheckout())}
            >
              {busy ? "Đang lưu…" : isClosed ? "Lưu điều chỉnh" : "Chốt giờ ra"}
            </button>
          </div>
        </div>
      )}
      {notice ? <p role="status" className="settings-hint">{notice}</p> : null}
    </section>
  );
}
