import { isStaffProfileId } from "./staff-current-profile-path";
import { adapterError, type SurfaceSession } from "./workspace-adapters/session";

export type StaffCurrentSelection = Readonly<{ staffMemberId: string; selectedCenterId: string }>;
type Gender = "MALE" | "FEMALE" | null;
type BirthPrecision = "UNKNOWN" | "YEAR_ONLY" | "YEAR_MONTH" | "FULL_DATE";
type CurrentPerson = {
  personId: string; fullName: string | null; mobile: string | null; gender: Gender;
  birthPrecision: BirthPrecision; birthYear: number | null; birthMonth: number | null; birthDay: number | null; version: number;
};
export type StaffCurrentProfile = StaffCurrentSelection & {
  status: "active" | "inactive"; directoryLabel: string; email: string | null;
  currentAddress: string | null; staffUpdatedAt: string; person: CurrentPerson | null;
};
const fail = (): never => { throw adapterError(502); };
function exact(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail();
  const row = value as Record<string, unknown>;
  if (Object.keys(row).length !== keys.length || keys.some(key => !Object.hasOwn(row, key))) return fail();
  return row;
}
function text(value: unknown): string | null {
  return value === null || typeof value === "string" ? value : fail();
}
function number(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max ? value : fail();
}
function birth(precision: unknown, rawYear: unknown, rawMonth: unknown, rawDay: unknown): Pick<CurrentPerson, "birthPrecision" | "birthYear" | "birthMonth" | "birthDay"> {
  if (precision === "UNKNOWN" && rawYear === null && rawMonth === null && rawDay === null)
    return { birthPrecision: precision, birthYear: null, birthMonth: null, birthDay: null };
  const year = number(rawYear, 1900, 2100);
  if (precision === "YEAR_ONLY" && rawMonth === null && rawDay === null)
    return { birthPrecision: precision, birthYear: year, birthMonth: null, birthDay: null };
  const month = number(rawMonth, 1, 12);
  if (precision === "YEAR_MONTH" && rawDay === null)
    return { birthPrecision: precision, birthYear: year, birthMonth: month, birthDay: null };
  if (precision !== "FULL_DATE") return fail();
  return { birthPrecision: precision, birthYear: year, birthMonth: month, birthDay: number(rawDay, 1, new Date(Date.UTC(year, month, 0)).getUTCDate()) };
}
function person(value: unknown): CurrentPerson | null {
  if (value === null) return null;
  const row = exact(value, ["personId", "fullName", "mobile", "gender", "birthPrecision", "birthYear", "birthMonth", "birthDay", "version"]);
  if (!isStaffProfileId(row.personId) || (row.gender !== "MALE" && row.gender !== "FEMALE" && row.gender !== null)) return fail();
  return { personId: row.personId, fullName: text(row.fullName), mobile: text(row.mobile), gender: row.gender,
    ...birth(row.birthPrecision, row.birthYear, row.birthMonth, row.birthDay), version: number(row.version, 1) };
}
export function decodeStaffCurrentProfile(value: unknown, selection: StaffCurrentSelection): StaffCurrentProfile {
  const row = exact(value, ["staffMemberId", "selectedCenterId", "status", "directoryLabel", "email", "currentAddress", "staffUpdatedAt", "person"]);
  if (!isStaffProfileId(row.staffMemberId) || !isStaffProfileId(row.selectedCenterId)) return fail();
  if (row.staffMemberId !== selection.staffMemberId || row.selectedCenterId !== selection.selectedCenterId) throw adapterError(403);
  if ((row.status !== "active" && row.status !== "inactive") || typeof row.directoryLabel !== "string" || !row.directoryLabel.trim() ||
      typeof row.staffUpdatedAt !== "string" || !Number.isFinite(Date.parse(row.staffUpdatedAt))) return fail();
  return { staffMemberId: row.staffMemberId, selectedCenterId: row.selectedCenterId, status: row.status,
    directoryLabel: row.directoryLabel, email: text(row.email), currentAddress: text(row.currentAddress),
    staffUpdatedAt: row.staffUpdatedAt, person: person(row.person) };
}
/** No new PII-only grant: retain ordinary Staff record, BO and selected Center authority. */
export async function readNativeCurrentStaffProfile(input: {
  session: SurfaceSession; actorId: string; selection: StaffCurrentSelection;
  isCurrentSelection: (selection: StaffCurrentSelection) => boolean; signal: AbortSignal;
}): Promise<StaffCurrentProfile> {
  const { session, actorId, isCurrentSelection, signal } = input;
  const selection = Object.freeze({ staffMemberId: input.selection.staffMemberId, selectedCenterId: input.selection.selectedCenterId });
  const fence = () => {
    signal.throwIfAborted();
    if (!actorId.trim() || !isStaffProfileId(selection.staffMemberId) || !isStaffProfileId(selection.selectedCenterId) ||
        session.origin !== "https://bo.staging.pinohouse.art" || session.scope.surface !== "BO" ||
        !("centerId" in session.scope) || session.scope.centerId !== selection.selectedCenterId || !isCurrentSelection(selection)) throw adapterError(403);
  };
  const verify = async () => {
    fence();
    const actor = await session.refresh(signal);
    fence();
    if (actor.userId !== actorId || !session.context.authorize("team.bo.access") || !session.context.authorize("staff.record.view")) throw adapterError(403);
  };
  await verify();
  const data = await session.json("workforce/staff-records/" + encodeURIComponent(selection.staffMemberId) + "/current-profile?centerId=" +
    encodeURIComponent(selection.selectedCenterId), signal);
  fence();
  const profile = decodeStaffCurrentProfile(data, selection);
  await verify();
  return profile;
}
