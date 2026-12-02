import { isStaffProfileId } from "./staff-current-profile-path";

export type StaffContactField = "email" | "currentAddress";
export type StaffContactCorrection = { field: StaffContactField; expectedStaffUpdatedAt: string; expectedValue: string | null; value: string | null };
export type StaffContactCorrectionReceipt = { staffMemberId: string; selectedCenterId: string; field: StaffContactField; staffUpdatedAt: string; changed: boolean };

const PATH = /^workforce\/staff-records\/([^/]+)\/current-contact-correction$/;
export function matchStaffContactCorrectionPath(path: string): string | null {
  const id = PATH.exec(path)?.[1];
  return isStaffProfileId(id) ? id : null;
}
const nullable = (v: unknown): v is string | null => v === null || typeof v === "string";
const timestamp = (v: unknown): v is string => typeof v === "string" && v.length <= 64 && Number.isFinite(Date.parse(v));
function exact(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new RangeError("Invalid correction");
  const row = value as Record<string, unknown>;
  if (Object.keys(row).length !== keys.length || keys.some(k => !Object.hasOwn(row, k))) throw new RangeError("Invalid correction");
  return row;
}
export function parseStaffContactCorrection(value: unknown): StaffContactCorrection {
  const row = exact(value, ["field", "expectedStaffUpdatedAt", "expectedValue", "value"]);
  if ((row.field !== "email" && row.field !== "currentAddress") || !timestamp(row.expectedStaffUpdatedAt) ||
      !nullable(row.expectedValue) || (row.expectedValue !== null && row.expectedValue.length > 4096) ||
      !nullable(row.value) || (row.field === "email" && typeof row.value !== "string") ||
      (row.field === "currentAddress" && row.value !== null && row.value.trim().length > 500)) throw new RangeError("Invalid correction");
  return { field: row.field, expectedStaffUpdatedAt: row.expectedStaffUpdatedAt, expectedValue: row.expectedValue, value: row.value };
}
export function decodeStaffContactCorrectionReceipt(value: unknown, staffMemberId: string, selectedCenterId: string, input: StaffContactCorrection): StaffContactCorrectionReceipt {
  const row = exact(value, ["staffMemberId", "selectedCenterId", "field", "staffUpdatedAt", "changed"]);
  if (row.staffMemberId !== staffMemberId || row.selectedCenterId !== selectedCenterId || row.field !== input.field ||
      !timestamp(row.staffUpdatedAt) || typeof row.changed !== "boolean" ||
      (row.changed ? Date.parse(row.staffUpdatedAt) <= Date.parse(input.expectedStaffUpdatedAt) :
        row.staffUpdatedAt !== input.expectedStaffUpdatedAt)) throw new RangeError("Unverified correction receipt");
  return { staffMemberId, selectedCenterId, field: input.field, staffUpdatedAt: row.staffUpdatedAt, changed: row.changed };
}
