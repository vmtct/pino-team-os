"use client";
/** PAP-3152: Core-backed Staff unscheduled check-in exception request sheet. */
import { useCallback, useEffect, useRef, useState } from "react";
import { AppButton, AppSheet } from "../tos-ds";
import { workforceApi, WorkforceApiError, type UnscheduledCheckInSelfState } from "@/lib/workforce-api";
import styles from "./shift.module.css";

function newIdempotencyKey(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function UnscheduledCheckInSheet({ centerId, onClose }: { centerId: string; onClose: () => void }) {
  const [state, setState] = useState<UnscheduledCheckInSelfState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const lockRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { data } = await workforceApi.checkInExceptionStatus(centerId);
      setState(data);
    } catch (error) {
      setLoadError(
        error instanceof WorkforceApiError
          ? error.message
          : "Chưa tải được trạng thái yêu cầu check-in ngoài lịch."
      );
    } finally {
      setLoading(false);
    }
  }, [centerId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    void workforceApi
      .checkInExceptionStatus(centerId)
      .then(({ data }) => {
        if (active) setState(data);
      })
      .catch((error) => {
        if (active) {
          setLoadError(
            error instanceof WorkforceApiError
              ? error.message
              : "Chưa tải được trạng thái yêu cầu check-in ngoài lịch."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [centerId]);

  async function submit() {
    const text = reason.trim();
    if (lockRef.current || text.length < 3 || text.length > 500) return;
    lockRef.current = true;
    setBusy(true);
    setSubmitError(null);
    setStatusMessage("");
    const key = idempotencyKeyRef.current ?? newIdempotencyKey();
    idempotencyKeyRef.current = key;
    try {
      await workforceApi.requestUnscheduledCheckIn(centerId, text, key);
      idempotencyKeyRef.current = null;
      const { data } = await workforceApi.checkInExceptionStatus(centerId);
      setState(data);
      setReason("");
      setStatusMessage("Đã gửi yêu cầu check-in ngoài lịch. Vui lòng chờ quản lý duyệt.");
    } catch (error) {
      setSubmitError(
        error instanceof WorkforceApiError
          ? error.message
          : "Chưa gửi được yêu cầu. Vui lòng thử lại (không bị tạo trùng)."
      );
    } finally {
      lockRef.current = false;
      setBusy(false);
    }
  }

  function reloadForCheckIn() {
    window.location.assign("/tos/shift/today?centerId=" + encodeURIComponent(centerId));
  }

  const canRequest =
    !loading &&
    !loadError &&
    (state?.kind === "NO_ELIGIBLE_ASSIGNMENT" ||
      state?.kind === "DECLINED" ||
      state?.kind === "CANCELLED");

  return (
    <AppSheet
      title="Check-in ngoài lịch"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      {loading && <p role="status">Đang kiểm tra trạng thái yêu cầu...</p>}
      {loadError && (
        <>
          <p role="alert">{loadError}</p>
          <div className={styles.unscheduledActions}>
            <AppButton variant="secondary" onClick={refresh}>
              Thử tải lại
            </AppButton>
          </div>
        </>
      )}

      {!loading && !loadError && state?.kind === "ELIGIBLE_ASSIGNMENT" && (
        <>
          <p role="status">Bạn đã có ca làm hợp lệ hôm nay. Tải lại để bắt đầu Check-in.</p>
          <div className={styles.unscheduledActions}>
            <AppButton onClick={reloadForCheckIn}>Tải lại để Check-in</AppButton>
          </div>
        </>
      )}

      {!loading && !loadError && state?.kind === "APPROVED" && (
        <>
          <p role="status">
            Yêu cầu check-in ngoài lịch đã được duyệt. Ca làm đã được tạo, hãy tải lại để Check-in.
          </p>
          <div className={styles.unscheduledActions}>
            <AppButton onClick={reloadForCheckIn}>Tải lại để Check-in</AppButton>
          </div>
        </>
      )}

      {!loading && !loadError && state?.kind === "REQUESTED" && (
        <>
          <p role="status">Yêu cầu đang chờ quản lý duyệt.</p>
          <p>
            <strong>Lý do:</strong> {state.request.reason}
          </p>
          <p>
            <small>
              Gửi lúc {new Date(state.request.requestedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
            </small>
          </p>
          <div className={styles.unscheduledActions}>
            <AppButton variant="secondary" onClick={refresh}>
              Kiểm tra lại trạng thái
            </AppButton>
            <AppButton variant="quiet" onClick={onClose}>
              Đóng
            </AppButton>
          </div>
        </>
      )}

      {!loading && !loadError && state?.kind === "DECLINED" && (
        <p role="alert">
          Yêu cầu trước đã bị từ chối
          {state.request.declineReason ? `: ${state.request.declineReason}` : "."}
        </p>
      )}

      {!loading && !loadError && state?.kind === "CANCELLED" && (
        <p role="status">Yêu cầu trước đã bị hủy. Bạn có thể gửi yêu cầu mới.</p>
      )}

      {canRequest && (
        <>
          <p>
            Bạn chưa được phân công ca hôm nay. Gửi lý do để quản lý duyệt và tạo ca làm trước khi Check-in.
          </p>
          <label className={styles.label}>
            Lý do check-in ngoài lịch (bắt buộc)
            <textarea
              required
              disabled={busy}
              maxLength={500}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                idempotencyKeyRef.current = null;
              }}
              placeholder="Nhập lý do bạn đến làm ngoài lịch (tối thiểu 3 ký tự)"
            />
          </label>
          {submitError && <p role="alert">{submitError}</p>}
          {statusMessage && <p role="status">{statusMessage}</p>}
          <div className={styles.unscheduledActions}>
            <AppButton disabled={busy || reason.trim().length < 3} onClick={submit}>
              {busy ? "Đang gửi…" : "Gửi yêu cầu ngoài lịch"}
            </AppButton>
            <AppButton variant="secondary" disabled={busy} onClick={onClose}>
              Hủy
            </AppButton>
          </div>
        </>
      )}
    </AppSheet>
  );
}
