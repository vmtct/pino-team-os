/** Pure helpers for BO Timekeeping inline correction & missed-checkout editing (PAP-3164 / Epic PAP-10). */
import type { BoRecord } from "./bo-registration";
import type { BoTimekeepingCorrectionResult, BoTimekeepingMissedCheckoutResult } from "./bo-model";

export type TimekeepingCorrectionType = "CHECK_IN_AT" | "CHECK_OUT_AT";

export function validateTimekeepingReason(raw: string): { ok: true; reason: string } | { ok: false; message: string } {
  const reason = raw.trim();
  if (reason.length < 3) return { ok: false, message: "Lý do cần ít nhất 3 ký tự." };
  if (reason.length > 500) return { ok: false, message: "Lý do không vượt quá 500 ký tự." };
  return { ok: true, reason };
}

export function timekeepingRecordPatchFromCorrection(
  record: BoRecord,
  result: BoTimekeepingCorrectionResult,
): BoRecord {
  return {
    ...record,
    effectiveIn: result.effective.checkInAt,
    effectiveOut: result.effective.checkOutAt,
    duration: result.effective.durationSeconds,
    latestCorrectionId: result.correction.id,
    latestCorrectionType: result.correction.correctionType,
    latestCorrectionReason: result.correction.reason,
    latestCorrectionAt: result.correction.createdAt,
    latestCorrectionBy: result.correction.createdByUserId,
  };
}

export function timekeepingRecordPatchFromMissedCheckout(
  record: BoRecord,
  result: BoTimekeepingMissedCheckoutResult,
): BoRecord {
  const durationSeconds = Math.max(
    0,
    (Date.parse(result.session.checkOutAt) - Date.parse(result.session.checkInAt)) / 1000,
  );
  return {
    ...record,
    status: "CLOSED",
    checkOut: result.session.checkOutAt,
    effectiveIn: result.session.checkInAt,
    effectiveOut: result.session.checkOutAt,
    duration: Number.isFinite(durationSeconds) ? durationSeconds : record.duration,
  };
}
